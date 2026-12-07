import type { RequestEvent } from '@sveltejs/kit';
import type { Db } from '$lib/server/db/client';
import { firstError } from '$lib/server/validation/schemas';
import {
	budgetItemSchema,
	categorySchema,
	fundingSourceSchema,
	paymentSchema
} from '$lib/server/validation/schemas';
import {
	archiveCategory,
	archiveFundingSource,
	cancelBudgetItem,
	createBudgetItem,
	createCategory,
	createFundingSource,
	getBudgetItem,
	getCategory,
	getFundingSource,
	listBudgetItems,
	listCategories,
	listFundingSources,
	renameCategory,
	updateBudgetItem,
	updateFundingSource,
	type BudgetRow
} from '$lib/server/services/budgets';
import {
	createPayment,
	deletePayment,
	getPayment,
	listPayments,
	paymentsForItem,
	updatePayment,
	type PaymentRow
} from '$lib/server/services/payments';
import {
	fail,
	failFromService,
	json,
	readJsonObject,
	rejectUnlessJsonSameOrigin,
	resolveWorkspace,
	nullsToUndefined,
	type WorkspaceResult
} from '$lib/server/api/http';

export interface FinanceApiDeps {
	db: () => Db;
}

function categoryDto(row: { id: string; name: string; sortOrder: number }) {
	return { id: row.id, name: row.name, sortOrder: row.sortOrder };
}

function itemDto(row: BudgetRow) {
	return {
		id: row.id,
		title: row.title,
		description: row.description,
		categoryId: row.categoryId,
		categoryName: row.categoryName,
		ownershipType: row.ownershipType,
		ownerUserId: row.ownerUserId,
		plannedAmount: row.plannedAmount,
		committedAmount: row.committedAmount,
		paidAmount: row.paidAmount,
		vendorId: row.vendorId,
		vendorName: row.vendorName,
		dueDate: row.dueDate,
		status: row.status,
		paymentStatus: row.paymentStatus
	};
}

function paymentDto(row: PaymentRow) {
	return {
		id: row.id,
		budgetItemId: row.budgetItemId,
		budgetItemTitle: row.budgetItemTitle,
		amount: row.amount,
		paidAt: row.paidAt,
		payerUserId: row.payerUserId,
		payerName: row.payerName,
		fundingSourceId: row.fundingSourceId,
		fundingSourceName: row.fundingSourceName,
		paymentMethod: row.paymentMethod,
		referenceNumber: row.referenceNumber,
		notes: row.notes,
		createdBy: row.createdBy,
		createdByName: row.createdByName,
		createdAt: row.createdAt
	};
}

function fundingSourceDto(row: {
	id: string;
	name: string;
	ownershipType: 'shared' | 'individual';
	ownerUserId: string | null;
	notes: string | null;
}) {
	return {
		id: row.id,
		name: row.name,
		ownershipType: row.ownershipType,
		ownerUserId: row.ownerUserId,
		notes: row.notes
	};
}

export function createFinanceApi(deps: FinanceApiDeps) {
	const db = () => deps.db();

	/** Shared preamble for a mutation: JSON same-origin, active membership, JSON body. */
	async function mutate(event: RequestEvent): Promise<
		| {
				ok: true;
				workspace: Awaited<WorkspaceResult> & { ok: true };
				body: Record<string, unknown>;
		  }
		| { ok: false; response: Response }
	> {
		const blocked = rejectUnlessJsonSameOrigin(event);
		if (blocked) return { ok: false, response: blocked };
		const workspace = await resolveWorkspace(db(), event.locals);
		if (!workspace.ok) return { ok: false, response: workspace.response };
		const body = await readJsonObject(event);
		if (!body) return { ok: false, response: fail('Data tidak valid.', 400) };
		return { ok: true, workspace, body: nullsToUndefined(body) };
	}

	async function readContext(
		event: RequestEvent
	): Promise<
		| { ok: true; workspace: Extract<WorkspaceResult, { ok: true }> }
		| { ok: false; response: Response }
	> {
		const workspace = await resolveWorkspace(db(), event.locals);
		if (!workspace.ok) return { ok: false, response: workspace.response };
		return { ok: true, workspace };
	}

	function idOf(event: RequestEvent): string {
		return event.params.id ?? '';
	}

	return {
		/* ------------------------------ categories ------------------------------ */
		async listCategories(event: RequestEvent): Promise<Response> {
			const ctx = await readContext(event);
			if (!ctx.ok) return ctx.response;
			const rows = await listCategories(db(), ctx.workspace.workspace.weddingId);
			return json({ categories: rows.map(categoryDto) });
		},

		async createCategory(event: RequestEvent): Promise<Response> {
			const ctx = await mutate(event);
			if (!ctx.ok) return ctx.response;
			const parsed = categorySchema.safeParse(ctx.body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			try {
				const id = await createCategory(db(), ctx.workspace.workspace.weddingId, parsed.data.name);
				return json({ id, name: parsed.data.name }, 201);
			} catch (err) {
				return failFromService(err);
			}
		},

		async updateCategory(event: RequestEvent): Promise<Response> {
			const ctx = await mutate(event);
			if (!ctx.ok) return ctx.response;
			const parsed = categorySchema.safeParse(ctx.body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			const weddingId = ctx.workspace.workspace.weddingId;
			if (!(await getCategory(db(), weddingId, idOf(event)))) {
				return fail('Kategori tidak ditemukan di workspace ini.', 404);
			}
			try {
				await renameCategory(db(), weddingId, idOf(event), parsed.data.name);
				return json({ id: idOf(event), name: parsed.data.name });
			} catch (err) {
				return failFromService(err);
			}
		},

		async deleteCategory(event: RequestEvent): Promise<Response> {
			const ctx = await mutate(event);
			if (!ctx.ok) return ctx.response;
			const weddingId = ctx.workspace.workspace.weddingId;
			if (!(await getCategory(db(), weddingId, idOf(event)))) {
				return fail('Kategori tidak ditemukan di workspace ini.', 404);
			}
			try {
				await archiveCategory(db(), weddingId, idOf(event));
				return json({ ok: true });
			} catch (err) {
				return failFromService(err);
			}
		},

		/* ------------------------------ budget items ----------------------------- */
		async listItems(event: RequestEvent): Promise<Response> {
			const ctx = await readContext(event);
			if (!ctx.ok) return ctx.response;
			const rows = await listBudgetItems(db(), ctx.workspace.workspace.weddingId);
			return json({ items: rows.map(itemDto) });
		},

		async createItem(event: RequestEvent): Promise<Response> {
			const ctx = await mutate(event);
			if (!ctx.ok) return ctx.response;
			const parsed = budgetItemSchema.safeParse(ctx.body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			if (parsed.data.plannedAmount === null) return fail('Anggaran wajib diisi.', 400);
			const { weddingId, userId } = ctx.workspace.workspace;
			try {
				const id = createBudgetItem(
					db(),
					{ weddingId, userId },
					{
						title: parsed.data.title,
						categoryId: parsed.data.categoryId,
						description: parsed.data.description,
						ownershipType: parsed.data.ownershipType,
						ownerUserId: parsed.data.ownerUserId,
						plannedAmount: parsed.data.plannedAmount,
						committedAmount: parsed.data.committedAmount,
						vendorId: parsed.data.vendorId,
						dueDate: parsed.data.dueDate,
						status: parsed.data.status
					}
				);
				return json({ id }, 201);
			} catch (err) {
				return failFromService(err);
			}
		},

		async getItem(event: RequestEvent): Promise<Response> {
			const ctx = await readContext(event);
			if (!ctx.ok) return ctx.response;
			const rows = await listBudgetItems(db(), ctx.workspace.workspace.weddingId);
			const row = rows.find((candidate) => candidate.id === idOf(event));
			if (!row) return fail('Item anggaran tidak ditemukan di workspace ini.', 404);
			const payments = await paymentsForItem(db(), ctx.workspace.workspace.weddingId, row.id);
			return json({
				item: itemDto(row),
				payments: payments.map((payment) => ({
					id: payment.id,
					budgetItemId: payment.budgetItemId,
					amount: payment.amount,
					paidAt: payment.paidAt,
					payerUserId: payment.payerUserId,
					fundingSourceId: payment.fundingSourceId,
					paymentMethod: payment.paymentMethod,
					referenceNumber: payment.referenceNumber,
					notes: payment.notes
				}))
			});
		},

		async updateItem(event: RequestEvent): Promise<Response> {
			const ctx = await mutate(event);
			if (!ctx.ok) return ctx.response;
			const parsed = budgetItemSchema.safeParse(ctx.body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			if (parsed.data.plannedAmount === null) return fail('Anggaran wajib diisi.', 400);
			const { weddingId, userId } = ctx.workspace.workspace;
			if (!(await getBudgetItem(db(), weddingId, idOf(event)))) {
				return fail('Item anggaran tidak ditemukan di workspace ini.', 404);
			}
			try {
				updateBudgetItem(db(), { weddingId, userId }, idOf(event), {
					title: parsed.data.title,
					categoryId: parsed.data.categoryId,
					description: parsed.data.description,
					ownershipType: parsed.data.ownershipType,
					ownerUserId: parsed.data.ownerUserId,
					plannedAmount: parsed.data.plannedAmount,
					committedAmount: parsed.data.committedAmount,
					vendorId: parsed.data.vendorId,
					dueDate: parsed.data.dueDate,
					status: parsed.data.status
				});
				return json({ id: idOf(event) });
			} catch (err) {
				return failFromService(err);
			}
		},

		async cancelItem(event: RequestEvent): Promise<Response> {
			const ctx = await mutate(event);
			if (!ctx.ok) return ctx.response;
			const { weddingId, userId } = ctx.workspace.workspace;
			if (!(await getBudgetItem(db(), weddingId, idOf(event)))) {
				return fail('Item anggaran tidak ditemukan di workspace ini.', 404);
			}
			try {
				cancelBudgetItem(db(), { weddingId, userId }, idOf(event));
				return json({ ok: true });
			} catch (err) {
				return failFromService(err);
			}
		},

		/* -------------------------------- payments ------------------------------ */
		async listPayments(event: RequestEvent): Promise<Response> {
			const ctx = await readContext(event);
			if (!ctx.ok) return ctx.response;
			const weddingId = ctx.workspace.workspace.weddingId;
			const itemId = event.url.searchParams.get('budgetItemId');
			if (itemId) {
				if (!(await getBudgetItem(db(), weddingId, itemId))) {
					return fail('Item anggaran tidak ditemukan di workspace ini.', 404);
				}
				const rows = await paymentsForItem(db(), weddingId, itemId);
				return json({ payments: rows.map(paymentDto) });
			}
			const rows = await listPayments(db(), weddingId);
			return json({ payments: rows.map(paymentDto) });
		},

		async createPayment(event: RequestEvent): Promise<Response> {
			const ctx = await mutate(event);
			if (!ctx.ok) return ctx.response;
			const parsed = paymentSchema.safeParse(ctx.body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			if (parsed.data.amount === null) return fail('Nominal pembayaran wajib diisi.', 400);
			const { weddingId, userId } = ctx.workspace.workspace;
			try {
				const id = createPayment(
					db(),
					{ weddingId, userId },
					{
						budgetItemId: parsed.data.budgetItemId,
						amount: parsed.data.amount,
						paidAt: parsed.data.paidAt,
						payerUserId: parsed.data.payerUserId,
						fundingSourceId: parsed.data.fundingSourceId,
						paymentMethod: parsed.data.paymentMethod,
						referenceNumber: parsed.data.referenceNumber,
						notes: parsed.data.notes
					}
				);
				return json({ id }, 201);
			} catch (err) {
				return failFromService(err);
			}
		},

		async updatePayment(event: RequestEvent): Promise<Response> {
			const ctx = await mutate(event);
			if (!ctx.ok) return ctx.response;
			const parsed = paymentSchema.safeParse(ctx.body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			if (parsed.data.amount === null) return fail('Nominal pembayaran wajib diisi.', 400);
			const { weddingId, userId } = ctx.workspace.workspace;
			if (!(await getPayment(db(), weddingId, idOf(event)))) {
				return fail('Pembayaran tidak ditemukan di workspace ini.', 404);
			}
			try {
				updatePayment(db(), { weddingId, userId }, idOf(event), {
					budgetItemId: parsed.data.budgetItemId,
					amount: parsed.data.amount,
					paidAt: parsed.data.paidAt,
					payerUserId: parsed.data.payerUserId,
					fundingSourceId: parsed.data.fundingSourceId,
					paymentMethod: parsed.data.paymentMethod,
					referenceNumber: parsed.data.referenceNumber,
					notes: parsed.data.notes
				});
				return json({ id: idOf(event) });
			} catch (err) {
				return failFromService(err);
			}
		},

		async deletePayment(event: RequestEvent): Promise<Response> {
			const ctx = await mutate(event);
			if (!ctx.ok) return ctx.response;
			const { weddingId, userId } = ctx.workspace.workspace;
			if (!(await getPayment(db(), weddingId, idOf(event)))) {
				return fail('Pembayaran tidak ditemukan di workspace ini.', 404);
			}
			try {
				deletePayment(db(), { weddingId, userId }, idOf(event));
				return json({ ok: true });
			} catch (err) {
				return failFromService(err);
			}
		},

		/* ----------------------------- funding sources -------------------------- */
		async listFundingSources(event: RequestEvent): Promise<Response> {
			const ctx = await readContext(event);
			if (!ctx.ok) return ctx.response;
			const rows = await listFundingSources(db(), ctx.workspace.workspace.weddingId);
			return json({ fundingSources: rows.map(fundingSourceDto) });
		},

		async createFundingSource(event: RequestEvent): Promise<Response> {
			const ctx = await mutate(event);
			if (!ctx.ok) return ctx.response;
			const parsed = fundingSourceSchema.safeParse(ctx.body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			const { weddingId, userId } = ctx.workspace.workspace;
			try {
				const id = await createFundingSource(db(), { weddingId, userId }, parsed.data);
				return json({ id }, 201);
			} catch (err) {
				return failFromService(err);
			}
		},

		async updateFundingSource(event: RequestEvent): Promise<Response> {
			const ctx = await mutate(event);
			if (!ctx.ok) return ctx.response;
			const parsed = fundingSourceSchema.safeParse(ctx.body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			const { weddingId, userId } = ctx.workspace.workspace;
			if (!(await getFundingSource(db(), weddingId, idOf(event)))) {
				return fail('Sumber dana tidak ditemukan di workspace ini.', 404);
			}
			try {
				updateFundingSource(db(), { weddingId, userId }, idOf(event), parsed.data);
				return json({ id: idOf(event) });
			} catch (err) {
				return failFromService(err);
			}
		},

		async deleteFundingSource(event: RequestEvent): Promise<Response> {
			const ctx = await mutate(event);
			if (!ctx.ok) return ctx.response;
			const { weddingId, userId } = ctx.workspace.workspace;
			if (!(await getFundingSource(db(), weddingId, idOf(event)))) {
				return fail('Sumber dana tidak ditemukan di workspace ini.', 404);
			}
			try {
				await archiveFundingSource(db(), { weddingId, userId }, idOf(event));
				return json({ ok: true });
			} catch (err) {
				return failFromService(err);
			}
		}
	};
}
