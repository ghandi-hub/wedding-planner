import crypto from 'node:crypto';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Db } from '$lib/server/db/client';
import { checklistCategories, checklistTasks, users, weddingMembers } from '$lib/server/db/schema';
import { logActivity } from '$lib/server/services/activity';

export const PRIORITY_LABEL: Record<string, string> = {
	low: 'Rendah',
	medium: 'Sedang',
	high: 'Tinggi'
};

export const TASK_STATUS_LABEL: Record<string, string> = {
	todo: 'Belum mulai',
	in_progress: 'Dikerjakan',
	done: 'Selesai',
	cancelled: 'Dibatalkan'
};

export async function listChecklist(db: Db, weddingId: string) {
	const categories = await db
		.select()
		.from(checklistCategories)
		.where(eq(checklistCategories.weddingId, weddingId))
		.orderBy(asc(checklistCategories.sortOrder), asc(checklistCategories.name));

	const tasks = await db
		.select({
			id: checklistTasks.id,
			categoryId: checklistTasks.categoryId,
			title: checklistTasks.title,
			description: checklistTasks.description,
			dueDate: checklistTasks.dueDate,
			priority: checklistTasks.priority,
			status: checklistTasks.status,
			assigneeType: checklistTasks.assigneeType,
			assigneeUserId: checklistTasks.assigneeUserId,
			assigneeName: users.displayName,
			completedAt: checklistTasks.completedAt
		})
		.from(checklistTasks)
		.leftJoin(users, eq(users.id, checklistTasks.assigneeUserId))
		.where(eq(checklistTasks.weddingId, weddingId))
		.orderBy(asc(checklistTasks.dueDate), asc(checklistTasks.createdAt));

	return categories.map((category) => {
		const categoryTasks = tasks.filter((task) => task.categoryId === category.id);
		const active = categoryTasks.filter((task) => task.status !== 'cancelled');
		const done = active.filter((task) => task.status === 'done');
		return {
			...category,
			tasks: categoryTasks,
			total: active.length,
			done: done.length,
			percent: active.length === 0 ? 0 : Math.round((done.length / active.length) * 100)
		};
	});
}

export async function listCategories(db: Db, weddingId: string) {
	return db
		.select()
		.from(checklistCategories)
		.where(eq(checklistCategories.weddingId, weddingId))
		.orderBy(asc(checklistCategories.sortOrder), asc(checklistCategories.name));
}

export async function getTask(db: Db, weddingId: string, id: string) {
	const rows = await db
		.select()
		.from(checklistTasks)
		.where(and(eq(checklistTasks.weddingId, weddingId), eq(checklistTasks.id, id)))
		.limit(1);
	return rows[0] ?? null;
}

export async function createChecklistCategory(
	db: Db,
	ctx: { weddingId: string; userId: string },
	name: string
): Promise<string> {
	const id = crypto.randomUUID();
	db.transaction((tx) => {
		const max = tx
			.select({ value: sql<number>`coalesce(max(${checklistCategories.sortOrder}), -1)` })
			.from(checklistCategories)
			.where(eq(checklistCategories.weddingId, ctx.weddingId))
			.get();
		tx.insert(checklistCategories)
			.values({ id, weddingId: ctx.weddingId, name, sortOrder: Number(max?.value ?? -1) + 1 })
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'checklist_category.created',
			entityType: 'checklist_category',
			entityId: id,
			summary: `Menambahkan kategori checklist "${name}".`
		});
	});
	return id;
}

export interface TaskInput {
	categoryId: string;
	title: string;
	description?: string;
	dueDate: Date | null;
	priority: 'low' | 'medium' | 'high';
	status: 'todo' | 'in_progress' | 'done' | 'cancelled';
	assigneeType: 'both' | 'user';
	assigneeUserId?: string;
}

function requireTaskReferences(db: Pick<Db, 'select'>, weddingId: string, input: TaskInput): void {
	const category = db
		.select({ id: checklistCategories.id })
		.from(checklistCategories)
		.where(
			and(
				eq(checklistCategories.weddingId, weddingId),
				eq(checklistCategories.id, input.categoryId)
			)
		)
		.get();
	if (!category) throw new Error('Kategori checklist tidak ditemukan di workspace ini.');
	if (input.assigneeType === 'user') {
		const member =
			input.assigneeUserId &&
			db
				.select({ id: weddingMembers.id })
				.from(weddingMembers)
				.where(
					and(
						eq(weddingMembers.weddingId, weddingId),
						eq(weddingMembers.userId, input.assigneeUserId),
						eq(weddingMembers.status, 'active')
					)
				)
				.get();
		if (!member) throw new Error('Pengguna bukan anggota workspace ini.');
	}
}

export function createTask(
	db: Db,
	ctx: { weddingId: string; userId: string },
	input: TaskInput
): string {
	const id = crypto.randomUUID();
	db.transaction((tx) => {
		requireTaskReferences(tx, ctx.weddingId, input);
		tx.insert(checklistTasks)
			.values({
				id,
				weddingId: ctx.weddingId,
				categoryId: input.categoryId,
				title: input.title,
				description: input.description ?? null,
				dueDate: input.dueDate,
				priority: input.priority,
				status: input.status,
				assigneeType: input.assigneeType,
				assigneeUserId: input.assigneeType === 'user' ? input.assigneeUserId : null,
				completedAt: input.status === 'done' ? new Date() : null,
				createdBy: ctx.userId,
				updatedBy: ctx.userId
			})
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'checklist_task.created',
			entityType: 'checklist_task',
			entityId: id,
			summary: `Menambahkan tugas "${input.title}".`
		});
	});
	return id;
}

export function updateTask(
	db: Db,
	ctx: { weddingId: string; userId: string },
	id: string,
	input: TaskInput
): void {
	db.transaction((tx) => {
		requireTaskReferences(tx, ctx.weddingId, input);
		const before = tx
			.select({ status: checklistTasks.status, completedAt: checklistTasks.completedAt })
			.from(checklistTasks)
			.where(and(eq(checklistTasks.weddingId, ctx.weddingId), eq(checklistTasks.id, id)))
			.all()[0];

		if (!before) return;
		let completedAt = before.completedAt ?? null;
		if (input.status === 'done' && !completedAt) completedAt = new Date();
		if (input.status !== 'done') completedAt = null;

		tx.update(checklistTasks)
			.set({
				categoryId: input.categoryId,
				title: input.title,
				description: input.description ?? null,
				dueDate: input.dueDate,
				priority: input.priority,
				status: input.status,
				assigneeType: input.assigneeType,
				assigneeUserId: input.assigneeType === 'user' ? input.assigneeUserId : null,
				completedAt,
				updatedBy: ctx.userId,
				updatedAt: new Date()
			})
			.where(and(eq(checklistTasks.weddingId, ctx.weddingId), eq(checklistTasks.id, id)))
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'checklist_task.updated',
			entityType: 'checklist_task',
			entityId: id,
			summary: `Memperbarui tugas "${input.title}".`
		});
	});
}

export function toggleTask(db: Db, ctx: { weddingId: string; userId: string }, id: string): void {
	db.transaction((tx) => {
		const task = tx
			.select({ title: checklistTasks.title, status: checklistTasks.status })
			.from(checklistTasks)
			.where(and(eq(checklistTasks.weddingId, ctx.weddingId), eq(checklistTasks.id, id)))
			.all()[0];
		if (!task) return;
		const next = task.status === 'done' ? 'todo' : 'done';
		tx.update(checklistTasks)
			.set({
				status: next,
				completedAt: next === 'done' ? new Date() : null,
				updatedBy: ctx.userId,
				updatedAt: new Date()
			})
			.where(and(eq(checklistTasks.weddingId, ctx.weddingId), eq(checklistTasks.id, id)))
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: next === 'done' ? 'checklist_task.completed' : 'checklist_task.reopened',
			entityType: 'checklist_task',
			entityId: id,
			summary:
				next === 'done'
					? `Menyelesaikan tugas "${task.title}".`
					: `Membuka lagi tugas "${task.title}".`
		});
	});
}

export function deleteTask(db: Db, ctx: { weddingId: string; userId: string }, id: string): void {
	db.transaction((tx) => {
		const task = tx
			.select({ title: checklistTasks.title })
			.from(checklistTasks)
			.where(and(eq(checklistTasks.weddingId, ctx.weddingId), eq(checklistTasks.id, id)))
			.all()[0];
		if (!task) return;
		tx.delete(checklistTasks)
			.where(and(eq(checklistTasks.weddingId, ctx.weddingId), eq(checklistTasks.id, id)))
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'checklist_task.deleted',
			entityType: 'checklist_task',
			entityId: id,
			summary: `Menghapus tugas "${task?.title ?? ''}".`
		});
	});
}
