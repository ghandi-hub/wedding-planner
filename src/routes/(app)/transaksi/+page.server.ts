import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db/client';
import { createPayment, deletePayment, listPayments } from '$lib/server/services/payments';
import {
	budgetSummary,
	archiveFundingSource,
	createFundingSource,
	listBudgetItems,
	listFundingSources,
	updateFundingSource
} from '$lib/server/services/budgets';
import { parseDateInput, parseIdr } from '$lib/format';

const MESSAGES: Record<string, string> = {
	INVALID_AMOUNT: 'Nominal pembayaran harus lebih besar dari nol.',
	INVALID_DATE: 'Tanggal pembayaran tidak valid.',
	INVALID_BUDGET_ITEM: 'Item anggaran tidak ditemukan.',
	INVALID_FUNDING_SOURCE: 'Sumber dana tidak ditemukan.',
	INVALID_PAYER: 'Pembayar tidak valid.',
	PAID_AT_REQUIRED: 'Tanggal pembayaran wajib diisi.',
	INVALID_PAYMENT: 'Pembayaran tidak ditemukan.',
	INVALID_NAME: 'Nama sumber dana wajib diisi, maksimal 80 karakter.',
	INVALID_OWNER: 'Pemilik sumber dana pribadi harus anggota aktif ruang kerja ini.',
	NOT_FOUND: 'Sumber dana tidak ditemukan.',
	SOURCE_CONFLICT: 'Sumber dana masih dipakai pembayaran dan tidak bisa diarsipkan.'
};

const messageFor = (error: unknown) => {
	const code = error instanceof Error ? error.message : '';
	return MESSAGES[code] ?? 'Pembayaran gagal disimpan.';
};

export const load: PageServerLoad = async ({ parent }) => {
	const { wedding } = await parent();
	if (!wedding) return { payments: [], items: [], sources: [], summary: null };
	const db = getDb();
	const [payments, items, sources, summary] = await Promise.all([
		listPayments(db, wedding.id),
		listBudgetItems(db, wedding.id),
		listFundingSources(db, wedding.id),
		budgetSummary(db, wedding.id)
	]);
	return { payments, items: items.filter((item) => item.status !== 'cancelled'), sources, summary };
};

export const actions: Actions = {
	addPayment: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const amount = parseIdr(String(form.get('amount') ?? ''));
		if (amount === null) return fail(400, { error: 'Nominal pembayaran tidak valid.' });
		try {
			createPayment(
				getDb(),
				{ weddingId: locals.wedding.id, userId: locals.user.id },
				{
					budgetItemId: String(form.get('budgetItemId') ?? ''),
					amount,
					paidAt: parseDateInput(String(form.get('paidAt') ?? '')),
					payerUserId: form.get('payerUserId') ? String(form.get('payerUserId')) : null,
					fundingSourceId: form.get('fundingSourceId') ? String(form.get('fundingSourceId')) : null,
					paymentMethod: String(form.get('paymentMethod') ?? '').trim() || undefined,
					referenceNumber: String(form.get('referenceNumber') ?? '').trim() || undefined,
					notes: String(form.get('notes') ?? '').trim() || undefined
				}
			);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	},

	deletePayment: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const id = String(form.get('id') ?? '');
		if (!id) return fail(400, { error: 'Pembayaran tidak ditemukan.' });
		try {
			deletePayment(getDb(), { weddingId: locals.wedding.id, userId: locals.user.id }, id);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	},

	addSource: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const name = String(form.get('name') ?? '').trim();
		if (!name || name.length > 80) return fail(400, { error: MESSAGES.INVALID_NAME });
		const ownership = String(form.get('ownershipType') ?? 'shared');
		const ownershipType = ownership === 'individual' ? 'individual' : ('shared' as const);
		const ownerUserId = String(form.get('ownerUserId') ?? '').trim() || undefined;
		const notes = String(form.get('notes') ?? '').trim() || undefined;
		const openingRaw = String(form.get('openingBalanceAmount') ?? '').trim();
		const openingBalanceAmount = openingRaw ? parseIdr(openingRaw) : 0;
		if (openingBalanceAmount === null) return fail(400, { error: 'Saldo awal tidak valid.' });
		try {
			createFundingSource(
				getDb(),
				{ weddingId: locals.wedding.id, userId: locals.user.id },
				{ name, ownershipType, ownerUserId, openingBalanceAmount, notes }
			);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true, source: true };
	},

	updateSource: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const id = String(form.get('id') ?? '');
		if (!id) return fail(400, { error: 'Sumber dana tidak ditemukan.' });
		const name = String(form.get('name') ?? '').trim();
		if (!name || name.length > 80) return fail(400, { error: MESSAGES.INVALID_NAME });
		const ownership = String(form.get('ownershipType') ?? 'shared');
		const ownershipType =
			ownership === 'individual' ? ('individual' as const) : ('shared' as const);
		const ownerUserId = String(form.get('ownerUserId') ?? '').trim() || undefined;
		const notes = String(form.get('notes') ?? '').trim() || undefined;
		const openingRaw = String(form.get('openingBalanceAmount') ?? '').trim();
		const openingBalanceAmount = openingRaw ? parseIdr(openingRaw) : 0;
		if (openingBalanceAmount === null) return fail(400, { error: 'Saldo awal tidak valid.' });
		try {
			updateFundingSource(getDb(), { weddingId: locals.wedding.id, userId: locals.user.id }, id, {
				name,
				ownershipType,
				ownerUserId,
				openingBalanceAmount,
				notes
			});
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true, source: true };
	},

	archiveSource: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const id = String(form.get('id') ?? '');
		if (!id) return fail(400, { error: 'Sumber dana tidak ditemukan.' });
		try {
			archiveFundingSource(getDb(), { weddingId: locals.wedding.id, userId: locals.user.id }, id);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true, source: true };
	}
};
