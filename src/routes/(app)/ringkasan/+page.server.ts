import { desc, eq } from 'drizzle-orm';
import type { PageServerLoad } from './$types';
import { getDb } from '$lib/server/db/client';
import { activityLogs, users } from '$lib/server/db/schema';
import { budgetSummary, categoryBreakdown } from '$lib/server/services/budgets';
import { listChecklist } from '$lib/server/services/checklists';
import { listVendors } from '$lib/server/services/vendors';

export const load: PageServerLoad = async ({ parent }) => {
	const { wedding } = await parent();
	if (!wedding) return { summary: null, categories: [], tasks: [], activity: [], vendors: [] };
	const db = getDb();

	const [summary, categories, checklist, activity, vendors] = await Promise.all([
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
		listVendors(db, wedding.id)
	]);

	const openTasks = checklist
		.flatMap((category) => category.tasks.map((task) => ({ ...task, categoryName: category.name })))
		.filter((task) => task.status === 'todo' || task.status === 'in_progress')
		.slice(0, 5);

	return { summary, categories, tasks: openTasks, activity, vendors };
};
