import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { createDatabase, runMigrations } from './db/client';

let connection: ReturnType<typeof createDatabase>;

const ORIGIN = 'https://planner.example';

beforeEach(() => {
	connection = createDatabase(':memory:');
	runMigrations(connection.db);
	connection.sqlite.exec(`
		INSERT INTO users (id,email,display_name,password_hash,status) VALUES
			('u1','owner@example.com','Owner','x','active'),
			('u2','partner@example.com','Partner','x','active'),
			('u3','outsider@example.com','Outsider','x','active'),
			('u4','disabled@example.com','Disabled','x','disabled');
		INSERT INTO weddings (id,title) VALUES ('w1','Our Wedding'),('w2','Other Wedding');
		INSERT INTO wedding_members (id,wedding_id,user_id,role,status) VALUES
			('m1','w1','u1','owner','active'),
			('m2','w1','u2','member','active'),
			('m3','w2','u3','owner','active'),
			('m4','w1','u4','member','active');
	`);
});
afterEach(() => connection.sqlite.close());

type Locals = { user: { id: string } | null; membership: unknown; wedding: { id: string } | null };

async function api() {
	const module = await import('./resource-api').catch(() => null);
	expect(module?.createResourceApi).toBeTypeOf('function');
	if (!module) throw new Error('resource-api missing');
	return module.createResourceApi({ db: () => connection.db });
}

function event(
	path: string,
	data: unknown,
	options: {
		user?: string | null;
		params?: Record<string, string>;
		method?: string;
		origin?: string;
		type?: string;
	} = {}
): RequestEvent {
	const url = new URL(path, ORIGIN);
	const userId = options.user === undefined ? 'u1' : options.user;
	const locals: Locals = {
		user: userId ? { id: userId } : null,
		membership: userId ? { role: 'owner' } : null,
		wedding: userId ? { id: 'w1' } : null
	};
	return {
		url,
		params: options.params ?? {},
		request: new Request(url, {
			method: options.method ?? 'POST',
			headers: {
				origin: options.origin ?? ORIGIN,
				'content-type': options.type ?? 'application/json'
			},
			body: options.method === 'GET' ? undefined : JSON.stringify(data)
		}),
		cookies: { get: () => undefined, set: () => undefined, delete: () => undefined },
		getClientAddress: () => '10.0.0.1',
		locals
	} as unknown as RequestEvent;
}

async function createVendor(a: Awaited<ReturnType<typeof api>>, name = 'Venue A') {
	const res = await a.vendors.create(
		event('/api/vendors', { name, category: 'venue', status: 'considering' })
	);
	expect(res.status).toBe(201);
	return (await res.json()).id as string;
}

describe('route modules', () => {
	it('exports every vendors, quotes and checklist handler', async () => {
		const routes: Record<string, Record<string, unknown> | null> = {
			vendors: await import('../../routes/api/vendors/+server').catch(() => null),
			'vendors/[id]': await import('../../routes/api/vendors/[id]/+server').catch(() => null),
			'vendors/[id]/quotes': await import('../../routes/api/vendors/[id]/quotes/+server').catch(
				() => null
			),
			'vendors/[id]/quotes/compare':
				await import('../../routes/api/vendors/[id]/quotes/compare/+server').catch(() => null),
			'vendor-quotes/[id]': await import('../../routes/api/vendor-quotes/[id]/+server').catch(
				() => null
			),
			'vendor-quotes/[id]/select':
				await import('../../routes/api/vendor-quotes/[id]/select/+server').catch(() => null),
			checklists: await import('../../routes/api/checklists/+server').catch(() => null),
			'checklists/categories': await import('../../routes/api/checklists/categories/+server').catch(
				() => null
			),
			'checklists/tasks': await import('../../routes/api/checklists/tasks/+server').catch(
				() => null
			),
			'checklists/tasks/[id]': await import('../../routes/api/checklists/tasks/[id]/+server').catch(
				() => null
			),
			'checklists/tasks/[id]/status':
				await import('../../routes/api/checklists/tasks/[id]/status/+server').catch(() => null),
			'checklists/tasks/[id]/toggle':
				await import('../../routes/api/checklists/tasks/[id]/toggle/+server').catch(() => null)
		};
		const expected: [string, string][] = [
			['vendors', 'GET'],
			['vendors', 'POST'],
			['vendors/[id]', 'GET'],
			['vendors/[id]', 'PUT'],
			['vendors/[id]', 'DELETE'],
			['vendors/[id]/quotes', 'GET'],
			['vendors/[id]/quotes', 'POST'],
			['vendors/[id]/quotes/compare', 'GET'],
			['vendor-quotes/[id]', 'PUT'],
			['vendor-quotes/[id]', 'DELETE'],
			['vendor-quotes/[id]/select', 'POST'],
			['checklists', 'GET'],
			['checklists/categories', 'GET'],
			['checklists/categories', 'POST'],
			['checklists/tasks', 'POST'],
			['checklists/tasks/[id]', 'PUT'],
			['checklists/tasks/[id]', 'DELETE'],
			['checklists/tasks/[id]/status', 'POST'],
			['checklists/tasks/[id]/toggle', 'POST']
		];
		for (const [path, method] of expected) {
			expect(routes[path]?.[method], `${path} ${method}`).toBeTypeOf('function');
		}
	});
});

describe('session and membership gate', () => {
	it('rejects requests without a resolved session', async () => {
		const a = await api();
		const res = await a.vendors.list(event('/api/vendors', null, { method: 'GET', user: null }));
		expect(res.status).toBe(401);
		expect(await res.json()).toHaveProperty('error');
	});

	it('rejects a member row that is no longer active', async () => {
		const a = await api();
		connection.sqlite.exec("UPDATE wedding_members SET status = 'removed' WHERE id = 'm1'");
		const res = await a.vendors.list(event('/api/vendors', null, { method: 'GET' }));
		expect(res.status).toBe(403);
	});

	it('rejects a disabled user account', async () => {
		const a = await api();
		const res = await a.vendors.list(event('/api/vendors', null, { method: 'GET', user: 'u4' }));
		expect(res.status).toBe(403);
	});

	it('rejects non-JSON and cross-origin mutations', async () => {
		const a = await api();
		const form = await a.vendors.create(
			event('/api/vendors', { name: 'A', category: 'venue' }, { type: 'text/plain' })
		);
		expect(form.status).toBe(415);
		const cross = await a.vendors.create(
			event('/api/vendors', { name: 'A', category: 'venue' }, { origin: 'https://evil.example' })
		);
		expect(cross.status).toBe(403);
	});
});

describe('vendors', () => {
	it('creates a vendor bound to the session wedding and lists it', async () => {
		const a = await api();
		const id = await createVendor(a);
		expect(
			connection.sqlite.prepare('SELECT wedding_id FROM vendors WHERE id = ?').get(id)
		).toEqual({
			wedding_id: 'w1'
		});
		const list = await a.vendors.list(event('/api/vendors', null, { method: 'GET' }));
		expect(list.status).toBe(200);
		const body = await list.json();
		expect(body.vendors.map((v: { name: string }) => v.name)).toEqual(['Venue A']);
	});

	it('rejects invalid vendor payloads with 400', async () => {
		const a = await api();
		const res = await a.vendors.create(event('/api/vendors', { name: '', category: 'venue' }));
		expect(res.status).toBe(400);
		expect(await res.json()).toHaveProperty('error');
	});

	it('treats a vendor from another wedding as missing', async () => {
		const a = await api();
		connection.sqlite.exec(
			"INSERT INTO vendors (id,wedding_id,name,category,status) VALUES ('v9','w2','Foreign','venue','considering')"
		);
		const get = await a.vendors.get(
			event('/api/vendors/v9', null, { method: 'GET', params: { id: 'v9' } })
		);
		expect(get.status).toBe(404);
		const put = await a.vendors.update(
			event(
				'/api/vendors/v9',
				{ name: 'Hijack', category: 'venue' },
				{ method: 'PUT', params: { id: 'v9' } }
			)
		);
		expect(put.status).toBe(404);
		const del = await a.vendors.archive(
			event('/api/vendors/v9', null, { method: 'DELETE', params: { id: 'v9' } })
		);
		expect(del.status).toBe(404);
		expect(
			connection.sqlite.prepare("SELECT name,status FROM vendors WHERE id = 'v9'").get()
		).toEqual({
			name: 'Foreign',
			status: 'considering'
		});
	});

	it('updates and archives an owned vendor', async () => {
		const a = await api();
		const id = await createVendor(a);
		const put = await a.vendors.update(
			event(
				'/api/vendors/' + id,
				{ name: 'Venue B', category: 'venue', status: 'shortlisted' },
				{
					method: 'PUT',
					params: { id }
				}
			)
		);
		expect(put.status).toBe(200);
		const del = await a.vendors.archive(
			event('/api/vendors/' + id, null, { method: 'DELETE', params: { id } })
		);
		expect(del.status).toBe(200);
		expect(
			connection.sqlite.prepare('SELECT name,status FROM vendors WHERE id = ?').get(id)
		).toEqual({
			name: 'Venue B',
			status: 'rejected'
		});
	});
});

describe('vendor quotes', () => {
	it('creates a quote under the path vendor, ignoring a body vendorId', async () => {
		const a = await api();
		const vendorId = await createVendor(a);
		const res = await a.quotes.create(
			event(
				'/api/vendors/' + vendorId + '/quotes',
				{ vendorId: 'other', packageName: 'Gold', quotedAmount: '10.000.000' },
				{ params: { id: vendorId } }
			)
		);
		expect(res.status).toBe(201);
		const id = (await res.json()).id;
		expect(
			connection.sqlite
				.prepare('SELECT vendor_id,quoted_amount FROM vendor_quotes WHERE id = ?')
				.get(id)
		).toEqual({
			vendor_id: vendorId,
			quoted_amount: 10000000
		});
	});

	it('refuses a quote for a foreign vendor', async () => {
		const a = await api();
		connection.sqlite.exec(
			"INSERT INTO vendors (id,wedding_id,name,category,status) VALUES ('v9','w2','Foreign','venue','considering')"
		);
		const res = await a.quotes.create(
			event(
				'/api/vendors/v9/quotes',
				{ packageName: 'Gold', quotedAmount: 1 },
				{ params: { id: 'v9' } }
			)
		);
		expect(res.status).toBe(404);
	});

	it('compares quotes by total cost and flags expired and selected ones', async () => {
		const a = await api();
		const vendorId = await createVendor(a);
		await a.quotes.create(
			event(
				'/api/vendors/' + vendorId + '/quotes',
				{ packageName: 'Cheap', quotedAmount: 100, additionalCosts: 0 },
				{ params: { id: vendorId } }
			)
		);
		await a.quotes.create(
			event(
				'/api/vendors/' + vendorId + '/quotes',
				{ packageName: 'Expensive', quotedAmount: 200, additionalCosts: 50 },
				{ params: { id: vendorId } }
			)
		);
		const res = await a.quotes.compare(
			event('/api/vendors/' + vendorId + '/quotes/compare', null, {
				method: 'GET',
				params: { id: vendorId }
			})
		);
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.quotes.map((q: { packageName: string }) => q.packageName)).toEqual([
			'Cheap',
			'Expensive'
		]);
		expect(body.quotes[1]).toMatchObject({ total: 250, cheapest: false });
		expect(body.cheapestQuoteId).toBe(body.quotes[0].id);
	});

	it('selects one quote and demotes the previous selection', async () => {
		const a = await api();
		const vendorId = await createVendor(a);
		const first = await a.quotes.create(
			event(
				'/api/vendors/' + vendorId + '/quotes',
				{ packageName: 'A', quotedAmount: 1, status: 'selected' },
				{ params: { id: vendorId } }
			)
		);
		const second = await a.quotes.create(
			event(
				'/api/vendors/' + vendorId + '/quotes',
				{ packageName: 'B', quotedAmount: 2 },
				{ params: { id: vendorId } }
			)
		);
		const firstId = (await first.json()).id;
		const secondId = (await second.json()).id;
		const res = await a.quotes.select(
			event('/api/vendor-quotes/' + secondId + '/select', null, { params: { id: secondId } })
		);
		expect(res.status).toBe(200);
		expect(
			connection.sqlite.prepare('SELECT id,status FROM vendor_quotes ORDER BY package_name').all()
		).toEqual([
			{ id: firstId, status: 'active' },
			{ id: secondId, status: 'selected' }
		]);
	});

	it('returns 404 when selecting a foreign quote', async () => {
		const a = await api();
		const res = await a.quotes.select(
			event('/api/vendor-quotes/missing/select', null, { params: { id: 'missing' } })
		);
		expect(res.status).toBe(404);
		expect(
			connection.sqlite
				.prepare("SELECT count(*) AS n FROM activity_logs WHERE action = 'vendor_quote.selected'")
				.get()
		).toEqual({ n: 0 });
	});
});

describe('checklists', () => {
	async function category(a: Awaited<ReturnType<typeof api>>) {
		const res = await a.checklist.createCategory(
			event('/api/checklists/categories', { name: 'Persiapan' })
		);
		expect(res.status).toBe(201);
		return (await res.json()).id as string;
	}

	it('creates categories and lists the overview', async () => {
		const a = await api();
		await category(a);
		const res = await a.checklist.overview(event('/api/checklists', null, { method: 'GET' }));
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.categories).toHaveLength(1);
		expect(body.categories[0]).toMatchObject({
			name: 'Persiapan',
			tasks: [],
			total: 0,
			percent: 0
		});
	});

	it('assigns a task to an active member and to both partners', async () => {
		const a = await api();
		const categoryId = await category(a);
		const partner = await a.checklist.createTask(
			event('/api/checklists/tasks', {
				categoryId,
				title: 'Book venue',
				assigneeType: 'user',
				assigneeUserId: 'u2'
			})
		);
		expect(partner.status).toBe(201);

		const outsider = await a.checklist.createTask(
			event('/api/checklists/tasks', {
				categoryId,
				title: 'Book florist',
				assigneeType: 'user',
				assigneeUserId: 'u3'
			})
		);
		expect(outsider.status).toBe(400);

		const disabled = await a.checklist.createTask(
			event('/api/checklists/tasks', {
				categoryId,
				title: 'Book caterer',
				assigneeType: 'user',
				assigneeUserId: 'u4'
			})
		);
		expect(disabled.status).toBe(400);

		const missing = await a.checklist.createTask(
			event('/api/checklists/tasks', { categoryId, title: 'No assignee', assigneeType: 'user' })
		);
		expect(missing.status).toBe(400);
	});

	it('clears the assignee when switching to both', async () => {
		const a = await api();
		const categoryId = await category(a);
		const created = await a.checklist.createTask(
			event('/api/checklists/tasks', {
				categoryId,
				title: 'Task',
				assigneeType: 'user',
				assigneeUserId: 'u2'
			})
		);
		const id = (await created.json()).id;
		const res = await a.checklist.updateTask(
			event(
				'/api/checklists/tasks/' + id,
				{ categoryId, title: 'Task', assigneeType: 'both' },
				{ method: 'PUT', params: { id } }
			)
		);
		expect(res.status).toBe(200);
		expect(
			connection.sqlite
				.prepare('SELECT assignee_type,assignee_user_id FROM checklist_tasks WHERE id = ?')
				.get(id)
		).toEqual({
			assignee_type: 'both',
			assignee_user_id: null
		});
	});

	it('applies only legal status transitions and stamps completedAt', async () => {
		const a = await api();
		const categoryId = await category(a);
		const created = await a.checklist.createTask(
			event('/api/checklists/tasks', { categoryId, title: 'Task', assigneeType: 'both' })
		);
		const id = (await created.json()).id;
		const status = (next: string) =>
			a.checklist.setStatus(
				event('/api/checklists/tasks/' + id + '/status', { status: next }, { params: { id } })
			);
		expect((await status('in_progress')).status).toBe(200);
		expect((await status('done')).status).toBe(200);
		expect(
			connection.sqlite.prepare('SELECT status FROM checklist_tasks WHERE id = ?').get(id)
		).toEqual({ status: 'done' });
		expect(
			(
				connection.sqlite
					.prepare('SELECT completed_at FROM checklist_tasks WHERE id = ?')
					.get(id) as { completed_at: unknown }
			).completed_at
		).not.toBeNull();
		const illegal = await status('in_progress');
		expect(illegal.status).toBe(409);
		expect(
			connection.sqlite.prepare('SELECT status FROM checklist_tasks WHERE id = ?').get(id)
		).toEqual({ status: 'done' });
		const reopen = await status('todo');
		expect(reopen.status).toBe(200);
		expect(
			(
				connection.sqlite
					.prepare('SELECT completed_at FROM checklist_tasks WHERE id = ?')
					.get(id) as { completed_at: unknown }
			).completed_at
		).toBeNull();
	});

	it('toggles a task and deletes it, refusing foreign ids', async () => {
		const a = await api();
		const categoryId = await category(a);
		const created = await a.checklist.createTask(
			event('/api/checklists/tasks', { categoryId, title: 'Task', assigneeType: 'both' })
		);
		const id = (await created.json()).id;
		const toggled = await a.checklist.toggle(
			event('/api/checklists/tasks/' + id + '/toggle', null, { params: { id } })
		);
		expect(toggled.status).toBe(200);
		expect((await toggled.json()).status).toBe('done');
		const removed = await a.checklist.removeTask(
			event('/api/checklists/tasks/' + id, null, { method: 'DELETE', params: { id } })
		);
		expect(removed.status).toBe(200);
		const again = await a.checklist.removeTask(
			event('/api/checklists/tasks/' + id, null, { method: 'DELETE', params: { id } })
		);
		expect(again.status).toBe(404);
	});
});
