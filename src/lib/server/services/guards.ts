import { error } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import type { Db } from '$lib/server/db/client';
import {
	budgetCategories,
	budgetItems,
	checklistCategories,
	checklistTasks,
	fundingSources,
	vendorQuotes,
	vendors
} from '$lib/server/db/schema';
import { isWeddingMember } from '$lib/server/authz';

/**
 * Ownership guards for client-supplied ids. A row that exists but belongs to another
 * wedding is treated exactly like a missing row, so ids cannot be probed.
 */
export async function assertCategory(db: Db, weddingId: string, id: string): Promise<void> {
	const rows = await db
		.select({ id: budgetCategories.id })
		.from(budgetCategories)
		.where(and(eq(budgetCategories.weddingId, weddingId), eq(budgetCategories.id, id)))
		.limit(1);
	if (!rows[0]) throw error(400, 'Kategori tidak ditemukan di workspace ini.');
}

export async function assertChecklistCategory(
	db: Db,
	weddingId: string,
	id: string
): Promise<void> {
	const rows = await db
		.select({ id: checklistCategories.id })
		.from(checklistCategories)
		.where(and(eq(checklistCategories.weddingId, weddingId), eq(checklistCategories.id, id)))
		.limit(1);
	if (!rows[0]) throw error(400, 'Kategori checklist tidak ditemukan di workspace ini.');
}

export async function assertVendor(db: Db, weddingId: string, id: string): Promise<void> {
	const rows = await db
		.select({ id: vendors.id })
		.from(vendors)
		.where(and(eq(vendors.weddingId, weddingId), eq(vendors.id, id)))
		.limit(1);
	if (!rows[0]) throw error(400, 'Vendor tidak ditemukan di workspace ini.');
}

export async function assertBudgetItem(db: Db, weddingId: string, id: string): Promise<void> {
	const rows = await db
		.select({ id: budgetItems.id })
		.from(budgetItems)
		.where(and(eq(budgetItems.weddingId, weddingId), eq(budgetItems.id, id)))
		.limit(1);
	if (!rows[0]) throw error(400, 'Item anggaran tidak ditemukan di workspace ini.');
}

export async function assertFundingSource(db: Db, weddingId: string, id: string): Promise<void> {
	const rows = await db
		.select({ id: fundingSources.id })
		.from(fundingSources)
		.where(and(eq(fundingSources.weddingId, weddingId), eq(fundingSources.id, id)))
		.limit(1);
	if (!rows[0]) throw error(400, 'Sumber dana tidak ditemukan di workspace ini.');
}

export async function assertQuote(db: Db, weddingId: string, id: string): Promise<void> {
	const rows = await db
		.select({ id: vendorQuotes.id })
		.from(vendorQuotes)
		.where(and(eq(vendorQuotes.weddingId, weddingId), eq(vendorQuotes.id, id)))
		.limit(1);
	if (!rows[0]) throw error(400, 'Penawaran tidak ditemukan di workspace ini.');
}

export async function assertTask(db: Db, weddingId: string, id: string): Promise<void> {
	const rows = await db
		.select({ id: checklistTasks.id })
		.from(checklistTasks)
		.where(and(eq(checklistTasks.weddingId, weddingId), eq(checklistTasks.id, id)))
		.limit(1);
	if (!rows[0]) throw error(400, 'Tugas tidak ditemukan di workspace ini.');
}

export async function assertMemberUser(db: Db, weddingId: string, userId: string): Promise<void> {
	if (!(await isWeddingMember(db, weddingId, userId))) {
		throw error(400, 'Pengguna bukan anggota workspace ini.');
	}
}
