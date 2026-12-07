import { afterEach, beforeEach, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from '../db/schema';
import { createBudgetItem, updateBudgetItem } from './budgets';

let sqlite: Database.Database;
let db: ReturnType<typeof drizzle<typeof schema>>;
const ctx = { weddingId: 'w1', userId: 'u1' };
const input = {
	title: 'Venue',
	categoryId: 'c1',
	ownershipType: 'shared' as const,
	plannedAmount: 1000,
	committedAmount: null,
	vendorId: null,
	dueDate: null,
	status: 'planned' as const
};
beforeEach(() => {
	sqlite = new Database(':memory:');
	sqlite.exec(`
 CREATE TABLE budget_categories (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL);
 CREATE TABLE vendors (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL);
 CREATE TABLE users (id TEXT PRIMARY KEY, status TEXT NOT NULL);
 CREATE TABLE wedding_members (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL);
 CREATE TABLE budget_items (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, category_id TEXT NOT NULL, title TEXT NOT NULL, description TEXT, ownership_type TEXT NOT NULL, owner_user_id TEXT, planned_amount INTEGER NOT NULL, committed_amount INTEGER, vendor_id TEXT, due_date INTEGER, status TEXT NOT NULL, created_by TEXT, updated_by TEXT, created_at INTEGER DEFAULT 0, updated_at INTEGER DEFAULT 0);
 CREATE TABLE activity_logs (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, actor_user_id TEXT, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, summary TEXT NOT NULL, created_at INTEGER DEFAULT 0);
 INSERT INTO budget_categories VALUES ('c1','w1'),('c2','w2');
 INSERT INTO vendors VALUES ('v1','w1'),('v2','w2');
 INSERT INTO users VALUES ('u1','active'),('u2','active');
 INSERT INTO wedding_members VALUES ('m1','w1','u1','active'),('m2','w2','u2','active');
 `);
	db = drizzle(sqlite, { schema });
});
afterEach(() => sqlite.close());
it.each([
	{ categoryId: 'c2' },
	{ vendorId: 'v2' },
	{ ownershipType: 'individual' as const, ownerUserId: 'u2' },
	{ ownershipType: 'individual' as const },
	{ plannedAmount: -1 },
	{ plannedAmount: 1.5 },
	{ committedAmount: Number.MAX_SAFE_INTEGER + 1 }
])('rejects invalid create/update: %j', (change) => {
	expect(() => createBudgetItem(db, ctx, { ...input, ...change })).toThrow();
	const id = createBudgetItem(db, ctx, input);
	expect(() => updateBudgetItem(db, ctx, id, { ...input, ...change })).toThrow();
	expect(sqlite.prepare('select planned_amount from budget_items where id = ?').get(id)).toEqual({
		planned_amount: 1000
	});
	expect(sqlite.prepare('select count(*) as n from activity_logs').get()).toEqual({ n: 1 });
});
it('accepts individual ownership by active workspace member', () => {
	const id = createBudgetItem(db, ctx, {
		...input,
		ownershipType: 'individual',
		ownerUserId: 'u1'
	});
	expect(sqlite.prepare('select owner_user_id from budget_items where id = ?').get(id)).toEqual({
		owner_user_id: 'u1'
	});
});
