import crypto from 'node:crypto';
import { and, asc, eq, isNotNull, sql } from 'drizzle-orm';
import type { Db } from '$lib/server/db/client';
import {
	budgetCategories,
	budgetItems,
	fundingSources,
	payments,
	vendors,
	users,
	weddingMembers
} from '$lib/server/db/schema';
import { logActivity } from '$lib/server/services/activity';
import { paymentStatus, type PaymentStatus } from '$lib/payment-status';

const paidTotals = (db: Db, weddingId: string) =>
	db
		.select({
			itemId: payments.budgetItemId,
			paid: sql<number>`coalesce(sum(${payments.amount}), 0)`.as('paid_total')
		})
		.from(payments)
		.where(eq(payments.weddingId, weddingId))
		.groupBy(payments.budgetItemId)
		.as('paid_totals');

export interface BudgetRow {
	id: string;
	title: string;
	description: string | null;
	categoryId: string;
	categoryName: string;
	ownershipType: 'shared' | 'individual';
	ownerUserId: string | null;
	plannedAmount: number;
	committedAmount: number;
	paidAmount: number;
	vendorId: string | null;
	vendorName: string | null;
	dueDate: Date | null;
	status: 'planned' | 'confirmed' | 'cancelled';
	paymentStatus: PaymentStatus;
}

export async function listBudgetItems(db: Db, weddingId: string): Promise<BudgetRow[]> {
	const paid = paidTotals(db, weddingId);
	const rows = await db
		.select({
			id: budgetItems.id,
			title: budgetItems.title,
			description: budgetItems.description,
			categoryId: budgetItems.categoryId,
			categoryName: budgetCategories.name,
			ownershipType: budgetItems.ownershipType,
			ownerUserId: budgetItems.ownerUserId,
			plannedAmount: budgetItems.plannedAmount,
			committedAmount: budgetItems.committedAmount,
			paidAmount: sql<number>`coalesce(${paid.paid}, 0)`,
			vendorId: budgetItems.vendorId,
			vendorName: vendors.name,
			dueDate: budgetItems.dueDate,
			status: budgetItems.status
		})
		.from(budgetItems)
		.innerJoin(budgetCategories, eq(budgetCategories.id, budgetItems.categoryId))
		.leftJoin(paid, eq(paid.itemId, budgetItems.id))
		.leftJoin(vendors, eq(vendors.id, budgetItems.vendorId))
		.where(eq(budgetItems.weddingId, weddingId))
		.orderBy(asc(budgetCategories.sortOrder), asc(budgetItems.createdAt));

	return rows.map((row) => {
		const committed = row.committedAmount ?? row.plannedAmount;
		return {
			...row,
			committedAmount: committed,
			paymentStatus: paymentStatus(committed, Number(row.paidAmount))
		};
	});
}

export async function getBudgetItem(db: Db, weddingId: string, id: string) {
	const rows = await db
		.select()
		.from(budgetItems)
		.where(and(eq(budgetItems.weddingId, weddingId), eq(budgetItems.id, id)))
		.limit(1);
	return rows[0] ?? null;
}

export async function listCategories(db: Db, weddingId: string) {
	return db
		.select()
		.from(budgetCategories)
		.where(and(eq(budgetCategories.weddingId, weddingId), eq(budgetCategories.isArchived, false)))
		.orderBy(asc(budgetCategories.sortOrder), asc(budgetCategories.name));
}

/** Returns the category when it belongs to the wedding, otherwise null. */
export async function getCategory(db: Db, weddingId: string, id: string) {
	const rows = await db
		.select()
		.from(budgetCategories)
		.where(and(eq(budgetCategories.weddingId, weddingId), eq(budgetCategories.id, id)))
		.limit(1);
	return rows[0] ?? null;
}

export async function createCategory(db: Db, weddingId: string, name: string): Promise<string> {
	const id = crypto.randomUUID();
	const max = await db
		.select({ value: sql<number>`coalesce(max(${budgetCategories.sortOrder}), -1)` })
		.from(budgetCategories)
		.where(eq(budgetCategories.weddingId, weddingId));
	db.insert(budgetCategories)
		.values({
			id,
			weddingId,
			name,
			sortOrder: Number(max[0]?.value ?? -1) + 1
		})
		.run();
	return id;
}

export async function renameCategory(db: Db, weddingId: string, id: string, name: string) {
	await db
		.update(budgetCategories)
		.set({ name, updatedAt: new Date() })
		.where(and(eq(budgetCategories.weddingId, weddingId), eq(budgetCategories.id, id)));
}

export async function archiveCategory(db: Db, weddingId: string, id: string) {
	await db
		.update(budgetCategories)
		.set({ isArchived: true, updatedAt: new Date() })
		.where(and(eq(budgetCategories.weddingId, weddingId), eq(budgetCategories.id, id)));
}

export interface BudgetItemInput {
	title: string;
	categoryId: string;
	description?: string;
	ownershipType: 'shared' | 'individual';
	ownerUserId?: string;
	plannedAmount: number;
	committedAmount: number | null;
	vendorId: string | null;
	dueDate: Date | null;
	status: 'planned' | 'confirmed' | 'cancelled';
}

function validateBudgetItem(db: Db, weddingId: string, input: BudgetItemInput): void {
	for (const amount of [input.plannedAmount, input.committedAmount]) {
		if (amount !== null && (!Number.isSafeInteger(amount) || amount < 0))
			throw new Error('INVALID_AMOUNT');
	}
	if (
		!db
			.select({ id: budgetCategories.id })
			.from(budgetCategories)
			.where(
				and(eq(budgetCategories.id, input.categoryId), eq(budgetCategories.weddingId, weddingId))
			)
			.get()
	)
		throw new Error('INVALID_CATEGORY');
	if (
		input.vendorId &&
		!db
			.select({ id: vendors.id })
			.from(vendors)
			.where(and(eq(vendors.id, input.vendorId), eq(vendors.weddingId, weddingId)))
			.get()
	)
		throw new Error('INVALID_VENDOR');
	if (
		input.ownershipType === 'individual' &&
		(!input.ownerUserId ||
			!db
				.select({ id: weddingMembers.id })
				.from(weddingMembers)
				.innerJoin(users, eq(users.id, weddingMembers.userId))
				.where(
					and(
						eq(weddingMembers.weddingId, weddingId),
						eq(weddingMembers.userId, input.ownerUserId),
						eq(weddingMembers.status, 'active'),
						eq(users.status, 'active')
					)
				)
				.get())
	)
		throw new Error('INVALID_OWNER');
}

export function createBudgetItem(
	db: Db,
	ctx: { weddingId: string; userId: string },
	input: BudgetItemInput
): string {
	const id = crypto.randomUUID();
	db.transaction((tx) => {
		validateBudgetItem(tx, ctx.weddingId, input);
		tx.insert(budgetItems)
			.values({
				id,
				weddingId: ctx.weddingId,
				categoryId: input.categoryId,
				title: input.title,
				description: input.description ?? null,
				ownershipType: input.ownershipType,
				ownerUserId: input.ownershipType === 'individual' ? input.ownerUserId : null,
				plannedAmount: input.plannedAmount,
				committedAmount: input.committedAmount,
				vendorId: input.vendorId,
				dueDate: input.dueDate,
				status: input.status,
				createdBy: ctx.userId,
				updatedBy: ctx.userId
			})
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'budget_item.created',
			entityType: 'budget_item',
			entityId: id,
			summary: `Menambahkan item anggaran "${input.title}".`
		});
	});
	return id;
}

export function updateBudgetItem(
	db: Db,
	ctx: { weddingId: string; userId: string },
	id: string,
	input: BudgetItemInput
): void {
	db.transaction((tx) => {
		validateBudgetItem(tx, ctx.weddingId, input);
		tx.update(budgetItems)
			.set({
				categoryId: input.categoryId,
				title: input.title,
				description: input.description ?? null,
				ownershipType: input.ownershipType,
				ownerUserId: input.ownershipType === 'individual' ? input.ownerUserId : null,
				plannedAmount: input.plannedAmount,
				committedAmount: input.committedAmount,
				vendorId: input.vendorId,
				dueDate: input.dueDate,
				status: input.status,
				updatedBy: ctx.userId,
				updatedAt: new Date()
			})
			.where(and(eq(budgetItems.weddingId, ctx.weddingId), eq(budgetItems.id, id)))
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'budget_item.updated',
			entityType: 'budget_item',
			entityId: id,
			summary: `Memperbarui item anggaran "${input.title}".`
		});
	});
}

/** Financial items are archived (cancelled), never hard-deleted: history stays intact. */
export function cancelBudgetItem(
	db: Db,
	ctx: { weddingId: string; userId: string },
	id: string
): void {
	db.transaction((tx) => {
		tx.update(budgetItems)
			.set({ status: 'cancelled', updatedBy: ctx.userId, updatedAt: new Date() })
			.where(and(eq(budgetItems.weddingId, ctx.weddingId), eq(budgetItems.id, id)))
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'budget_item.cancelled',
			entityType: 'budget_item',
			entityId: id,
			summary: 'Membatalkan (mengarsipkan) item anggaran.'
		});
	});
}

export interface BudgetSummary {
	plannedTotal: number;
	committedTotal: number;
	paidTotal: number;
}

export async function budgetSummary(db: Db, weddingId: string): Promise<BudgetSummary> {
	const rows = await db
		.select({
			planned: sql<number>`coalesce(sum(${budgetItems.plannedAmount}), 0)`,
			committed: sql<number>`coalesce(sum(coalesce(${budgetItems.committedAmount}, ${budgetItems.plannedAmount})), 0)`
		})
		.from(budgetItems)
		.where(and(eq(budgetItems.weddingId, weddingId), sql`${budgetItems.status} <> 'cancelled'`));

	const paid = await db
		.select({ value: sql<number>`coalesce(sum(${payments.amount}), 0)` })
		.from(payments)
		.where(eq(payments.weddingId, weddingId));

	return {
		plannedTotal: Number(rows[0]?.planned ?? 0),
		committedTotal: Number(rows[0]?.committed ?? 0),
		paidTotal: Number(paid[0]?.value ?? 0)
	};
}

export async function categoryBreakdown(db: Db, weddingId: string) {
	const paid = paidTotals(db, weddingId);
	return db
		.select({
			categoryId: budgetCategories.id,
			name: budgetCategories.name,
			planned: sql<number>`coalesce(sum(${budgetItems.plannedAmount}), 0)`,
			committed: sql<number>`coalesce(sum(coalesce(${budgetItems.committedAmount}, ${budgetItems.plannedAmount})), 0)`,
			paid: sql<number>`coalesce(sum(coalesce(${paid.paid}, 0)), 0)`
		})
		.from(budgetCategories)
		.leftJoin(
			budgetItems,
			and(
				eq(budgetItems.categoryId, budgetCategories.id),
				sql`${budgetItems.status} <> 'cancelled'`
			)
		)
		.leftJoin(paid, eq(paid.itemId, budgetItems.id))
		.where(eq(budgetCategories.weddingId, weddingId))
		.groupBy(budgetCategories.id, budgetCategories.name, budgetCategories.sortOrder)
		.orderBy(asc(budgetCategories.sortOrder));
}

export async function listFundingSources(db: Db, weddingId: string) {
	const rows = await db
		.select({
			id: fundingSources.id,
			name: fundingSources.name,
			ownershipType: fundingSources.ownershipType,
			ownerUserId: fundingSources.ownerUserId,
			openingBalanceAmount: fundingSources.openingBalanceAmount,
			notes: fundingSources.notes
		})
		.from(fundingSources)
		.where(and(eq(fundingSources.weddingId, weddingId), eq(fundingSources.isArchived, false)))
		.orderBy(asc(fundingSources.name));
	const paidRows = await db
		.select({
			fundingSourceId: payments.fundingSourceId,
			paid: sql<number>`coalesce(sum(${payments.amount}), 0)`
		})
		.from(payments)
		.where(and(eq(payments.weddingId, weddingId), isNotNull(payments.fundingSourceId)))
		.groupBy(payments.fundingSourceId);
	const paidBySource = new Map(paidRows.map((row) => [row.fundingSourceId, Number(row.paid)]));
	return rows.map((row) => {
		const paid = paidBySource.get(row.id) ?? 0;
		return { ...row, paidTotal: paid, balance: row.openingBalanceAmount - paid };
	});
}

/** Returns the funding source when it belongs to the wedding, otherwise null. */
export async function getFundingSource(db: Db, weddingId: string, id: string) {
	const rows = await db
		.select()
		.from(fundingSources)
		.where(and(eq(fundingSources.weddingId, weddingId), eq(fundingSources.id, id)))
		.limit(1);
	return rows[0] ?? null;
}

export interface FundingSourceInput {
	name: string;
	ownershipType: 'shared' | 'individual';
	ownerUserId?: string;
	openingBalanceAmount?: number;
	notes?: string;
}

function assertFundingBalance(input: FundingSourceInput): void {
	const amount = input.openingBalanceAmount ?? 0;
	if (!Number.isInteger(amount) || amount < 0 || amount > 1_000_000_000_000)
		throw new Error('INVALID_AMOUNT');
}

/** An individual funding source may only be owned by an active member of this wedding. */
function assertFundingOwner(db: Db, weddingId: string, input: FundingSourceInput): void {
	assertFundingBalance(input);
	if (input.ownershipType !== 'individual') return;
	if (
		!input.ownerUserId ||
		!db
			.select({ id: weddingMembers.id })
			.from(weddingMembers)
			.innerJoin(users, eq(users.id, weddingMembers.userId))
			.where(
				and(
					eq(weddingMembers.weddingId, weddingId),
					eq(weddingMembers.userId, input.ownerUserId),
					eq(weddingMembers.status, 'active'),
					eq(users.status, 'active')
				)
			)
			.get()
	) {
		throw new Error('INVALID_OWNER');
	}
}

export async function createFundingSource(
	db: Db,
	ctx: { weddingId: string; userId: string },
	input: FundingSourceInput
): Promise<string> {
	const id = crypto.randomUUID();
	db.transaction((tx) => {
		assertFundingOwner(tx, ctx.weddingId, input);
		tx.insert(fundingSources)
			.values({
				id,
				weddingId: ctx.weddingId,
				name: input.name,
				ownershipType: input.ownershipType,
				ownerUserId: input.ownershipType === 'individual' ? input.ownerUserId : null,
				openingBalanceAmount: input.openingBalanceAmount ?? 0,
				notes: input.notes ?? null
			})
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'funding_source.created',
			entityType: 'funding_source',
			entityId: id,
			summary: `Menambahkan sumber dana "${input.name}".`
		});
	});
	return id;
}

/** Full replacement of the editable fields. Archived sources are not edited. */
export function updateFundingSource(
	db: Db,
	ctx: { weddingId: string; userId: string },
	id: string,
	input: FundingSourceInput
): void {
	db.transaction((tx) => {
		const existing = tx
			.select({ id: fundingSources.id })
			.from(fundingSources)
			.where(and(eq(fundingSources.weddingId, ctx.weddingId), eq(fundingSources.id, id)))
			.get();
		if (!existing) throw new Error('NOT_FOUND');
		assertFundingOwner(tx, ctx.weddingId, input);
		tx.update(fundingSources)
			.set({
				name: input.name,
				ownershipType: input.ownershipType,
				ownerUserId: input.ownershipType === 'individual' ? input.ownerUserId : null,
				notes: input.notes ?? null,
				updatedAt: new Date()
			})
			.where(and(eq(fundingSources.weddingId, ctx.weddingId), eq(fundingSources.id, id)))
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'funding_source.updated',
			entityType: 'funding_source',
			entityId: id,
			summary: `Memperbarui sumber dana "${input.name}".`
		});
	});
}

export async function archiveFundingSource(
	db: Db,
	ctx: { weddingId: string; userId: string },
	id: string
): Promise<void> {
	db.transaction((tx) => {
		tx.update(fundingSources)
			.set({ isArchived: true, updatedAt: new Date() })
			.where(and(eq(fundingSources.weddingId, ctx.weddingId), eq(fundingSources.id, id)))
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'funding_source.archived',
			entityType: 'funding_source',
			entityId: id,
			summary: 'Mengarsipkan sumber dana.'
		});
	});
}
