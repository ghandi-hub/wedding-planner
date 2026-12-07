import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { createDatabase, runMigrations } from '$lib/server/db/client';
import { createFinanceApi } from '$lib/server/api/finance-api';

let connection: ReturnType<typeof createDatabase>;
let api: ReturnType<typeof createFinanceApi>;

const WEDDING = 'w1';
const OTHER_WEDDING = 'w2';
const OWNER = 'u1';
const PARTNER = 'u2';
const STRANGER = 'u3';

function seed() {
	connection.sqlite.exec(`
		INSERT INTO users (id, email, display_name, password_hash) VALUES
			('${OWNER}', 'owner@example.com', 'Owner', 'x'),
			('${PARTNER}', 'partner@example.com', 'Partner', 'x'),
			('${STRANGER}', 'stranger@example.com', 'Stranger', 'x');
		INSERT INTO weddings (id, title) VALUES ('${WEDDING}', 'Kami'), ('${OTHER_WEDDING}', 'Orang');
		INSERT INTO wedding_members (id, wedding_id, user_id, role, status) VALUES
			('m1', '${WEDDING}', '${OWNER}', 'owner', 'active'),
			('m2', '${WEDDING}', '${PARTNER}', 'member', 'active'),
			('m3', '${OTHER_WEDDING}', '${STRANGER}', 'owner', 'active');
	`);
}

function signedIn(): App.Locals {
	return {
		user: { id: OWNER, email: 'owner@example.com', displayName: 'Owner', status: 'active' },
		membership: { id: 'm1', role: 'owner', status: 'active' },
		wedding: {
			id: WEDDING,
			title: 'Kami',
			partnerOneName: null,
			partnerTwoName: null,
			weddingDate: null,
			location: null,
			timezone: 'Asia/Jakarta'
		},
		sessionId: 's1'
	};
}

function event(
	path: string,
	options: {
		method?: string;
		body?: unknown;
		locals?: App.Locals;
		params?: Record<string, string>;
		type?: string;
		origin?: string;
	} = {}
): RequestEvent {
	const url = new URL(path, 'https://planner.example');
	const method = options.method ?? 'GET';
	const request = new Request(url, {
		method,
		headers: {
			origin: options.origin ?? url.origin,
			'content-type': options.type ?? 'application/json'
		},
		body: method === 'GET' ? undefined : JSON.stringify(options.body ?? {})
	});
	return {
		url,
		request,
		params: options.params ?? {},
		route: { id: path },
		cookies: { get: () => undefined, set: () => {}, delete: () => {} },
		getClientAddress: () => '127.0.0.1',
		locals: options.locals ?? signedIn()
	} as unknown as RequestEvent;
}

beforeEach(() => {
	connection = createDatabase(':memory:');
	runMigrations(connection.db);
	seed();
	api = createFinanceApi({ db: () => connection.db });
});
afterEach(() => connection.sqlite.close());

const json = (body: unknown, init?: RequestInit) => new Request('https://planner.example/x', init);

describe('api guards', () => {
	it('rejects an anonymous request with 401 and no data', async () => {
		const anonymous: App.Locals = { user: null, membership: null, wedding: null, sessionId: null };
		const response = await api.listCategories(
			event('/api/budget-categories', { locals: anonymous })
		);
		expect(response.status).toBe(401);
		const body = await response.json();
		expect(body).toHaveProperty('error');
		expect(body).not.toHaveProperty('categories');
	});

	it('rejects a signed-in user without an active membership with 403', async () => {
		const orphan: App.Locals = { ...signedIn(), membership: null, wedding: null };
		const response = await api.listCategories(event('/api/budget-categories', { locals: orphan }));
		expect(response.status).toBe(403);
	});

	it('rejects a membership that was revoked after the session was issued', async () => {
		connection.sqlite.exec("UPDATE wedding_members SET status = 'removed' WHERE id = 'm1'");
		const response = await api.listCategories(event('/api/budget-categories'));
		expect(response.status).toBe(403);
	});

	it('rejects a cross-origin mutation with 403 and a non-JSON mutation with 415', async () => {
		const cross = await api.createCategory(
			event('/api/budget-categories', {
				method: 'POST',
				body: { name: 'Musik' },
				origin: 'https://evil.example'
			})
		);
		expect(cross.status).toBe(403);
		const text = await api.createCategory(
			event('/api/budget-categories', {
				method: 'POST',
				body: { name: 'Musik' },
				type: 'text/plain'
			})
		);
		expect(text.status).toBe(415);
	});

	it('accepts a DELETE that has no body and therefore no JSON content type', async () => {
		const created = await api.createCategory(
			event('/api/budget-categories', { method: 'POST', body: { name: 'Musik' } })
		);
		const { id } = await created.json();
		const url = new URL(`/api/budget-categories/${id}`, 'https://planner.example');
		const bare = {
			...event(`/api/budget-categories/${id}`, { params: { id } }),
			request: new Request(url, { method: 'DELETE', headers: { origin: url.origin } })
		} as RequestEvent;
		const removed = await api.deleteCategory(bare);
		expect(removed.status).toBe(200);
	});
});

describe('budget categories api', () => {
	it('creates, lists, renames and archives within the session wedding', async () => {
		const created = await api.createCategory(
			event('/api/budget-categories', {
				method: 'POST',
				body: { name: 'Dekorasi', weddingId: OTHER_WEDDING }
			})
		);
		expect(created.status).toBe(201);
		const { id } = await created.json();
		expect(id).toBeTypeOf('string');
		expect(
			connection.sqlite.prepare('select wedding_id from budget_categories where id = ?').get(id)
		).toEqual({ wedding_id: WEDDING });

		const list = await api.listCategories(event('/api/budget-categories'));
		expect(list.status).toBe(200);
		const body = await list.json();
		expect(body.categories).toEqual([{ id, name: 'Dekorasi', sortOrder: 0 }]);
		expect(JSON.stringify(body)).not.toContain('createdAt');

		const renamed = await api.updateCategory(
			event(`/api/budget-categories/${id}`, {
				method: 'PUT',
				params: { id },
				body: { name: 'Dekorasi & Bunga' }
			})
		);
		expect(renamed.status).toBe(200);

		const archived = await api.deleteCategory(
			event(`/api/budget-categories/${id}`, { method: 'DELETE', params: { id } })
		);
		expect(archived.status).toBe(200);
		const after = await api.listCategories(event('/api/budget-categories'));
		expect((await after.json()).categories).toEqual([]);
	});

	it('returns 400 for a blank name and 404 for a category of another wedding', async () => {
		const blank = await api.createCategory(
			event('/api/budget-categories', { method: 'POST', body: { name: '   ' } })
		);
		expect(blank.status).toBe(400);
		expect(await blank.json()).toHaveProperty('error');

		connection.sqlite.exec(
			`INSERT INTO budget_categories (id, wedding_id, name) VALUES ('c9', '${OTHER_WEDDING}', 'Lain')`
		);
		const foreign = await api.updateCategory(
			event('/api/budget-categories/c9', {
				method: 'PUT',
				params: { id: 'c9' },
				body: { name: 'Curang' }
			})
		);
		expect(foreign.status).toBe(404);
		expect(
			connection.sqlite.prepare("select name from budget_categories where id = 'c9'").get()
		).toEqual({ name: 'Lain' });
	});
});

function seedCategory(id = 'c1', wedding = WEDDING) {
	connection.sqlite
		.prepare('INSERT INTO budget_categories (id, wedding_id, name) VALUES (?, ?, ?)')
		.run(id, wedding, 'Kategori ' + id);
	return id;
}

function itemPayload(categoryId: string, overrides: Record<string, unknown> = {}) {
	return {
		title: 'Venue',
		categoryId,
		ownershipType: 'shared',
		plannedAmount: '1.500.000',
		committedAmount: '1.400.000',
		vendorId: null,
		dueDate: '2026-06-01',
		status: 'planned',
		...overrides
	};
}

describe('budget items api', () => {
	it('creates an item in the session wedding and parses Rupiah amounts', async () => {
		const categoryId = seedCategory();
		const response = await api.createItem(
			event('/api/budget-items', { method: 'POST', body: itemPayload(categoryId) })
		);
		expect(response.status).toBe(201);
		const { id } = await response.json();
		expect(
			connection.sqlite
				.prepare(
					'select wedding_id, planned_amount, committed_amount, created_by from budget_items where id = ?'
				)
				.get(id)
		).toEqual({
			wedding_id: WEDDING,
			planned_amount: 1500000,
			committed_amount: 1400000,
			created_by: OWNER
		});
	});

	it('lists items with separate planned, committed and paid amounts', async () => {
		const categoryId = seedCategory();
		const created = await api.createItem(
			event('/api/budget-items', { method: 'POST', body: itemPayload(categoryId) })
		);
		const { id } = await created.json();
		const list = await api.listItems(event('/api/budget-items'));
		expect(list.status).toBe(200);
		const { items } = await list.json();
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({
			id,
			title: 'Venue',
			categoryName: 'Kategori c1',
			plannedAmount: 1500000,
			committedAmount: 1400000,
			paidAmount: 0,
			paymentStatus: 'unpaid'
		});
	});

	it('rejects an unknown category, a foreign category and an unsafe amount', async () => {
		const foreign = seedCategory('c9', OTHER_WEDDING);
		for (const body of [
			itemPayload('missing'),
			itemPayload(foreign),
			itemPayload(seedCategory('c2'), { plannedAmount: '-5' }),
			itemPayload('c2', { ownershipType: 'individual' })
		]) {
			const response = await api.createItem(event('/api/budget-items', { method: 'POST', body }));
			expect(response.status).toBe(400);
			expect(await response.json()).toHaveProperty('error');
		}
		expect(connection.sqlite.prepare('select count(*) as n from budget_items').get()).toEqual({
			n: 0
		});
	});

	it('reads, updates and cancels one item, hiding items of other weddings', async () => {
		const categoryId = seedCategory();
		const created = await api.createItem(
			event('/api/budget-items', { method: 'POST', body: itemPayload(categoryId) })
		);
		const { id } = await created.json();

		const detail = await api.getItem(event(`/api/budget-items/${id}`, { params: { id } }));
		expect(detail.status).toBe(200);
		expect((await detail.json()).item).toMatchObject({ id, paidAmount: 0 });

		const updated = await api.updateItem(
			event(`/api/budget-items/${id}`, {
				method: 'PUT',
				params: { id },
				body: itemPayload(categoryId, { title: 'Venue Baru', status: 'confirmed' })
			})
		);
		expect(updated.status).toBe(200);
		expect(
			connection.sqlite.prepare('select title, status from budget_items where id = ?').get(id)
		).toEqual({
			title: 'Venue Baru',
			status: 'confirmed'
		});

		const cancelled = await api.cancelItem(
			event(`/api/budget-items/${id}`, { method: 'DELETE', params: { id } })
		);
		expect(cancelled.status).toBe(200);
		expect(
			connection.sqlite.prepare('select status from budget_items where id = ?').get(id)
		).toEqual({
			status: 'cancelled'
		});

		const missing = await api.getItem(event('/api/budget-items/nope', { params: { id: 'nope' } }));
		expect(missing.status).toBe(404);
		const foreignUpdate = await api.updateItem(
			event('/api/budget-items/nope', {
				method: 'PUT',
				params: { id: 'nope' },
				body: itemPayload(categoryId)
			})
		);
		expect(foreignUpdate.status).toBe(404);
	});
});

async function makeItem(categoryId: string) {
	const created = await api.createItem(
		event('/api/budget-items', { method: 'POST', body: itemPayload(categoryId) })
	);
	return (await created.json()).id as string;
}

function seedFundingSource(id: string, name: string, wedding = WEDDING) {
	connection.sqlite
		.prepare(
			"INSERT INTO funding_sources (id, wedding_id, name, ownership_type) VALUES (?, ?, ?, 'shared')"
		)
		.run(id, wedding, name);
	return id;
}

describe('payments api', () => {
	it('records one payment with one funding source and lists it for the item', async () => {
		const categoryId = seedCategory();
		const itemId = await makeItem(categoryId);
		const fundingSourceId = seedFundingSource('f1', 'Tabungan');
		const response = await api.createPayment(
			event('/api/payments', {
				method: 'POST',
				body: {
					budgetItemId: itemId,
					amount: '500.000',
					paidAt: '2026-05-01',
					fundingSourceId,
					payerUserId: PARTNER,
					notes: 'DP venue'
				}
			})
		);
		expect(response.status).toBe(201);
		const { id } = await response.json();
		expect(
			connection.sqlite
				.prepare(
					'select wedding_id, amount, funding_source_id, created_by from payments where id = ?'
				)
				.get(id)
		).toEqual({
			wedding_id: WEDDING,
			amount: 500000,
			funding_source_id: fundingSourceId,
			created_by: OWNER
		});

		const list = await api.listPayments(event(`/api/payments?budgetItemId=${itemId}`));
		expect(list.status).toBe(200);
		const { payments } = await list.json();
		expect(payments).toHaveLength(1);
		expect(payments[0]).toMatchObject({
			id,
			budgetItemId: itemId,
			amount: 500000,
			fundingSourceName: 'Tabungan',
			payerName: 'Partner'
		});
	});

	it('requires a payment date, a positive amount and valid workspace references', async () => {
		const categoryId = seedCategory();
		const itemId = await makeItem(categoryId);
		const foreignSource = seedFundingSource('f9', 'Lain', OTHER_WEDDING);
		for (const body of [
			{ budgetItemId: itemId, amount: '10.000', fundingSourceId: null },
			{ budgetItemId: itemId, amount: '0', paidAt: '2026-05-01' },
			{ budgetItemId: 'missing', amount: '10.000', paidAt: '2026-05-01' },
			{
				budgetItemId: itemId,
				amount: '10.000',
				paidAt: '2026-05-01',
				fundingSourceId: foreignSource
			},
			{ budgetItemId: itemId, amount: '10.000', paidAt: '2026-05-01', payerUserId: STRANGER }
		]) {
			const response = await api.createPayment(event('/api/payments', { method: 'POST', body }));
			expect(response.status).toBe(400);
			expect(await response.json()).toHaveProperty('error');
		}
		expect(connection.sqlite.prepare('select count(*) as n from payments').get()).toEqual({ n: 0 });
	});

	it('updates and deletes a payment, and refuses ids from another wedding', async () => {
		const categoryId = seedCategory();
		const itemId = await makeItem(categoryId);
		const created = await api.createPayment(
			event('/api/payments', {
				method: 'POST',
				body: { budgetItemId: itemId, amount: '10.000', paidAt: '2026-05-01' }
			})
		);
		const { id } = await created.json();
		const updated = await api.updatePayment(
			event(`/api/payments/${id}`, {
				method: 'PUT',
				params: { id },
				body: { budgetItemId: itemId, amount: '25.000', paidAt: '2026-05-02' }
			})
		);
		expect(updated.status).toBe(200);
		expect(connection.sqlite.prepare('select amount from payments where id = ?').get(id)).toEqual({
			amount: 25000
		});
		const foreign = await api.updatePayment(
			event('/api/payments/nope', {
				method: 'PUT',
				params: { id: 'nope' },
				body: { budgetItemId: itemId, amount: '25.000', paidAt: '2026-05-02' }
			})
		);
		expect(foreign.status).toBe(404);
		const removed = await api.deletePayment(
			event(`/api/payments/${id}`, { method: 'DELETE', params: { id } })
		);
		expect(removed.status).toBe(200);
		expect(connection.sqlite.prepare('select count(*) as n from payments').get()).toEqual({ n: 0 });
	});
});

describe('funding sources api', () => {
	it('creates, lists, updates and archives a funding source', async () => {
		const created = await api.createFundingSource(
			event('/api/funding-sources', {
				method: 'POST',
				body: { name: 'Tabungan', ownershipType: 'individual', ownerUserId: PARTNER }
			})
		);
		expect(created.status).toBe(201);
		const { id } = await created.json();
		const list = await api.listFundingSources(event('/api/funding-sources'));
		expect((await list.json()).fundingSources).toEqual([
			{ id, name: 'Tabungan', ownershipType: 'individual', ownerUserId: PARTNER, notes: null }
		]);
		const updated = await api.updateFundingSource(
			event(`/api/funding-sources/${id}`, {
				method: 'PUT',
				params: { id },
				body: { name: 'Tabungan Bersama', ownershipType: 'shared', notes: 'gabungan' }
			})
		);
		expect(updated.status).toBe(200);
		const archived = await api.deleteFundingSource(
			event(`/api/funding-sources/${id}`, { method: 'DELETE', params: { id } })
		);
		expect(archived.status).toBe(200);
		const after = await api.listFundingSources(event('/api/funding-sources'));
		expect((await after.json()).fundingSources).toEqual([]);
	});

	it('rejects individual ownership without a member and foreign ids', async () => {
		const invalid = await api.createFundingSource(
			event('/api/funding-sources', {
				method: 'POST',
				body: { name: 'Pribadi', ownershipType: 'individual' }
			})
		);
		expect(invalid.status).toBe(400);
		const foreignUpdate = await api.updateFundingSource(
			event('/api/funding-sources/nope', {
				method: 'PUT',
				params: { id: 'nope' },
				body: { name: 'X', ownershipType: 'shared' }
			})
		);
		expect(foreignUpdate.status).toBe(404);
	});
});

describe('route wiring', () => {
	it('exports a handler for every finance endpoint', async () => {
		const routes: Record<string, Record<string, unknown>> = {
			'budget-categories': await import('./budget-categories/+server'),
			'budget-categories/[id]': await import('./budget-categories/[id]/+server'),
			'budget-items': await import('./budget-items/+server'),
			'budget-items/[id]': await import('./budget-items/[id]/+server'),
			payments: await import('./payments/+server'),
			'payments/[id]': await import('./payments/[id]/+server'),
			'funding-sources': await import('./funding-sources/+server'),
			'funding-sources/[id]': await import('./funding-sources/[id]/+server')
		};
		const expected: [string, string][] = [
			['budget-categories', 'GET'],
			['budget-categories', 'POST'],
			['budget-categories/[id]', 'PUT'],
			['budget-categories/[id]', 'DELETE'],
			['budget-items', 'GET'],
			['budget-items', 'POST'],
			['budget-items/[id]', 'GET'],
			['budget-items/[id]', 'PUT'],
			['budget-items/[id]', 'DELETE'],
			['payments', 'GET'],
			['payments', 'POST'],
			['payments/[id]', 'PUT'],
			['payments/[id]', 'DELETE'],
			['funding-sources', 'GET'],
			['funding-sources', 'POST'],
			['funding-sources/[id]', 'PUT'],
			['funding-sources/[id]', 'DELETE']
		];
		for (const [path, method] of expected) {
			expect(routes[path]?.[method], `${path} ${method}`).toBeTypeOf('function');
		}
	});
});

describe('membership policy', () => {
	it('lets the non-owner member view and create the same budget data', async () => {
		const partner: App.Locals = {
			...signedIn(),
			user: { id: PARTNER, email: 'partner@example.com', displayName: 'Partner', status: 'active' },
			membership: { id: 'm2', role: 'member', status: 'active' }
		};
		const categoryId = seedCategory();
		const created = await api.createItem(
			event('/api/budget-items', { method: 'POST', body: itemPayload(categoryId), locals: partner })
		);
		expect(created.status).toBe(201);
		const { id } = await created.json();
		const list = await api.listItems(event('/api/budget-items', { locals: partner }));
		expect((await list.json()).items.map((item: { id: string }) => item.id)).toEqual([id]);
	});
});
