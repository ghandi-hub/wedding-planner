import fs from 'node:fs';
import { Readable } from 'node:stream';
import type { RequestEvent } from '@sveltejs/kit';
import type { Db } from '$lib/server/db/client';
import { appOrigin } from '$lib/server/env';
import { requireWorkspace, type Workspace } from '$lib/server/authz';
import { rateLimit } from '$lib/server/security/rate-limit';
import {
	DocumentError,
	deleteDocument,
	getDocumentFile,
	listDocuments,
	MAX_DOCUMENT_BYTES,
	saveDocument,
	type DocumentRelations
} from '$lib/server/services/documents';

export interface DocumentsApiDeps {
	db: (event: RequestEvent) => Db;
	uploadDir: () => string;
}

type Guard = { workspace: Workspace } | { response: Response };

function json(body: unknown, status = 200): Response {
	return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

function errorStatus(code: DocumentError['code']): number {
	switch (code) {
		case 'TOO_LARGE':
			return 413;
		case 'UNSUPPORTED_TYPE':
		case 'MIME_MISMATCH':
		case 'CONTENT_MISMATCH':
			return 415;
		default:
			return 400;
	}
}

/** Mutations accept same-origin requests only. Mirrors the auth API CSRF strategy. */
function rejectUnlessSameOrigin(event: RequestEvent): Response | null {
	const origin = event.request.headers.get('origin');
	const allowed = new Set([event.url.origin]);
	const configured = appOrigin();
	if (configured) allowed.add(configured.replace(/\/$/, ''));
	if (!origin || !allowed.has(origin.replace(/\/$/, ''))) {
		return json({ error: 'Permintaan lintas situs ditolak.' }, 403);
	}
	return null;
}

/** API routes answer 401/403 instead of redirecting to a page. */
async function guard(event: RequestEvent, db: Db): Promise<Guard> {
	if (!event.locals.user) return { response: json({ error: 'Belum masuk.' }, 401) };
	if (!event.locals.membership || !event.locals.wedding) {
		return { response: json({ error: 'Akses workspace tidak aktif.' }, 403) };
	}
	try {
		const workspace = await requireWorkspace(db, event.locals);
		return { workspace };
	} catch {
		return { response: json({ error: 'Akses workspace tidak aktif.' }, 403) };
	}
}

function contentDisposition(filename: string): string {
	const fallback =
		filename
			.replace(/[^\x20-\x7e]/g, '_')
			.replace(/["\\]/g, '_')
			.slice(0, 200) || 'dokumen';
	const encoded = encodeURIComponent(filename).replace(
		/['()*]/g,
		(char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
	);
	return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

function documentPayload(row: {
	id: string;
	originalFilename: string;
	mimeType: string;
	fileSize: number;
	category: string;
	relatedBudgetItemId: string | null;
	relatedPaymentId: string | null;
	relatedChecklistTaskId: string | null;
	uploadedBy: string | null;
	createdAt: Date;
}) {
	return {
		id: row.id,
		originalFilename: row.originalFilename,
		mimeType: row.mimeType,
		fileSize: row.fileSize,
		category: row.category,
		relatedBudgetItemId: row.relatedBudgetItemId,
		relatedPaymentId: row.relatedPaymentId,
		relatedChecklistTaskId: row.relatedChecklistTaskId,
		uploadedBy: row.uploadedBy,
		createdAt: row.createdAt
	};
}

export function createDocumentsApi(deps: DocumentsApiDeps) {
	return {
		async list(event: RequestEvent): Promise<Response> {
			const db = deps.db(event);
			const allowed = await guard(event, db);
			if ('response' in allowed) return allowed.response;
			const category = event.url.searchParams.get('category')?.trim() || undefined;
			const rows = await listDocuments(db, allowed.workspace.weddingId, category);
			return json({ documents: rows });
		},

		async upload(event: RequestEvent): Promise<Response> {
			const blocked = rejectUnlessSameOrigin(event);
			if (blocked) return blocked;
			const db = deps.db(event);
			const allowed = await guard(event, db);
			if ('response' in allowed) return allowed.response;
			if (!rateLimit(`documents-upload:${event.getClientAddress()}`, 30, 10 * 60 * 1000)) {
				return json({ error: 'Terlalu banyak unggahan. Coba lagi nanti.' }, 429);
			}

			const contentType = event.request.headers.get('content-type') ?? '';
			if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
				return json({ error: 'Unggahan harus berupa multipart/form-data.' }, 415);
			}

			let form: FormData;
			try {
				form = await event.request.formData();
			} catch {
				return json({ error: 'Data unggahan tidak valid.' }, 400);
			}

			const file = form.get('file');
			if (!(file instanceof File)) return json({ error: 'Berkas wajib diunggah.' }, 400);
			if (file.size === 0) return json({ error: 'Berkas kosong.' }, 400);
			if (file.size > MAX_DOCUMENT_BYTES)
				return json({ error: 'Ukuran berkas maksimal 10 MB.' }, 413);

			const field = (name: string): string | undefined => {
				const value = form.get(name);
				return typeof value === 'string' && value.trim() ? value.trim() : undefined;
			};

			const relations: DocumentRelations = {
				category: field('category'),
				relatedBudgetItemId: field('relatedBudgetItemId'),
				relatedPaymentId: field('relatedPaymentId'),
				relatedChecklistTaskId: field('relatedChecklistTaskId')
			};

			try {
				const id = await saveDocument(
					db,
					{ weddingId: allowed.workspace.weddingId, userId: allowed.workspace.userId },
					deps.uploadDir(),
					{
						filename: file.name,
						declaredMime: file.type,
						data: new Uint8Array(await file.arrayBuffer())
					},
					relations
				);
				const saved = await getDocumentFile(db, allowed.workspace.weddingId, id, deps.uploadDir());
				return json({ document: saved ? documentPayload(saved.document) : { id } }, 201);
			} catch (error) {
				if (error instanceof DocumentError) {
					return json({ error: error.message }, errorStatus(error.code));
				}
				return json({ error: 'Berkas gagal disimpan.' }, 500);
			}
		},

		async download(event: RequestEvent): Promise<Response> {
			const db = deps.db(event);
			const allowed = await guard(event, db);
			if ('response' in allowed) return allowed.response;
			const id = event.params.id;
			if (!id) return json({ error: 'Dokumen tidak ditemukan.' }, 404);

			const found = await getDocumentFile(db, allowed.workspace.weddingId, id, deps.uploadDir());
			if (!found) return json({ error: 'Dokumen tidak ditemukan.' }, 404);

			const nodeStream = fs.createReadStream(found.filePath);
			const body = Readable.toWeb(nodeStream) as unknown as BodyInit;
			return new Response(body, {
				status: 200,
				headers: {
					'content-type': found.document.mimeType,
					'content-length': String(found.document.fileSize),
					'content-disposition': contentDisposition(found.document.originalFilename),
					'cache-control': 'private, no-store',
					'x-content-type-options': 'nosniff'
				}
			});
		},

		async remove(event: RequestEvent): Promise<Response> {
			const blocked = rejectUnlessSameOrigin(event);
			if (blocked) return blocked;
			const db = deps.db(event);
			const allowed = await guard(event, db);
			if ('response' in allowed) return allowed.response;
			const id = event.params.id;
			if (!id) return json({ error: 'Dokumen tidak ditemukan.' }, 404);

			try {
				const removed = await deleteDocument(
					db,
					{ weddingId: allowed.workspace.weddingId, userId: allowed.workspace.userId },
					deps.uploadDir(),
					id
				);
				if (!removed) return json({ error: 'Dokumen tidak ditemukan.' }, 404);
				return json({ ok: true });
			} catch {
				return json({ error: 'Dokumen gagal dihapus.' }, 500);
			}
		}
	};
}
