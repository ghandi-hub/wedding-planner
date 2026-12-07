import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { and, desc, eq } from 'drizzle-orm';
import type { Db } from '$lib/server/db/client';
import {
	budgetItems,
	checklistTasks,
	documents,
	payments,
	type DocumentRow
} from '$lib/server/db/schema';
import { logActivity } from '$lib/server/services/activity';

/** 10 MB per file, per the product decision log. Enforced on the actual byte length. */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export type DocumentErrorCode =
	| 'EMPTY_FILE'
	| 'TOO_LARGE'
	| 'UNSUPPORTED_TYPE'
	| 'MIME_MISMATCH'
	| 'CONTENT_MISMATCH'
	| 'INVALID_RELATION'
	| 'STORAGE_FAILED';

export class DocumentError extends Error {
	constructor(
		readonly code: DocumentErrorCode,
		message: string
	) {
		super(message);
		this.name = 'DocumentError';
	}
}

interface Kind {
	extension: string;
	mime: string;
	matches: (bytes: Uint8Array) => boolean;
}

const startsWith = (bytes: Uint8Array, signature: number[]): boolean =>
	bytes.length >= signature.length && signature.every((value, index) => bytes[index] === value);

const KINDS: Kind[] = [
	{
		extension: 'pdf',
		mime: 'application/pdf',
		matches: (bytes) => startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]) // %PDF-
	},
	{
		extension: 'jpg',
		mime: 'image/jpeg',
		matches: (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff])
	},
	{
		extension: 'png',
		mime: 'image/png',
		matches: (bytes) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
	}
];

const EXTENSION_ALIASES: Record<string, Kind> = {
	pdf: KINDS[0],
	jpg: KINDS[1],
	jpeg: KINDS[1],
	png: KINDS[2]
};

export interface IncomingDocument {
	filename: string;
	declaredMime: string;
	data: Uint8Array;
}

export interface DocumentRelations {
	category?: string;
	relatedBudgetItemId?: string | null;
	relatedPaymentId?: string | null;
	relatedChecklistTaskId?: string | null;
}

export interface DocumentContext {
	weddingId: string;
	userId: string;
}

/** Basename only, control characters removed, bounded length. Never used as a path. */
export function sanitizeOriginalFilename(filename: string): string {
	const base = (filename.split(/[\\/]/).pop() ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
	return base.slice(0, 255) || 'dokumen';
}

export function detectKind(data: Uint8Array): Kind | null {
	if (data.length === 0) return null;
	return KINDS.find((kind) => kind.matches(data)) ?? null;
}

function validate(input: IncomingDocument): Kind {
	const bytes = input.data;
	if (bytes.length === 0) throw new DocumentError('EMPTY_FILE', 'Berkas kosong.');
	if (bytes.length > MAX_DOCUMENT_BYTES) {
		throw new DocumentError('TOO_LARGE', 'Ukuran berkas maksimal 10 MB.');
	}
	const filename = sanitizeOriginalFilename(input.filename);
	const extension = filename.includes('.') ? filename.split('.').pop()!.toLowerCase() : '';
	const kind = EXTENSION_ALIASES[extension];
	if (!kind) {
		throw new DocumentError('UNSUPPORTED_TYPE', 'Hanya berkas PDF, JPEG, atau PNG yang diizinkan.');
	}
	const declared = (input.declaredMime.split(';')[0] ?? '').trim().toLowerCase();
	if (declared !== kind.mime) {
		throw new DocumentError('MIME_MISMATCH', 'Tipe MIME tidak sesuai dengan ekstensi berkas.');
	}
	if (!kind.matches(bytes)) {
		throw new DocumentError(
			'CONTENT_MISMATCH',
			'Isi berkas tidak sesuai dengan tipe yang dinyatakan.'
		);
	}
	return kind;
}

function randomStorageKey(kind: Kind): string {
	return `${crypto.randomBytes(16).toString('hex')}.${kind.extension}`;
}

const STORAGE_KEY_PATTERN = /^[a-f0-9]{32}\.(pdf|jpg|png)$/;

/**
 * Resolve a storage key to an absolute path while proving it stays inside the upload
 * directory. Keys come from the database, but this guards corrupt or tampered rows.
 */
export function resolveStoragePath(uploadDir: string, storageKey: string): string {
	if (!STORAGE_KEY_PATTERN.test(storageKey)) {
		throw new DocumentError('STORAGE_FAILED', 'Kunci penyimpanan tidak valid.');
	}
	const base = path.resolve(uploadDir);
	const full = path.resolve(base, storageKey);
	if (path.dirname(full) !== base) {
		throw new DocumentError('STORAGE_FAILED', 'Kunci penyimpanan tidak valid.');
	}
	return full;
}

type RelationTable = 'budget' | 'payment' | 'task';

function assertRelation(
	db: Db,
	table: RelationTable,
	weddingId: string,
	id: string,
	label: string
): void {
	const row =
		table === 'budget'
			? db
					.select({ id: budgetItems.id })
					.from(budgetItems)
					.where(and(eq(budgetItems.weddingId, weddingId), eq(budgetItems.id, id)))
					.get()
			: table === 'payment'
				? db
						.select({ id: payments.id })
						.from(payments)
						.where(and(eq(payments.weddingId, weddingId), eq(payments.id, id)))
						.get()
				: db
						.select({ id: checklistTasks.id })
						.from(checklistTasks)
						.where(and(eq(checklistTasks.weddingId, weddingId), eq(checklistTasks.id, id)))
						.get();
	if (!row)
		throw new DocumentError('INVALID_RELATION', `${label} tidak ditemukan di workspace ini.`);
}

export interface DocumentView {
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
}

function toView(row: DocumentRow): DocumentView {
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

export async function saveDocument(
	db: Db,
	ctx: DocumentContext,
	uploadDir: string,
	input: IncomingDocument,
	relations: DocumentRelations = {}
): Promise<string> {
	const kind = validate(input);
	const category = (relations.category ?? '').trim().slice(0, 100) || 'Lainnya';

	if (relations.relatedBudgetItemId) {
		assertRelation(db, 'budget', ctx.weddingId, relations.relatedBudgetItemId, 'Item anggaran');
	}
	if (relations.relatedPaymentId) {
		assertRelation(db, 'payment', ctx.weddingId, relations.relatedPaymentId, 'Pembayaran');
	}
	if (relations.relatedChecklistTaskId) {
		assertRelation(db, 'task', ctx.weddingId, relations.relatedChecklistTaskId, 'Tugas');
	}

	const id = crypto.randomUUID();
	const storageKey = randomStorageKey(kind);
	const originalFilename = sanitizeOriginalFilename(input.filename);
	const fullPath = resolveStoragePath(uploadDir, storageKey);
	await fsp.mkdir(path.dirname(fullPath), { recursive: true });
	await fsp.writeFile(fullPath, input.data, { flag: 'wx', mode: 0o600 });

	try {
		db.transaction((tx) => {
			tx.insert(documents)
				.values({
					id,
					weddingId: ctx.weddingId,
					originalFilename,
					storageKey,
					mimeType: kind.mime,
					fileSize: input.data.length,
					category,
					relatedBudgetItemId: relations.relatedBudgetItemId ?? null,
					relatedPaymentId: relations.relatedPaymentId ?? null,
					relatedChecklistTaskId: relations.relatedChecklistTaskId ?? null,
					uploadedBy: ctx.userId
				})
				.run();
			logActivity(tx, {
				weddingId: ctx.weddingId,
				actorUserId: ctx.userId,
				action: 'document.created',
				entityType: 'document',
				entityId: id,
				summary: `Mengunggah dokumen "${originalFilename}".`
			});
		});
	} catch (error) {
		await fsp.unlink(fullPath).catch(() => undefined);
		throw error;
	}
	return id;
}

export async function listDocuments(
	db: Db,
	weddingId: string,
	category?: string
): Promise<DocumentView[]> {
	const filters = [eq(documents.weddingId, weddingId)];
	if (category) filters.push(eq(documents.category, category));
	const rows = await db
		.select()
		.from(documents)
		.where(and(...filters))
		.orderBy(desc(documents.createdAt));
	return rows.map(toView);
}

export interface DocumentFile {
	document: DocumentView;
	filePath: string;
}

/** Scoped by wedding, so a valid id from another workspace is indistinguishable from missing. */
export async function getDocumentFile(
	db: Db,
	weddingId: string,
	id: string,
	uploadDir: string
): Promise<DocumentFile | null> {
	const rows = await db
		.select()
		.from(documents)
		.where(and(eq(documents.weddingId, weddingId), eq(documents.id, id)))
		.limit(1);
	const row = rows[0];
	if (!row) return null;
	const filePath = resolveStoragePath(uploadDir, row.storageKey);
	try {
		const stat = await fsp.stat(filePath);
		if (!stat.isFile()) return null;
	} catch {
		return null;
	}
	return { document: toView(row), filePath };
}

/**
 * Delete metadata and file together. The file is first renamed to a quarantine name in the
 * same directory; the row is removed in a transaction; only then is the file unlinked.
 * A failed transaction restores the original name, so no half-deleted state is left.
 */
export async function deleteDocument(
	db: Db,
	ctx: DocumentContext,
	uploadDir: string,
	id: string
): Promise<boolean> {
	const rows = await db
		.select({ originalFilename: documents.originalFilename, storageKey: documents.storageKey })
		.from(documents)
		.where(and(eq(documents.weddingId, ctx.weddingId), eq(documents.id, id)))
		.limit(1);
	const row = rows[0];
	if (!row) return false;

	const filePath = resolveStoragePath(uploadDir, row.storageKey);
	const quarantine = `${filePath}.deleting-${crypto.randomBytes(8).toString('hex')}`;
	let moved = false;
	try {
		await fsp.rename(filePath, quarantine);
		moved = true;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
	}

	try {
		db.transaction((tx) => {
			tx.delete(documents)
				.where(and(eq(documents.weddingId, ctx.weddingId), eq(documents.id, id)))
				.run();
			logActivity(tx, {
				weddingId: ctx.weddingId,
				actorUserId: ctx.userId,
				action: 'document.deleted',
				entityType: 'document',
				entityId: id,
				summary: `Menghapus dokumen "${row.originalFilename}".`
			});
		});
	} catch (error) {
		if (moved) await fsp.rename(quarantine, filePath).catch(() => undefined);
		throw error;
	}

	if (moved)
		await fsp.unlink(quarantine).catch((error) => {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		});
	return true;
}
