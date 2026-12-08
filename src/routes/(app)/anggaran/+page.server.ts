import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db/client';
import {
	budgetSummary,
	cancelBudgetItem,
	categoryBreakdown,
	createBudgetItem,
	createCategory,
	listBudgetItems,
	listCategories,
	listFundingSources,
	updateBudgetItem
} from '$lib/server/services/budgets';
import { listPayments } from '$lib/server/services/payments';
import { listVendors } from '$lib/server/services/vendors';
import { parseIdr, parseDateInput } from '$lib/format';

const MESSAGES: Record<string, string> = {
	INVALID_AMOUNT: 'Nominal tidak valid.',
	INVALID_CATEGORY: 'Kategori tidak ditemukan.',
	INVALID_VENDOR: 'Vendor tidak ditemukan.',
	INVALID_OWNER: 'Pemilik item tidak valid.',
	INVALID_SOURCE: 'Sumber dana tidak ditemukan.'
};

function messageFor(error: unknown) {
	const code = error instanceof Error ? error.message : '';
	return MESSAGES[code] ?? 'Perubahan gagal disimpan.';
}

export const load: PageServerLoad = async ({ parent, url }) => {
	const { wedding } = await parent();
	if (!wedding)
		return {
			summary: null,
			categories: [],
			items: [],
			sources: [],
			vendors: [],
			payments: [],
			categoryFilter: null
		};
	const db = getDb();
	const [summary, categories, items, sources, vendors, payments] = await Promise.all([
		budgetSummary(db, wedding.id),
		categoryBreakdown(db, wedding.id),
		listBudgetItems(db, wedding.id),
		listFundingSources(db, wedding.id),
		listVendors(db, wedding.id),
		listPayments(db, wedding.id)
	]);
	return {
		summary,
		categories,
		items,
		sources,
		vendors,
		payments,
		categoryFilter: url.searchParams.get('kategori')
	};
};

export const actions: Actions = {
	addCategory: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const name = String(form.get('name') ?? '').trim();
		if (!name) return fail(400, { error: 'Nama kategori wajib diisi.' });
		try {
			createCategory(getDb(), locals.wedding.id, name);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	},

	addItem: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const planned = parseIdr(String(form.get('plannedAmount') ?? ''));
		const committedRaw = String(form.get('committedAmount') ?? '').trim();
		const committed = committedRaw ? parseIdr(committedRaw) : null;
		if (planned === null) return fail(400, { error: 'Rencana biaya tidak valid.' });
		if (committedRaw && committed === null)
			return fail(400, { error: 'Komitmen biaya tidak valid.' });
		const dueRaw = String(form.get('dueDate') ?? '').trim();
		try {
			createBudgetItem(
				getDb(),
				{ weddingId: locals.wedding.id, userId: locals.user.id },
				{
					title: String(form.get('title') ?? '').trim(),
					categoryId: String(form.get('categoryId') ?? ''),
					description: String(form.get('description') ?? '').trim() || undefined,
					ownershipType: form.get('ownershipType') === 'individual' ? 'individual' : 'shared',
					ownerUserId: form.get('ownerUserId') ? String(form.get('ownerUserId')) : undefined,
					plannedAmount: planned,
					committedAmount: committed,
					vendorId: form.get('vendorId') ? String(form.get('vendorId')) : null,
					dueDate: dueRaw ? parseDateInput(dueRaw) : null,
					status: form.get('status') === 'confirmed' ? 'confirmed' : 'planned'
				}
			);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	},

	updateItem: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const id = String(form.get('id') ?? '');
		const planned = parseIdr(String(form.get('plannedAmount') ?? ''));
		if (!id || planned === null) return fail(400, { error: 'Data item tidak valid.' });
		const committedRaw = String(form.get('committedAmount') ?? '').trim();
		const committed = committedRaw ? parseIdr(committedRaw) : null;
		try {
			updateBudgetItem(getDb(), { weddingId: locals.wedding.id, userId: locals.user.id }, id, {
				title: String(form.get('title') ?? '').trim(),
				categoryId: String(form.get('categoryId') ?? ''),
				description: String(form.get('description') ?? '').trim() || undefined,
				ownershipType: form.get('ownershipType') === 'individual' ? 'individual' : 'shared',
				ownerUserId: form.get('ownerUserId') ? String(form.get('ownerUserId')) : undefined,
				plannedAmount: planned,
				committedAmount: committed,
				vendorId: form.get('vendorId') ? String(form.get('vendorId')) : null,
				dueDate: String(form.get('dueDate') ?? '').trim()
					? parseDateInput(String(form.get('dueDate')))
					: null,
				status:
					form.get('status') === 'confirmed'
						? 'confirmed'
						: form.get('status') === 'cancelled'
							? 'cancelled'
							: 'planned'
			});
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	},

	cancelItem: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const id = String(form.get('id') ?? '');
		if (!id) return fail(400, { error: 'Item tidak ditemukan.' });
		try {
			cancelBudgetItem(getDb(), { weddingId: locals.wedding.id, userId: locals.user.id }, id);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	}
};
