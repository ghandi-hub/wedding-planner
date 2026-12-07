import { isHttpError, type RequestEvent } from '@sveltejs/kit';
import type { Db } from '$lib/server/db/client';
import { appOrigin } from '$lib/server/env';
import { requireWorkspace, type Workspace } from '$lib/server/authz';

/** JSON responses never get cached: every payload depends on the session. */
export function json(body: unknown, status = 200): Response {
	return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

export function fail(message: string, status: number): Response {
	return json({ error: message }, status);
}

/**
 * Mutations accept JSON from this origin only. Same rule as the auth API, kept in
 * one place so a new finance route cannot forget it.
 */
export function rejectUnlessJsonSameOrigin(event: RequestEvent): Response | null {
	const method = event.request.method;
	// DELETE carries no payload; demanding a JSON content type made client DELETE fail with 415.
	if (method !== 'DELETE') {
		const type = event.request.headers.get('content-type') ?? '';
		if (!type.toLowerCase().startsWith('application/json')) {
			return fail('Permintaan harus berformat JSON.', 415);
		}
	}
	const origin = event.request.headers.get('origin');
	const allowed = new Set([event.url.origin]);
	const configured = appOrigin();
	if (configured) allowed.add(configured.replace(/\/$/, ''));
	if (!origin || !allowed.has(origin.replace(/\/$/, ''))) {
		return fail('Permintaan lintas situs ditolak.', 403);
	}
	return null;
}

export async function readJsonObject(event: RequestEvent): Promise<Record<string, unknown> | null> {
	let text: string;
	try {
		text = await event.request.text();
	} catch {
		return null;
	}
	// DELETE and other bodiless mutations send nothing; an empty body is not a parse error.
	if (!text.trim()) return {};
	try {
		const body = JSON.parse(text);
		return body && typeof body === 'object' && !Array.isArray(body)
			? (body as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
}

export type WorkspaceResult =
	{ ok: true; workspace: Workspace } | { ok: false; response: Response };

/**
 * JSON clients express "no value" as null; the form-oriented schemas expect a
 * missing key. Normalising here keeps both callers on one schema.
 */
export function nullsToUndefined(body: Record<string, unknown>): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(body)) out[key] = value === null ? undefined : value;
	return out;
}

/**
 * Every finance route starts here. The wedding id used by the handler always comes
 * from this workspace, never from the request body or query string.
 */
export async function resolveWorkspace(db: Db, locals: App.Locals): Promise<WorkspaceResult> {
	if (!locals.user) return { ok: false, response: fail('Belum masuk.', 401) };
	if (!locals.membership || !locals.wedding) {
		return { ok: false, response: fail('Akses ditolak.', 403) };
	}
	try {
		return { ok: true, workspace: await requireWorkspace(db, locals) };
	} catch (err) {
		// requireWorkspace throws a redirect for anonymous users and a 403 for a
		// revoked membership; both become JSON here because this is an API route.
		if (isHttpError(err)) return { ok: false, response: fail('Akses ditolak.', 403) };
		return { ok: false, response: fail('Belum masuk.', 401) };
	}
}

const SERVICE_ERRORS: Record<string, { status: number; message: string }> = {
	INVALID_AMOUNT: { status: 400, message: 'Nominal tidak valid.' },
	INVALID_DATE: { status: 400, message: 'Tanggal tidak valid.' },
	PAID_AT_REQUIRED: { status: 400, message: 'Tanggal pembayaran wajib diisi.' },
	INVALID_CATEGORY: { status: 400, message: 'Kategori tidak ditemukan di workspace ini.' },
	INVALID_VENDOR: { status: 400, message: 'Vendor tidak ditemukan di workspace ini.' },
	INVALID_OWNER: { status: 400, message: 'Pemilik bukan anggota aktif workspace ini.' },
	INVALID_BUDGET_ITEM: { status: 400, message: 'Item anggaran tidak ditemukan di workspace ini.' },
	INVALID_FUNDING_SOURCE: {
		status: 400,
		message: 'Sumber dana tidak ditemukan di workspace ini.'
	},
	INVALID_PAYER: { status: 400, message: 'Pembayar bukan anggota aktif workspace ini.' },
	NOT_FOUND: { status: 404, message: 'Data tidak ditemukan di workspace ini.' }
};

/** Translates a service error code into a safe JSON response; details never leak. */
export function failFromService(err: unknown): Response {
	if (err instanceof Error) {
		const mapped = SERVICE_ERRORS[err.message];
		if (mapped) return fail(mapped.message, mapped.status);
	}
	return fail('Terjadi kesalahan saat menyimpan data.', 500);
}
