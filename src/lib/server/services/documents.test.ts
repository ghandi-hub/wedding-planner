import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDatabase, runMigrations } from '../db/client';
import type { Db } from '../db/client';
import {
	MAX_DOCUMENT_BYTES,
	DocumentError,
	deleteDocument,
	getDocumentFile,
	listDocuments,
	saveDocument
} from './documents';
import { createDocumentsApi } from '../documents-api';
import type { RequestEvent } from '@sveltejs/kit';

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);

let connection: ReturnType<typeof createDatabase>;
let db: Db;
let dir: string;
const ctx = { weddingId: 'w1', userId: 'u1' };

beforeEach(() => {
	connection = createDatabase(':memory:');
	runMigrations(connection.db);
	connection.sqlite.exec(`
		INSERT INTO users (id,email,display_name,password_hash) VALUES
			('u1','one@example.test','One','test-only'),
			('u2','two@example.test','Two','test-only');
		INSERT INTO weddings (id,title) VALUES ('w1','One'),('w2','Two');
		INSERT INTO wedding_members (id,wedding_id,user_id,status) VALUES
			('m1','w1','u1','active'),('m2','w2','u2','active');
		INSERT INTO budget_categories (id,wedding_id,name) VALUES ('c1','w1','Food'),('c2','w2','Other');
		INSERT INTO budget_items (id,wedding_id,category_id,title,planned_amount) VALUES
			('b1','w1','c1','Dinner',1000),('b2','w2','c2','Other',1000);
		INSERT INTO checklist_categories (id,wedding_id,name) VALUES ('cc1','w1','Day');
		INSERT INTO checklist_tasks (id,wedding_id,category_id,title) VALUES ('t1','w1','cc1','Book');
		INSERT INTO payments (id,wedding_id,budget_item_id,amount,paid_at) VALUES
			('p1','w1','b1',100,unixepoch()*1000);
	`);
	db = connection.db;
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-docs-'));
});

afterEach(() => {
	connection.sqlite.close();
	fs.rmSync(dir, { recursive: true, force: true });
});

function savedFile(key: string): string {
	return path.join(dir, key);
}

describe('upload validation', () => {
	it.each([
		['invoice.pdf', 'application/pdf', PDF, 'application/pdf'],
		['photo.jpg', 'image/jpeg', JPEG, 'image/jpeg'],
		['scan.jpeg', 'image/jpeg', JPEG, 'image/jpeg'],
		['image.png', 'image/png', PNG, 'image/png']
	])('accepts %s with real magic bytes', async (filename, declaredMime, data, storedMime) => {
		const id = await saveDocument(db, ctx, dir, { filename, declaredMime, data });
		const record = connection.sqlite
			.prepare('SELECT * FROM documents WHERE id = ?')
			.get(id) as Record<string, unknown>;
		expect(record.mime_type).toBe(storedMime);
		expect(record.original_filename).toBe(filename);
		expect(String(record.storage_key)).toMatch(/^[a-f0-9]{32}\.(pdf|jpg|png)$/);
		expect(String(record.storage_key)).not.toContain(filename);
		expect(fs.existsSync(savedFile(String(record.storage_key)))).toBe(true);
		expect(fs.existsSync(path.join(dir, filename))).toBe(false);
	});

	it('stores uploads outside the public static directory', async () => {
		await saveDocument(db, ctx, dir, {
			filename: 'a.pdf',
			declaredMime: 'application/pdf',
			data: PDF
		});
		expect(path.resolve(dir).startsWith(path.resolve(process.cwd(), 'static'))).toBe(false);
		expect(fs.readdirSync(dir)).toHaveLength(1);
	});

	it.each([
		[
			'empty file',
			{ filename: 'a.pdf', declaredMime: 'application/pdf', data: new Uint8Array() },
			'EMPTY_FILE'
		],
		[
			'oversized file',
			{
				filename: 'a.pdf',
				declaredMime: 'application/pdf',
				data: new Uint8Array(MAX_DOCUMENT_BYTES + 1).fill(0x25)
			},
			'TOO_LARGE'
		],
		[
			'bad extension',
			{ filename: 'a.exe', declaredMime: 'application/pdf', data: PDF },
			'UNSUPPORTED_TYPE'
		],
		[
			'mime not matching extension',
			{ filename: 'a.pdf', declaredMime: 'image/png', data: PDF },
			'MIME_MISMATCH'
		],
		[
			'spoofed content',
			{ filename: 'a.pdf', declaredMime: 'application/pdf', data: PNG },
			'CONTENT_MISMATCH'
		],
		[
			'unknown magic bytes',
			{ filename: 'a.png', declaredMime: 'image/png', data: new Uint8Array([1, 2, 3, 4]) },
			'CONTENT_MISMATCH'
		]
	])('rejects %s', async (_label, input, code) => {
		await expect(saveDocument(db, ctx, dir, input)).rejects.toMatchObject({ code });
		expect(connection.sqlite.prepare('SELECT count(*) AS n FROM documents').get()).toEqual({
			n: 0
		});
		expect(fs.readdirSync(dir)).toHaveLength(0);
	});

	it('sanitizes traversal filenames and never writes outside the upload dir', async () => {
		const id = await saveDocument(db, ctx, dir, {
			filename: '../../etc/passwd.pdf',
			declaredMime: 'application/pdf',
			data: PDF
		});
		const record = connection.sqlite
			.prepare('SELECT original_filename, storage_key FROM documents WHERE id = ?')
			.get(id) as Record<string, string>;
		expect(record.original_filename).toBe('passwd.pdf');
		expect(fs.existsSync(path.join(dir, record.storage_key))).toBe(true);
		expect(path.dirname(path.join(dir, record.storage_key))).toBe(path.resolve(dir));
	});

	it('rejects related ids from another wedding', async () => {
		await expect(
			saveDocument(
				db,
				ctx,
				dir,
				{ filename: 'a.pdf', declaredMime: 'application/pdf', data: PDF },
				{
					relatedBudgetItemId: 'b2'
				}
			)
		).rejects.toBeInstanceOf(DocumentError);
		await expect(
			saveDocument(
				db,
				ctx,
				dir,
				{ filename: 'a.pdf', declaredMime: 'application/pdf', data: PDF },
				{
					relatedPaymentId: 'missing'
				}
			)
		).rejects.toMatchObject({ code: 'INVALID_RELATION' });
	});
});

describe('workspace isolation and delete consistency', () => {
	it('scopes reads to the wedding', async () => {
		const id = await saveDocument(
			db,
			ctx,
			dir,
			{ filename: 'a.pdf', declaredMime: 'application/pdf', data: PDF },
			{ category: 'Kontrak' }
		);
		expect(await getDocumentFile(db, 'w2', id, dir)).toBeNull();
		expect(await getDocumentFile(db, 'w1', id, dir)).not.toBeNull();
		const other = await listDocuments(db, 'w2');
		expect(other).toEqual([]);
		const own = await listDocuments(db, 'w1');
		expect(own).toHaveLength(1);
		expect(own[0]).toMatchObject({ id, category: 'Kontrak' });
		expect(own[0]).not.toHaveProperty('storageKey');
	});

	it('refuses to delete another wedding document and keeps the file', async () => {
		const id = await saveDocument(db, ctx, dir, {
			filename: 'a.pdf',
			declaredMime: 'application/pdf',
			data: PDF
		});
		const key = (
			connection.sqlite.prepare('SELECT storage_key FROM documents WHERE id = ?').get(id) as {
				storage_key: string;
			}
		).storage_key;
		expect(await deleteDocument(db, { weddingId: 'w2', userId: 'u2' }, dir, id)).toBe(false);
		expect(fs.existsSync(savedFile(key))).toBe(true);
		expect(connection.sqlite.prepare('SELECT count(*) AS n FROM documents').get()).toEqual({
			n: 1
		});
	});

	it('deletes file, row and writes an audit entry', async () => {
		const id = await saveDocument(db, ctx, dir, {
			filename: 'contract.pdf',
			declaredMime: 'application/pdf',
			data: PDF
		});
		const key = (
			connection.sqlite.prepare('SELECT storage_key FROM documents WHERE id = ?').get(id) as {
				storage_key: string;
			}
		).storage_key;
		expect(await deleteDocument(db, ctx, dir, id)).toBe(true);
		expect(fs.existsSync(savedFile(key))).toBe(false);
		expect(connection.sqlite.prepare('SELECT count(*) AS n FROM documents').get()).toEqual({
			n: 0
		});
		const logs = connection.sqlite
			.prepare('SELECT action FROM activity_logs WHERE entity_id = ? ORDER BY created_at')
			.all(id) as { action: string }[];
		expect(logs.map((entry) => entry.action)).toContain('document.deleted');
	});
});

function fakeEvent(
	locals: Partial<App.Locals>,
	init: { method?: string; body?: BodyInit; headers?: Record<string, string>; id?: string } = {}
): RequestEvent {
	const url = new URL(
		init.id ? `http://localhost/api/documents/${init.id}` : 'http://localhost/api/documents'
	);
	const request = new Request(url, {
		method: init.method ?? 'GET',
		body: init.body,
		headers: { origin: 'http://localhost', ...(init.headers ?? {}) }
	});
	return {
		request,
		url,
		params: { id: init.id },
		locals: { user: null, membership: null, wedding: null, sessionId: null, ...locals },
		cookies: { get: () => undefined, delete: () => undefined },
		getClientAddress: () => '127.0.0.1'
	} as unknown as RequestEvent;
}

const memberLocals: Partial<App.Locals> = {
	user: { id: 'u1', email: 'one@example.test', displayName: 'One', status: 'active' },
	membership: { id: 'm1', role: 'owner', status: 'active' },
	wedding: {
		id: 'w1',
		title: 'One',
		partnerOneName: null,
		partnerTwoName: null,
		weddingDate: null,
		location: null,
		timezone: 'Asia/Jakarta'
	}
};

describe('documents API authorization and download headers', () => {
	const api = () => createDocumentsApi({ db: () => db, uploadDir: () => dir });

	it('rejects unauthenticated list', async () => {
		const response = await api().list(fakeEvent({}));
		expect(response.status).toBe(401);
	});

	it('uploads via multipart then downloads with attachment headers', async () => {
		const form = new FormData();
		form.append('file', new File([PDF], 'invitation.pdf', { type: 'application/pdf' }));
		form.append('category', 'Kontrak');
		const upload = await api().upload(fakeEvent(memberLocals, { method: 'POST', body: form }));
		expect(upload.status).toBe(201);
		const { document } = (await upload.json()) as { document: { id: string } };
		expect(document.id).toBeTruthy();

		const download = await api().download(fakeEvent(memberLocals, { id: document.id }));
		expect(download.status).toBe(200);
		expect(download.headers.get('content-type')).toBe('application/pdf');
		expect(download.headers.get('content-disposition')).toContain('attachment;');
		expect(download.headers.get('content-disposition')).toContain('invitation.pdf');
		expect(download.headers.get('x-content-type-options')).toBe('nosniff');
		expect(new Uint8Array(await download.arrayBuffer())).toEqual(PDF);

		const foreign = await api().download(
			fakeEvent(
				{
					user: { id: 'u2', email: 'two@example.test', displayName: 'Two', status: 'active' },
					membership: { id: 'm2', role: 'owner', status: 'active' },
					wedding: {
						id: 'w2',
						title: 'Two',
						partnerOneName: null,
						partnerTwoName: null,
						weddingDate: null,
						location: null,
						timezone: 'Asia/Jakarta'
					}
				},
				{ id: document.id }
			)
		);
		expect(foreign.status).toBe(404);
	});

	it('rejects cross-origin upload and oversized upload', async () => {
		const form = new FormData();
		form.append('file', new File([PDF], 'a.pdf', { type: 'application/pdf' }));
		const crossSite = await api().upload(
			fakeEvent(memberLocals, {
				method: 'POST',
				body: form,
				headers: { origin: 'https://evil.example' }
			})
		);
		expect(crossSite.status).toBe(403);

		const big = new FormData();
		big.append(
			'file',
			new File([new Uint8Array(MAX_DOCUMENT_BYTES + 1)], 'a.pdf', { type: 'application/pdf' })
		);
		const oversized = await api().upload(fakeEvent(memberLocals, { method: 'POST', body: big }));
		expect(oversized.status).toBe(413);
	});
});
