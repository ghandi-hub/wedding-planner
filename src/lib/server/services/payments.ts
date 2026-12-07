import crypto from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '$lib/server/db/client';
import {
	budgetItems,
	fundingSources,
	payments,
	users,
	weddingMembers
} from '$lib/server/db/schema';
import { logActivity } from '$lib/server/services/activity';

export interface PaymentRow {
	id: string;
	budgetItemId: string;
	budgetItemTitle: string;
	amount: number;
	paidAt: Date;
	payerUserId: string | null;
	payerName: string | null;
	fundingSourceId: string | null;
	fundingSourceName: string | null;
	paymentMethod: string | null;
	referenceNumber: string | null;
	notes: string | null;
	createdBy: string | null;
	createdByName: string | null;
	createdAt: Date;
}

export async function listPayments(db: Db, weddingId: string, limit = 200): Promise<PaymentRow[]> {
	return db
		.select({
			id: payments.id,
			budgetItemId: payments.budgetItemId,
			budgetItemTitle: budgetItems.title,
			amount: payments.amount,
			paidAt: payments.paidAt,
			payerUserId: payments.payerUserId,
			payerName: users.displayName,
			fundingSourceId: payments.fundingSourceId,
			fundingSourceName: fundingSources.name,
			paymentMethod: payments.paymentMethod,
			referenceNumber: payments.referenceNumber,
			notes: payments.notes,
			createdBy: payments.createdBy,
			createdByName: sql<
				string | null
			>`(select display_name from users where users.id = ${payments.createdBy})`,
			createdAt: payments.createdAt
		})
		.from(payments)
		.innerJoin(budgetItems, eq(budgetItems.id, payments.budgetItemId))
		.leftJoin(users, eq(users.id, payments.payerUserId))
		.leftJoin(fundingSources, eq(fundingSources.id, payments.fundingSourceId))
		.where(eq(payments.weddingId, weddingId))
		.orderBy(desc(payments.paidAt))
		.limit(limit);
}

export async function paymentsForItem(
	db: Db,
	weddingId: string,
	budgetItemId: string
): Promise<PaymentRow[]> {
	return db
		.select({
			id: payments.id,
			budgetItemId: payments.budgetItemId,
			budgetItemTitle: budgetItems.title,
			amount: payments.amount,
			paidAt: payments.paidAt,
			payerUserId: payments.payerUserId,
			payerName: users.displayName,
			fundingSourceId: payments.fundingSourceId,
			fundingSourceName: fundingSources.name,
			paymentMethod: payments.paymentMethod,
			referenceNumber: payments.referenceNumber,
			notes: payments.notes,
			createdBy: payments.createdBy,
			createdByName: sql<
				string | null
			>`(select display_name from users where users.id = ${payments.createdBy})`,
			createdAt: payments.createdAt
		})
		.from(payments)
		.innerJoin(budgetItems, eq(budgetItems.id, payments.budgetItemId))
		.leftJoin(users, eq(users.id, payments.payerUserId))
		.leftJoin(fundingSources, eq(fundingSources.id, payments.fundingSourceId))
		.where(and(eq(payments.weddingId, weddingId), eq(payments.budgetItemId, budgetItemId)))
		.orderBy(desc(payments.paidAt));
}

/** Returns the payment when it belongs to the wedding, otherwise null. */
export async function getPayment(db: Db, weddingId: string, id: string) {
	const rows = await db
		.select()
		.from(payments)
		.where(and(eq(payments.weddingId, weddingId), eq(payments.id, id)))
		.limit(1);
	return rows[0] ?? null;
}

export interface PaymentInput {
	budgetItemId: string;
	amount: number;
	paidAt: Date | null;
	payerUserId: string | null;
	fundingSourceId: string | null;
	paymentMethod?: string;
	referenceNumber?: string;
	notes?: string;
}

function requirePaidAt(input: PaymentInput): Date {
	if (!input.paidAt) throw new Error('PAID_AT_REQUIRED');
	return input.paidAt;
}

function validatePayment(db: Db, weddingId: string, input: PaymentInput): void {
	if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error('INVALID_AMOUNT');
	if (!input.paidAt || !Number.isFinite(input.paidAt.getTime())) throw new Error('INVALID_DATE');
	if (
		!db
			.select({ id: budgetItems.id })
			.from(budgetItems)
			.where(and(eq(budgetItems.id, input.budgetItemId), eq(budgetItems.weddingId, weddingId)))
			.get()
	) {
		throw new Error('INVALID_BUDGET_ITEM');
	}
	if (
		input.fundingSourceId &&
		!db
			.select({ id: fundingSources.id })
			.from(fundingSources)
			.where(
				and(eq(fundingSources.id, input.fundingSourceId), eq(fundingSources.weddingId, weddingId))
			)
			.get()
	) {
		throw new Error('INVALID_FUNDING_SOURCE');
	}
	if (
		input.payerUserId &&
		!db
			.select({ id: weddingMembers.id })
			.from(weddingMembers)
			.innerJoin(users, eq(users.id, weddingMembers.userId))
			.where(
				and(
					eq(weddingMembers.weddingId, weddingId),
					eq(weddingMembers.userId, input.payerUserId),
					eq(weddingMembers.status, 'active'),
					eq(users.status, 'active')
				)
			)
			.get()
	) {
		throw new Error('INVALID_PAYER');
	}
}

export function createPayment(
	db: Db,
	ctx: { weddingId: string; userId: string },
	input: PaymentInput
): string {
	const id = crypto.randomUUID();
	const paidAt = requirePaidAt(input);
	db.transaction((tx) => {
		validatePayment(tx, ctx.weddingId, input);
		tx.insert(payments)
			.values({
				id,
				weddingId: ctx.weddingId,
				budgetItemId: input.budgetItemId,
				amount: input.amount,
				paidAt,
				payerUserId: input.payerUserId,
				fundingSourceId: input.fundingSourceId,
				paymentMethod: input.paymentMethod ?? null,
				referenceNumber: input.referenceNumber ?? null,
				notes: input.notes ?? null,
				createdBy: ctx.userId,
				updatedBy: ctx.userId
			})
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'payment.created',
			entityType: 'payment',
			entityId: id,
			summary: `Mencatat pembayaran Rp ${input.amount.toLocaleString('id-ID')}.`
		});
	});
	return id;
}

export function updatePayment(
	db: Db,
	ctx: { weddingId: string; userId: string },
	id: string,
	input: PaymentInput
): void {
	const paidAt = requirePaidAt(input);
	db.transaction((tx) => {
		validatePayment(tx, ctx.weddingId, input);
		tx.update(payments)
			.set({
				budgetItemId: input.budgetItemId,
				amount: input.amount,
				paidAt,
				payerUserId: input.payerUserId,
				fundingSourceId: input.fundingSourceId,
				paymentMethod: input.paymentMethod ?? null,
				referenceNumber: input.referenceNumber ?? null,
				notes: input.notes ?? null,
				updatedBy: ctx.userId,
				updatedAt: new Date()
			})
			.where(and(eq(payments.weddingId, ctx.weddingId), eq(payments.id, id)))
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'payment.updated',
			entityType: 'payment',
			entityId: id,
			summary: `Mengubah pembayaran menjadi Rp ${input.amount.toLocaleString('id-ID')}.`
		});
	});
}

/** Delete is the only way to correct a mistaken payment; the audit log keeps the trace. */
export function deletePayment(
	db: Db,
	ctx: { weddingId: string; userId: string },
	id: string
): void {
	db.transaction((tx) => {
		const existing = tx
			.select({ amount: payments.amount })
			.from(payments)
			.where(and(eq(payments.weddingId, ctx.weddingId), eq(payments.id, id)))
			.all()[0];
		tx.delete(payments)
			.where(and(eq(payments.weddingId, ctx.weddingId), eq(payments.id, id)))
			.run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'payment.deleted',
			entityType: 'payment',
			entityId: id,
			summary: `Menghapus pembayaran Rp ${(existing?.amount ?? 0).toLocaleString('id-ID')}.`
		});
	});
}
