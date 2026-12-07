import { z } from 'zod';
import { isHttpError, isRedirect, type RequestEvent } from '@sveltejs/kit';
import type { Db } from '$lib/server/db/client';
import { requireWorkspace, type Workspace } from '$lib/server/authz';
import { appOrigin } from '$lib/server/env';
import {
	listVendors,
	getVendor,
	listQuotes,
	getQuote,
	createVendor,
	updateVendor,
	archiveVendor,
	createQuote,
	updateQuote,
	deleteQuote,
	selectQuote
} from '$lib/server/services/vendors';
import {
	listChecklist,
	listCategories,
	getTask,
	createChecklistCategory,
	createTask,
	updateTask,
	deleteTask,
	toggleTask,
	transitionTask,
	InvalidTaskTransitionError,
	type TaskStatus
} from '$lib/server/services/checklists';
import {
	checklistCategorySchema,
	checklistTaskSchema,
	firstError,
	quoteSchema,
	vendorSchema
} from '$lib/server/validation/schemas';

export interface ResourceApiDeps {
	db: (event: RequestEvent) => Db;
}

const statusSchema = z.object({
	status: z.enum(['todo', 'in_progress', 'done', 'cancelled'])
});

function json(body: unknown, status = 200): Response {
	return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

function fail(message: string, status: number): Response {
	return json({ error: message }, status);
}

/** Mutations accept JSON from this origin only, mirroring the auth endpoints. */
function guardMutation(event: RequestEvent): Response | null {
	const type = event.request.headers.get('content-type') ?? '';
	if (!type.toLowerCase().startsWith('application/json')) {
		return fail('Permintaan harus berformat JSON.', 415);
	}
	const origin = event.request.headers.get('origin');
	const allowed = new Set([event.url.origin]);
	const configured = appOrigin();
	if (configured) allowed.add(configured.replace(/\/$/, ''));
	if (!origin || !allowed.has(origin.replace(/\/$/, ''))) {
		return fail('Permintaan lintas situs ditolak.', 403);
	}
	return null;
}

async function readJson(event: RequestEvent): Promise<Record<string, unknown> | null> {
	try {
		const body = await event.request.json();
		return body && typeof body === 'object' && !Array.isArray(body)
			? (body as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
}

/**
 * Resolve the active workspace for an API call. Unlike page routes this never
 * redirects: a missing session is 401, a missing or inactive membership is 403.
 */
async function resolveGame(
	db: Db,
	event: RequestEvent
): Promise<{ workspace: Workspace } | { response: Response }> {
	try {
		const workspace = await requireWorkspace(db, event.locals);
		return { workspace };
	} catch (error) {
		if (isRedirect(error)) return { response: fail('Belum masuk.', 401) };
		if (isHttpError(error)) return { response: fail(error.body.message, error.status) };
		throw error;
	}
}

function serviceFailure(error: unknown): Response {
	if (error instanceof InvalidTaskTransitionError) return fail(error.message, 409);
	if (error instanceof Error) return fail(error.message, 400);
	throw error;
}

/** Quote money fields arrive as form strings, or as JSON numbers. Accept both. */
function normalizeQuoteBody(body: Record<string, unknown>): Record<string, unknown> {
	const out: Record<string, unknown> = { additionalCosts: '', ...body };
	for (const key of ['quotedAmount', 'additionalCosts']) {
		if (typeof out[key] === 'number') out[key] = String(out[key]);
	}
	return out;
}

function param(event: RequestEvent, name: string): string {
	return (event.params as Record<string, string | undefined>)[name] ?? '';
}

export function createResourceApi(deps: ResourceApiDeps) {
	const db = deps.db;

	const vendorsApi = {
		async list(event: RequestEvent): Promise<Response> {
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			return json({ vendors: await listVendors(db(event), gate.workspace.weddingId) });
		},

		async create(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const body = await readJson(event);
			if (!body) return fail('Data tidak valid.', 400);
			const parsed = vendorSchema.safeParse(body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			try {
				const id = createVendor(db(event), gate.workspace, parsed.data);
				return json({ id }, 201);
			} catch (error) {
				return serviceFailure(error);
			}
		},

		async get(event: RequestEvent): Promise<Response> {
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const id = param(event, 'id');
			const vendor = await getVendor(db(event), gate.workspace.weddingId, id);
			if (!vendor) return fail('Vendor tidak ditemukan di workspace ini.', 404);
			const quotes = await listQuotes(db(event), gate.workspace.weddingId, id);
			return json({ vendor, quotes });
		},

		async update(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const id = param(event, 'id');
			const body = await readJson(event);
			if (!body) return fail('Data tidak valid.', 400);
			const parsed = vendorSchema.safeParse(body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			const existing = await getVendor(db(event), gate.workspace.weddingId, id);
			if (!existing) return fail('Vendor tidak ditemukan di workspace ini.', 404);
			try {
				updateVendor(db(event), gate.workspace, id, parsed.data);
				return json({ ok: true, id });
			} catch (error) {
				return serviceFailure(error);
			}
		},

		async archive(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const id = param(event, 'id');
			const existing = await getVendor(db(event), gate.workspace.weddingId, id);
			if (!existing) return fail('Vendor tidak ditemukan di workspace ini.', 404);
			try {
				archiveVendor(db(event), gate.workspace, id);
				return json({ ok: true, id });
			} catch (error) {
				return serviceFailure(error);
			}
		}
	};

	const quotesApi = {
		async list(event: RequestEvent): Promise<Response> {
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const vendorId = param(event, 'id');
			const vendor = await getVendor(db(event), gate.workspace.weddingId, vendorId);
			if (!vendor) return fail('Vendor tidak ditemukan di workspace ini.', 404);
			return json({
				quotes: await listQuotes(db(event), gate.workspace.weddingId, vendorId)
			});
		},

		async create(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const vendorId = param(event, 'id');
			const vendor = await getVendor(db(event), gate.workspace.weddingId, vendorId);
			if (!vendor) return fail('Vendor tidak ditemukan di workspace ini.', 404);
			const body = await readJson(event);
			if (!body) return fail('Data tidak valid.', 400);
			// The path owns the vendor: a body vendorId can never retarget the quote.
			// additionalCosts is optional from the client, so default it to an empty amount.
			const parsed = quoteSchema.omit({ vendorId: true }).safeParse(normalizeQuoteBody(body));
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			try {
				const id = createQuote(db(event), gate.workspace, {
					...parsed.data,
					quotedAmount: parsed.data.quotedAmount ?? 0,
					vendorId
				});
				return json({ id }, 201);
			} catch (error) {
				return serviceFailure(error);
			}
		},

		async update(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const id = param(event, 'id');
			const body = await readJson(event);
			if (!body) return fail('Data tidak valid.', 400);
			const parsed = quoteSchema.safeParse(normalizeQuoteBody(body));
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			const existing = await getQuote(db(event), gate.workspace.weddingId, id);
			if (!existing) return fail('Penawaran tidak ditemukan di workspace ini.', 404);
			try {
				updateQuote(db(event), gate.workspace, id, {
					...parsed.data,
					quotedAmount: parsed.data.quotedAmount ?? 0
				});
				return json({ ok: true, id });
			} catch (error) {
				return serviceFailure(error);
			}
		},

		async remove(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const id = param(event, 'id');
			const existing = await getQuote(db(event), gate.workspace.weddingId, id);
			if (!existing) return fail('Penawaran tidak ditemukan di workspace ini.', 404);
			try {
				deleteQuote(db(event), gate.workspace, id);
				return json({ ok: true, id });
			} catch (error) {
				return serviceFailure(error);
			}
		},

		async select(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const id = param(event, 'id');
			const existing = await getQuote(db(event), gate.workspace.weddingId, id);
			if (!existing) return fail('Penawaran tidak ditemukan di workspace ini.', 404);
			try {
				selectQuote(db(event), gate.workspace, id);
				return json({ ok: true, id, status: 'selected' });
			} catch (error) {
				return serviceFailure(error);
			}
		},

		async compare(event: RequestEvent): Promise<Response> {
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const vendorId = param(event, 'id');
			const vendor = await getVendor(db(event), gate.workspace.weddingId, vendorId);
			if (!vendor) return fail('Vendor tidak ditemukan di workspace ini.', 404);
			const quotes = await listQuotes(db(event), gate.workspace.weddingId, vendorId);
			const now = Date.now();
			const rows = quotes
				.filter((quote) => quote.status !== 'rejected')
				.map((quote) => ({
					id: quote.id,
					packageName: quote.packageName,
					quotedAmount: quote.quotedAmount,
					additionalCosts: quote.additionalCosts ?? 0,
					total: quote.quotedAmount + (quote.additionalCosts ?? 0),
					status: quote.status,
					validUntil: quote.validUntil,
					expired: quote.validUntil ? quote.validUntil.getTime() < now : false,
					selected: quote.status === 'selected',
					cheapest: false
				}))
				.sort((a, b) => a.total - b.total || a.packageName.localeCompare(b.packageName));
			if (rows[0]) rows[0].cheapest = true;
			return json({
				vendorId,
				quotes: rows,
				cheapestQuoteId: rows[0]?.id ?? null,
				selectedQuoteId: rows.find((row) => row.selected)?.id ?? null
			});
		}
	};

	const checklistApi = {
		async overview(event: RequestEvent): Promise<Response> {
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			return json({ categories: await listChecklist(db(event), gate.workspace.weddingId) });
		},

		async listCategories(event: RequestEvent): Promise<Response> {
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			return json({ categories: await listCategories(db(event), gate.workspace.weddingId) });
		},

		async createCategory(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const body = await readJson(event);
			if (!body) return fail('Data tidak valid.', 400);
			const parsed = checklistCategorySchema.safeParse(body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			try {
				const id = await createChecklistCategory(db(event), gate.workspace, parsed.data.name);
				return json({ id }, 201);
			} catch (error) {
				return serviceFailure(error);
			}
		},

		async createTask(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const body = await readJson(event);
			if (!body) return fail('Data tidak valid.', 400);
			const parsed = checklistTaskSchema.safeParse(body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			try {
				const id = createTask(db(event), gate.workspace, parsed.data);
				return json({ id }, 201);
			} catch (error) {
				return serviceFailure(error);
			}
		},

		async updateTask(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const id = param(event, 'id');
			const body = await readJson(event);
			if (!body) return fail('Data tidak valid.', 400);
			const parsed = checklistTaskSchema.safeParse(body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			const existing = await getTask(db(event), gate.workspace.weddingId, id);
			if (!existing) return fail('Tugas tidak ditemukan di workspace ini.', 404);
			try {
				updateTask(db(event), gate.workspace, id, parsed.data);
				return json({ ok: true, id });
			} catch (error) {
				return serviceFailure(error);
			}
		},

		async removeTask(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const id = param(event, 'id');
			const existing = await getTask(db(event), gate.workspace.weddingId, id);
			if (!existing) return fail('Tugas tidak ditemukan di workspace ini.', 404);
			try {
				deleteTask(db(event), gate.workspace, id);
				return json({ ok: true, id });
			} catch (error) {
				return serviceFailure(error);
			}
		},

		async setStatus(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const id = param(event, 'id');
			const body = await readJson(event);
			if (!body) return fail('Data tidak valid.', 400);
			const parsed = statusSchema.safeParse(body);
			if (!parsed.success) return fail(firstError(parsed.error), 400);
			const existing = await getTask(db(event), gate.workspace.weddingId, id);
			if (!existing) return fail('Tugas tidak ditemukan di workspace ini.', 404);
			try {
				transitionTask(db(event), gate.workspace, id, parsed.data.status as TaskStatus);
				return json({ ok: true, id, status: parsed.data.status });
			} catch (error) {
				return serviceFailure(error);
			}
		},

		async toggle(event: RequestEvent): Promise<Response> {
			const blocked = guardMutation(event);
			if (blocked) return blocked;
			const gate = await resolveGame(db(event), event);
			if ('response' in gate) return gate.response;
			const id = param(event, 'id');
			const existing = await getTask(db(event), gate.workspace.weddingId, id);
			if (!existing) return fail('Tugas tidak ditemukan di workspace ini.', 404);
			try {
				toggleTask(db(event), gate.workspace, id);
				const task = await getTask(db(event), gate.workspace.weddingId, id);
				return json({ ok: true, id, status: task?.status ?? null });
			} catch (error) {
				return serviceFailure(error);
			}
		}
	};

	return { vendors: vendorsApi, quotes: quotesApi, checklist: checklistApi };
}
