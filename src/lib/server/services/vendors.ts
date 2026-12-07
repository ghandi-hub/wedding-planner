import crypto from 'node:crypto';
import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import type { Db } from '$lib/server/db/client';
import { vendorQuotes, vendors } from '$lib/server/db/schema';
import { logActivity } from '$lib/server/services/activity';

export const VENDOR_STATUS_LABEL: Record<string, string> = {
	considering: 'Diestimasi',
	contacted: 'Dihubungi',
	shortlisted: 'Kandidat',
	selected: 'Dipilih',
	rejected: 'Ditolak'
};

export const QUOTE_STATUS_LABEL: Record<string, string> = {
	draft: 'Draf',
	active: 'Aktif',
	selected: 'Dipilih',
	expired: 'Kedaluwarsa',
	rejected: 'Ditolak'
};

export async function listVendors(db: Db, weddingId: string) {
	return db
		.select({
			id: vendors.id,
			name: vendors.name,
			category: vendors.category,
			contactName: vendors.contactName,
			phone: vendors.phone,
			status: vendors.status,
			updatedAt: vendors.updatedAt,
			quoteCount: sql<number>`(select count(*) from vendor_quotes where vendor_quotes.vendor_id = ${vendors.id})`,
			bestQuote: sql<
				number | null
			>`(select min(quoted_amount) from vendor_quotes where vendor_quotes.vendor_id = ${vendors.id} and status <> 'rejected')`
		})
		.from(vendors)
		.where(eq(vendors.weddingId, weddingId))
		.orderBy(asc(vendors.name));
}

export async function getVendor(db: Db, weddingId: string, id: string) {
	const rows = await db
		.select()
		.from(vendors)
		.where(and(eq(vendors.weddingId, weddingId), eq(vendors.id, id)))
		.limit(1);
	return rows[0] ?? null;
}

export async function listQuotes(db: Db, weddingId: string, vendorId: string) {
	return db
		.select()
		.from(vendorQuotes)
		.where(and(eq(vendorQuotes.weddingId, weddingId), eq(vendorQuotes.vendorId, vendorId)))
		.orderBy(desc(vendorQuotes.quotedAmount));
}

export async function getQuote(db: Db, weddingId: string, id: string) {
	const rows = await db
		.select()
		.from(vendorQuotes)
		.where(and(eq(vendorQuotes.weddingId, weddingId), eq(vendorQuotes.id, id)))
		.limit(1);
	return rows[0] ?? null;
}

export interface VendorInput {
	name: string;
	category: string;
	contactName?: string;
	phone?: string;
	email?: string;
	url?: string;
	address?: string;
	notes?: string;
	status: 'considering' | 'contacted' | 'shortlisted' | 'selected' | 'rejected';
}

export function createVendor(
	db: Db,
	ctx: { weddingId: string; userId: string },
	input: VendorInput
): string {
	const id = crypto.randomUUID();
	db.transaction((tx) => {
		tx.insert(vendors)
			.values({
				id,
				weddingId: ctx.weddingId,
				name: input.name,
				category: input.category,
				contactName: input.contactName ?? null,
				phone: input.phone ?? null,
				email: input.email ?? null,
				url: input.url ?? null,
				address: input.address ?? null,
				notes: input.notes ?? null,
				status: input.status,
				createdBy: ctx.userId,
				updatedBy: ctx.userId
			})
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'vendor.created',
			entityType: 'vendor',
			entityId: id,
			summary: `Menambahkan vendor "${input.name}".`
		});
	});
	return id;
}

export function updateVendor(
	db: Db,
	ctx: { weddingId: string; userId: string },
	id: string,
	input: VendorInput
): boolean {
	let applied = false;
	db.transaction((tx) => {
		const result = tx
			.update(vendors)
			.set({
				name: input.name,
				category: input.category,
				contactName: input.contactName ?? null,
				phone: input.phone ?? null,
				email: input.email ?? null,
				url: input.url ?? null,
				address: input.address ?? null,
				notes: input.notes ?? null,
				status: input.status,
				updatedBy: ctx.userId,
				updatedAt: new Date()
			})
			.where(and(eq(vendors.weddingId, ctx.weddingId), eq(vendors.id, id)))
			.run();
		if (!result.changes) return;
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'vendor.updated',
			entityType: 'vendor',
			entityId: id,
			summary: `Memperbarui vendor "${input.name}".`
		});
		applied = true;
	});
	return applied;
}

/** Vendors are archived via status, keeping their quotes and payment references valid. */
export function archiveVendor(
	db: Db,
	ctx: { weddingId: string; userId: string },
	id: string
): boolean {
	let applied = false;
	db.transaction((tx) => {
		const result = tx
			.update(vendors)
			.set({ status: 'rejected', updatedBy: ctx.userId, updatedAt: new Date() })
			.where(and(eq(vendors.weddingId, ctx.weddingId), eq(vendors.id, id)))
			.run();
		if (!result.changes) return;
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'vendor.archived',
			entityType: 'vendor',
			entityId: id,
			summary: 'Mengarsipkan vendor.'
		});
		applied = true;
	});
	return applied;
}

export interface QuoteInput {
	vendorId: string;
	packageName: string;
	quotedAmount: number;
	quoteDate: Date | null;
	validUntil: Date | null;
	includedServices?: string;
	excludedServices?: string;
	additionalCosts: number | null;
	notes?: string;
	status: 'draft' | 'active' | 'selected' | 'expired' | 'rejected';
}

function requireVendor(db: Pick<Db, 'select'>, weddingId: string, vendorId: string): void {
	const vendor = db
		.select({ id: vendors.id })
		.from(vendors)
		.where(and(eq(vendors.weddingId, weddingId), eq(vendors.id, vendorId)))
		.get();
	if (!vendor) throw new Error('Vendor tidak ditemukan di workspace ini.');
}

function demoteOtherQuotes(
	db: Pick<Db, 'update'>,
	ctx: { weddingId: string; userId: string },
	vendorId: string,
	id: string
): void {
	db.update(vendorQuotes)
		.set({ status: 'active', updatedBy: ctx.userId, updatedAt: new Date() })
		.where(
			and(
				eq(vendorQuotes.weddingId, ctx.weddingId),
				eq(vendorQuotes.vendorId, vendorId),
				eq(vendorQuotes.status, 'selected'),
				ne(vendorQuotes.id, id)
			)
		)
		.run();
}

export function createQuote(
	db: Db,
	ctx: { weddingId: string; userId: string },
	input: QuoteInput
): string {
	const id = crypto.randomUUID();
	db.transaction((tx) => {
		requireVendor(tx, ctx.weddingId, input.vendorId);
		tx.insert(vendorQuotes)
			.values({
				id,
				weddingId: ctx.weddingId,
				vendorId: input.vendorId,
				packageName: input.packageName,
				quotedAmount: input.quotedAmount,
				quoteDate: input.quoteDate,
				validUntil: input.validUntil,
				includedServices: input.includedServices ?? null,
				excludedServices: input.excludedServices ?? null,
				additionalCosts: input.additionalCosts,
				notes: input.notes ?? null,
				status: input.status,
				createdBy: ctx.userId,
				updatedBy: ctx.userId
			})
			.run();
		if (input.status === 'selected') demoteOtherQuotes(tx, ctx, input.vendorId, id);
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'vendor_quote.created',
			entityType: 'vendor_quote',
			entityId: id,
			summary: `Menambahkan penawaran "${input.packageName}".`
		});
	});
	return id;
}

export function updateQuote(
	db: Db,
	ctx: { weddingId: string; userId: string },
	id: string,
	input: QuoteInput
): boolean {
	let applied = false;
	db.transaction((tx) => {
		requireVendor(tx, ctx.weddingId, input.vendorId);
		const result = tx
			.update(vendorQuotes)
			.set({
				vendorId: input.vendorId,
				packageName: input.packageName,
				quotedAmount: input.quotedAmount,
				quoteDate: input.quoteDate,
				validUntil: input.validUntil,
				includedServices: input.includedServices ?? null,
				excludedServices: input.excludedServices ?? null,
				additionalCosts: input.additionalCosts,
				notes: input.notes ?? null,
				status: input.status,
				updatedBy: ctx.userId,
				updatedAt: new Date()
			})
			.where(and(eq(vendorQuotes.weddingId, ctx.weddingId), eq(vendorQuotes.id, id)))
			.run();
		if (!result.changes) return;
		if (input.status === 'selected') demoteOtherQuotes(tx, ctx, input.vendorId, id);
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'vendor_quote.updated',
			entityType: 'vendor_quote',
			entityId: id,
			summary: `Memperbarui penawaran "${input.packageName}".`
		});
		applied = true;
	});
	return applied;
}

export function deleteQuote(
	db: Db,
	ctx: { weddingId: string; userId: string },
	id: string
): boolean {
	let applied = false;
	db.transaction((tx) => {
		const result = tx
			.delete(vendorQuotes)
			.where(and(eq(vendorQuotes.weddingId, ctx.weddingId), eq(vendorQuotes.id, id)))
			.run();
		if (!result.changes) return;
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'vendor_quote.deleted',
			entityType: 'vendor_quote',
			entityId: id,
			summary: 'Menghapus penawaran vendor.'
		});
		applied = true;
	});
	return applied;
}

/** Mark one quote as selected and demote other selected quotes of the same vendor. */
export function selectQuote(
	db: Db,
	ctx: { weddingId: string; userId: string },
	id: string
): boolean {
	let applied = false;
	db.transaction((tx) => {
		const quote = tx
			.select({ vendorId: vendorQuotes.vendorId, packageName: vendorQuotes.packageName })
			.from(vendorQuotes)
			.where(and(eq(vendorQuotes.weddingId, ctx.weddingId), eq(vendorQuotes.id, id)))
			.all()[0];
		if (!quote) return;
		tx.update(vendorQuotes)
			.set({ status: 'active', updatedBy: ctx.userId, updatedAt: new Date() })
			.where(
				and(
					eq(vendorQuotes.weddingId, ctx.weddingId),
					eq(vendorQuotes.vendorId, quote.vendorId),
					eq(vendorQuotes.status, 'selected')
				)
			)
			.run();
		tx.update(vendorQuotes)
			.set({ status: 'selected', updatedBy: ctx.userId, updatedAt: new Date() })
			.where(and(eq(vendorQuotes.weddingId, ctx.weddingId), eq(vendorQuotes.id, id)))
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'vendor_quote.selected',
			entityType: 'vendor_quote',
			entityId: id,
			summary: `Memilih penawaran "${quote.packageName}".`
		});
		applied = true;
	});
	return applied;
}
