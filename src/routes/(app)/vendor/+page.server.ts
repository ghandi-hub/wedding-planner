import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db/client';
import {
	createQuote,
	createVendor,
	listQuotes,
	listVendors,
	selectQuote
} from '$lib/server/services/vendors';
import { listCategories } from '$lib/server/services/budgets';
import { parseDateInput, parseIdr } from '$lib/format';

const messageFor = (error: unknown) =>
	error instanceof Error && error.message.includes('tidak ditemukan')
		? error.message
		: 'Data vendor tidak valid.';

export const load: PageServerLoad = async ({ parent }) => {
	const { wedding } = await parent();
	if (!wedding) return { vendors: [], quotesByVendor: {}, categories: [] };
	const db = getDb();
	const [vendors, categories] = await Promise.all([
		listVendors(db, wedding.id),
		listCategories(db, wedding.id)
	]);
	const quotesByVendor: Record<string, Awaited<ReturnType<typeof listQuotes>>> = {};
	for (const vendor of vendors) {
		quotesByVendor[vendor.id] = await listQuotes(db, wedding.id, vendor.id);
	}
	return { vendors, quotesByVendor, categories };
};

export const actions: Actions = {
	addVendor: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const name = String(form.get('name') ?? '').trim();
		if (!name) return fail(400, { error: 'Nama vendor wajib diisi.' });
		try {
			createVendor(
				getDb(),
				{ weddingId: locals.wedding.id, userId: locals.user.id },
				{
					name,
					category: String(form.get('category') ?? 'Lainnya').trim() || 'Lainnya',
					contactName: String(form.get('contactName') ?? '').trim() || undefined,
					phone: String(form.get('phone') ?? '').trim() || undefined,
					email: String(form.get('email') ?? '').trim() || undefined,
					url: String(form.get('url') ?? '').trim() || undefined,
					status: ['considering', 'contacted', 'shortlisted', 'selected'].includes(
						String(form.get('status'))
					)
						? (String(form.get('status')) as
								'considering' | 'contacted' | 'shortlisted' | 'selected')
						: 'considering'
				}
			);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	},

	addQuote: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const amount = parseIdr(String(form.get('quotedAmount') ?? ''));
		if (amount === null) return fail(400, { error: 'Nominal penawaran tidak valid.' });
		const extraRaw = String(form.get('additionalCosts') ?? '').trim();
		try {
			createQuote(
				getDb(),
				{ weddingId: locals.wedding.id, userId: locals.user.id },
				{
					vendorId: String(form.get('vendorId') ?? ''),
					packageName: String(form.get('packageName') ?? 'Paket').trim() || 'Paket',
					quotedAmount: amount,
					quoteDate: parseDateInput(String(form.get('quoteDate') ?? '')),
					validUntil: parseDateInput(String(form.get('validUntil') ?? '')),
					includedServices: String(form.get('includedServices') ?? '').trim() || undefined,
					excludedServices: String(form.get('excludedServices') ?? '').trim() || undefined,
					additionalCosts: extraRaw ? parseIdr(extraRaw) : null,
					status: 'active'
				}
			);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	},

	selectQuote: async ({ request, locals }) => {
		if (!locals.wedding || !locals.user) return fail(401, { error: 'Sesi tidak valid.' });
		const form = await request.formData();
		const vendorId = String(form.get('vendorId') ?? '');
		const id = String(form.get('id') ?? '');
		if (!vendorId || !id) return fail(400, { error: 'Penawaran tidak ditemukan.' });
		try {
			selectQuote(getDb(), { weddingId: locals.wedding.id, userId: locals.user.id }, id);
		} catch (error) {
			return fail(400, { error: messageFor(error) });
		}
		return { ok: true };
	}
};
