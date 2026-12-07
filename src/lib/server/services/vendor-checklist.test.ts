import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from '../db/schema';
import {
	createQuote,
	updateQuote,
	selectQuote,
	updateVendor,
	archiveVendor,
	deleteQuote,
	listVendors
} from './vendors';
import {
	createTask,
	updateTask,
	deleteTask,
	listChecklist,
	createChecklistCategory
} from './checklists';

let sqlite: Database.Database;
let db: ReturnType<typeof drizzle<typeof schema>>;
const ctx = { weddingId: 'w1', userId: 'u1' };

beforeEach(() => {
	sqlite = new Database(':memory:');
	sqlite.pragma('foreign_keys = ON');
	sqlite.exec(`
 CREATE TABLE vendors (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL, contact_name TEXT, phone TEXT, email TEXT, website_or_social_url TEXT, address TEXT, notes TEXT, status TEXT NOT NULL, created_by TEXT, updated_by TEXT, created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000), updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000));
 CREATE TABLE vendor_quotes (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, vendor_id TEXT NOT NULL REFERENCES vendors(id), package_name TEXT NOT NULL, quoted_amount INTEGER NOT NULL, quote_date INTEGER, valid_until INTEGER, included_services TEXT, excluded_services TEXT, additional_costs INTEGER, notes TEXT, status TEXT NOT NULL, created_by TEXT, updated_by TEXT, created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000), updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000));
 CREATE TABLE activity_logs (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, actor_user_id TEXT, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, summary TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000));
 CREATE TABLE users (id TEXT PRIMARY KEY, display_name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active');
 CREATE TABLE wedding_members (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL);
 CREATE TABLE checklist_categories (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, name TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000), updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000));
 CREATE TABLE checklist_tasks (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, category_id TEXT NOT NULL REFERENCES checklist_categories(id), title TEXT NOT NULL, description TEXT, due_date INTEGER, priority TEXT NOT NULL, status TEXT NOT NULL, assignee_type TEXT NOT NULL, assignee_user_id TEXT, completed_at INTEGER, created_by TEXT, updated_by TEXT, created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000), updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000));
 INSERT INTO users (id,display_name) VALUES ('u1','User 1'), ('u2','User 2');
 INSERT INTO wedding_members VALUES ('m1','w1','u1','active'), ('m2','w2','u2','active');
 INSERT INTO checklist_categories (id,wedding_id,name) VALUES ('c1','w1','First'), ('c2','w2','Other');
 INSERT INTO vendors (id,wedding_id,name,category,status) VALUES ('v1','w1','First','venue','considering'),('v2','w2','Other','venue','considering');
 `);
	db = drizzle(sqlite, { schema });
});
afterEach(() => sqlite.close());

const quote = {
	vendorId: 'v1',
	packageName: 'Package',
	quotedAmount: 100,
	quoteDate: null,
	validUntil: null,
	additionalCosts: null,
	status: 'active' as const
};

const task = {
	categoryId: 'c1',
	title: 'Task',
	dueDate: null,
	priority: 'medium' as const,
	status: 'todo' as const,
	assigneeType: 'both' as const
};

describe('checklist reference isolation', () => {
	it.each(['c2', 'missing'])('rejects category %s on create and update', (categoryId) => {
		expect(() => createTask(db, ctx, { ...task, categoryId })).toThrow();
		const id = createTask(db, ctx, task);
		expect(() => updateTask(db, ctx, id, { ...task, categoryId })).toThrow();
		expect(sqlite.prepare('select category_id from checklist_tasks where id = ?').get(id)).toEqual({
			category_id: 'c1'
		});
	});
	it.each(['u2', 'missing', ''])(
		'rejects assignee %s outside workspace on create and update',
		(assigneeUserId) => {
			const input = { ...task, assigneeType: 'user' as const, assigneeUserId };
			expect(() => createTask(db, ctx, input)).toThrow();
			const id = createTask(db, ctx, task);
			expect(() => updateTask(db, ctx, id, input)).toThrow();
		}
	);
});

describe('mutation audit integrity', () => {
	it('does not log updates or deletions for missing or foreign records', () => {
		const foreignQuote = createQuote(
			db,
			{ weddingId: 'w2', userId: 'u2' },
			{ ...quote, vendorId: 'v2' }
		);
		const foreignTask = createTask(
			db,
			{ weddingId: 'w2', userId: 'u2' },
			{ ...task, categoryId: 'c2' }
		);
		const before = sqlite.prepare('select count(*) as n from activity_logs').get();
		for (const id of ['missing', 'v2']) {
			updateVendor(db, ctx, id, { name: 'Changed', category: 'venue', status: 'considering' });
			archiveVendor(db, ctx, id);
		}
		for (const id of ['missing', foreignQuote]) {
			updateQuote(db, ctx, id, quote);
			deleteQuote(db, ctx, id);
		}
		for (const id of ['missing', foreignTask]) {
			updateTask(db, ctx, id, task);
			deleteTask(db, ctx, id);
		}
		expect(sqlite.prepare('select count(*) as n from activity_logs').get()).toEqual(before);
	});
});

describe('checklist activity', () => {
	it('rolls back category creation if activity logging fails', async () => {
		sqlite.exec(
			"CREATE TRIGGER fail_log BEFORE INSERT ON activity_logs BEGIN SELECT RAISE(ABORT, 'log failed'); END"
		);
		await expect(createChecklistCategory(db, ctx, 'New')).rejects.toThrow();
		expect(
			sqlite.prepare("select count(*) as n from checklist_categories where name = 'New'").get()
		).toEqual({ n: 0 });
	});
});

describe('quote selection', () => {
	it('records selecting actor on selected and demoted quotes', () => {
		const first = createQuote(db, ctx, { ...quote, status: 'selected' });
		const second = createQuote(db, ctx, quote);
		selectQuote(db, { ...ctx, userId: 'u2' }, second);
		expect(
			sqlite.prepare('select status,updated_by from vendor_quotes where id = ?').get(first)
		).toEqual({ status: 'active', updated_by: 'u2' });
		expect(
			sqlite.prepare('select status,updated_by from vendor_quotes where id = ?').get(second)
		).toEqual({ status: 'selected', updated_by: 'u2' });
	});
	it('keeps only one selected quote when creating or editing a quote', () => {
		const first = createQuote(db, ctx, { ...quote, status: 'selected' });
		const second = createQuote(db, ctx, { ...quote, status: 'selected' });
		expect(sqlite.prepare("select id from vendor_quotes where status = 'selected'").all()).toEqual([
			{ id: second }
		]);
		updateQuote(db, ctx, first, { ...quote, status: 'selected' });
		expect(sqlite.prepare("select id from vendor_quotes where status = 'selected'").all()).toEqual([
			{ id: first }
		]);
	});
});

describe('vendor isolation', () => {
	it('rejects moving a quote to another wedding vendor without audit', () => {
		const id = createQuote(db, ctx, quote);
		expect(() => updateQuote(db, ctx, id, { ...quote, vendorId: 'v2' })).toThrow();
		expect(sqlite.prepare('select vendor_id from vendor_quotes where id = ?').get(id)).toEqual({
			vendor_id: 'v1'
		});
		expect(sqlite.prepare('select count(*) as n from activity_logs').get()).toEqual({ n: 1 });
	});
	it('rejects quotes attached to a vendor in another wedding', () => {
		expect(() => createQuote(db, ctx, { ...quote, vendorId: 'v2' })).toThrow();
		expect(sqlite.prepare('select count(*) as n from vendor_quotes').get()).toEqual({ n: 0 });
	});
});
