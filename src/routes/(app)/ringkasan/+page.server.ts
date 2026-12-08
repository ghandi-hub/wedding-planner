import { desc, eq } from 'drizzle-orm';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db/client';
import { activityLogs, users } from '$lib/server/db/schema';
import { budgetSummary, categoryBreakdown, listBudgetItems } from '$lib/server/services/budgets';
import { listChecklist } from '$lib/server/services/checklists';
import { listVendors } from '$lib/server/services/vendors';
import { updateWeddingDetails } from '$lib/server/services/weddings';
import { listFundingSources } from '$lib/server/services/budgets';
import { parseDateInput } from '$lib/format';

export const load: PageServerLoad = async ({ parent }) => {
	const { wedding } = await parent();
	if (!wedding) return { summary: null, categories: [], tasks: [], activity: [], vendors: [] };
	const db = getDb();

	const [summary, categories, checklist, activity, vendors, sources, items] = await Promise.all([
		budgetSummary(db, wedding.id),
		categoryBreakdown(db, wedding.id),
		listChecklist(db, wedding.id),
		db
			.select({
				id: activityLogs.id,
				summary: activityLogs.summary,
				action: activityLogs.action,
				createdAt: activityLogs.createdAt,
				actorName: users.displayName
			})
			.from(activityLogs)
			.leftJoin(users, eq(users.id, activityLogs.actorUserId))
			.where(eq(activityLogs.weddingId, wedding.id))
			.orderBy(desc(activityLogs.createdAt))
			.limit(5),
		listVendors(db, wedding.id),
		listFundingSources(db, wedding.id),
		listBudgetItems(db, wedding.id)
	]);

	const totalSourceBalance = sources.reduce((sum, source) => sum + source.balance, 0);
	const openTasks = checklist
		.flatMap((category) => category.tasks.map((task) => ({ ...task, categoryName: category.name })))
		.filter((task) => task.status === 'todo' || task.status === 'in_progress')
		.slice(0, 5);

	return {
		summary,
		categories,
		tasks: openTasks,
		activity,
		vendors,
		totalSourceBalance,
		budgetItemCount: items.length
	};
};

export const actions: Actions = {
	updateWedding: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const dateRaw = String(form.get('weddingDate') ?? '').trim();
		const weddingDate = dateRaw ? parseDateInput(dateRaw) : null;
		if (dateRaw && weddingDate === null)
			return fail(400, { error: 'Tanggal pernikahan tidak valid.' });
		try {
			updateWeddingDetails(
				getDb(),
				{ weddingId: locals.wedding.id, userId: locals.user.id },
				{
					title: String(form.get('title') ?? '').trim() || undefined,
					weddingDate,
					location: String(form.get('location') ?? '').trim()
				}
			);
		} catch (error) {
			const code = error instanceof Error ? error.message : '';
			return fail(400, {
				error:
					code === 'INVALID_TITLE' ? 'Judul pernikahan tidak valid.' : 'Perubahan gagal disimpan.'
			});
		}
		return { ok: true, wedding: true };
	}
};
