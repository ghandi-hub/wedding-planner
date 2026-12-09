import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db/client';
import { and, eq } from 'drizzle-orm';
import { users, weddingMembers } from '$lib/server/db/schema';
import {
	createChecklistCategory,
	createTask,
	deleteTask,
	getTask,
	listChecklist,
	toggleTask,
	updateTask
} from '$lib/server/services/checklists';
import { parseDateInput } from '$lib/format';

const messageFor = (error: unknown) =>
	error instanceof Error && error.message ? error.message : 'Tugas gagal disimpan.';

export const load: PageServerLoad = async ({ parent }) => {
	const { wedding } = await parent();
	if (!wedding) return { categories: [], members: [] };
	const db = getDb();
	const [categories, members] = await Promise.all([
		listChecklist(db, wedding.id),
		db
			.select({ id: users.id, displayName: users.displayName })
			.from(weddingMembers)
			.innerJoin(users, eq(users.id, weddingMembers.userId))
			.where(and(eq(weddingMembers.weddingId, wedding.id), eq(weddingMembers.status, 'active')))
	]);
	return { categories, members };
};

export const actions: Actions = {
	addCategory: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const name = String((await request.formData()).get('name') ?? '').trim();
		if (!name) return fail(400, { error: 'Nama kategori wajib diisi.' });
		try {
			createChecklistCategory(
				getDb(),
				{ weddingId: locals.wedding.id, userId: locals.user.id },
				name
			);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	},

	addTask: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const priority = String(form.get('priority') ?? 'medium');
		const title = String(form.get('title') ?? '').trim();
		if (!title) return fail(400, { error: 'Judul tugas wajib diisi.' });
		try {
			createTask(
				getDb(),
				{ weddingId: locals.wedding.id, userId: locals.user.id },
				{
					categoryId: String(form.get('categoryId') ?? ''),
					title,
					description: String(form.get('description') ?? '').trim() || undefined,
					dueDate: parseDateInput(String(form.get('dueDate') ?? '')),
					priority: priority === 'high' || priority === 'low' ? priority : 'medium',
					status: 'todo',
					assigneeType: form.get('assigneeUserId') ? 'user' : 'both',
					assigneeUserId: form.get('assigneeUserId')
						? String(form.get('assigneeUserId'))
						: undefined
				}
			);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	},

	updateTask: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const id = String(form.get('id') ?? '');
		const title = String(form.get('title') ?? '').trim();
		if (!id) return fail(400, { error: 'Tugas tidak ditemukan.' });
		if (!title) return fail(400, { error: 'Judul tugas wajib diisi.' });
		const db = getDb();
		const existing = await getTask(db, locals.wedding.id, id);
		if (!existing) return fail(404, { error: 'Tugas tidak ditemukan.' });
		const priority = String(form.get('priority') ?? 'medium');
		try {
			updateTask(db, { weddingId: locals.wedding.id, userId: locals.user.id }, id, {
				categoryId: String(form.get('categoryId') ?? ''),
				title,
				description: String(form.get('description') ?? '').trim() || undefined,
				dueDate: parseDateInput(String(form.get('dueDate') ?? '')),
				priority: priority === 'high' || priority === 'low' ? priority : 'medium',
				// Status stays as it is; it changes through the toggle, not this form.
				status: existing.status as 'todo' | 'in_progress' | 'done' | 'cancelled',
				assigneeType: form.get('assigneeUserId') ? 'user' : 'both',
				assigneeUserId: form.get('assigneeUserId') ? String(form.get('assigneeUserId')) : undefined
			});
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	},

	toggle: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const id = String((await request.formData()).get('id') ?? '');
		if (!id) return fail(400, { error: 'Tugas tidak ditemukan.' });
		try {
			toggleTask(getDb(), { weddingId: locals.wedding.id, userId: locals.user.id }, id);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	},

	remove: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const id = String((await request.formData()).get('id') ?? '');
		if (!id) return fail(400, { error: 'Tugas tidak ditemukan.' });
		try {
			deleteTask(getDb(), { weddingId: locals.wedding.id, userId: locals.user.id }, id);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	}
};
