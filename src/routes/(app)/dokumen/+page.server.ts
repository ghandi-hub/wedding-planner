import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db/client';
import { deleteDocument, listDocuments, saveDocument } from '$lib/server/services/documents';
import { uploadDir } from '$lib/server/env';

const MAX_BYTES = 10 * 1024 * 1024;

const messageFor = (error: unknown) => {
	const code = error instanceof Error ? error.message : '';
	const map: Record<string, string> = {
		TOO_LARGE: 'Ukuran berkas melebihi 10 MB.',
		UNSUPPORTED_TYPE: 'Hanya PDF, JPEG, atau PNG yang diterima.',
		MIME_MISMATCH: 'Isi berkas tidak cocok dengan tipe yang dinyatakan.',
		CONTENT_MISMATCH: 'Isi berkas tidak cocok dengan tipe yang dinyatakan.',
		EMPTY_FILE: 'Berkas kosong.',
		STORAGE_FAILED: 'Penyimpanan berkas gagal, coba lagi.'
	};
	return map[code] ?? 'Dokumen gagal disimpan.';
};

export const load: PageServerLoad = async ({ parent }) => {
	const { wedding } = await parent();
	if (!wedding) return { documents: [] };
	return { documents: await listDocuments(getDb(), wedding.id) };
};

export const actions: Actions = {
	upload: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const file = form.get('file');
		if (!(file instanceof File) || file.size === 0)
			return fail(400, { error: 'Pilih berkas dulu.' });
		if (file.size > MAX_BYTES) return fail(400, { error: 'Ukuran berkas melebihi 10 MB.' });
		try {
			await saveDocument(
				getDb(),
				{ weddingId: locals.wedding.id, userId: locals.user.id },
				uploadDir(),
				{
					filename: file.name,
					declaredMime: file.type,
					data: new Uint8Array(await file.arrayBuffer())
				},
				{ category: String(form.get('category') ?? '').trim() || undefined }
			);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	},

	remove: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const id = String((await request.formData()).get('id') ?? '');
		if (!id) return fail(400, { error: 'Dokumen tidak ditemukan.' });
		try {
			await deleteDocument(
				getDb(),
				{ weddingId: locals.wedding.id, userId: locals.user.id },
				uploadDir(),
				id
			);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	}
};
