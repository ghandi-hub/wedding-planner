import { afterEach, beforeEach, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from '../db/schema';
import { createPayment } from './payments';

let sqlite: Database.Database;
let db: ReturnType<typeof drizzle<typeof schema>>;
beforeEach(() => {
	sqlite = new Database(':memory:');
	sqlite.exec(`
 CREATE TABLE budget_items (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL);
 CREATE TABLE funding_sources (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, is_archived INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE users (id TEXT PRIMARY KEY, status TEXT NOT NULL);
 CREATE TABLE wedding_members (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL);
 CREATE TABLE payments (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, budget_item_id TEXT NOT NULL, amount INTEGER NOT NULL, paid_at INTEGER NOT NULL, payer_user_id TEXT, funding_source_id TEXT, payment_method TEXT, reference_number TEXT, notes TEXT, created_by TEXT, updated_by TEXT, created_at INTEGER DEFAULT 0, updated_at INTEGER DEFAULT 0);
 CREATE TABLE activity_logs (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, actor_user_id TEXT, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, summary TEXT NOT NULL, created_at INTEGER DEFAULT 0);
 INSERT INTO budget_items VALUES ('item1','w1'), ('item2','w2');
 INSERT INTO users VALUES ('u1','active'), ('u2','active');
 INSERT INTO wedding_members VALUES ('m1','w1','u1','active'), ('m2','w2','u2','active');
 INSERT INTO funding_sources (id,wedding_id) VALUES ('fund1','w1'),('fund2','w2');
 `);
	db = drizzle(sqlite, { schema });
});
afterEach(() => sqlite.close());
const ctx = { weddingId: 'w1', userId: 'u1' };
const input = {
	budgetItemId: 'item1',
	amount: 1000,
	paidAt: new Date(),
	payerUserId: 'u1',
	fundingSourceId: 'fund1'
};
it.each([
	{ budgetItemId: 'item2' },
	{ fundingSourceId: 'fund2' },
	{ payerUserId: 'u2' },
	{ amount: 0 },
	{ amount: -1 },
	{ amount: 1.5 },
	{ amount: Number.MAX_SAFE_INTEGER + 1 }
])('rejects invalid payment references or amounts: %j', (change) => {
	expect(() => createPayment(db, ctx, { ...input, ...change })).toThrow();
	expect(sqlite.prepare('select count(*) as n from payments').get()).toEqual({ n: 0 });
	expect(sqlite.prepare('select count(*) as n from activity_logs').get()).toEqual({ n: 0 });
});
it('records valid payment and audit atomically', () => {
	const id = createPayment(db, ctx, input);
	expect(sqlite.prepare('select amount from payments where id = ?').get(id)).toEqual({
		amount: 1000
	});
	expect(sqlite.prepare('select count(*) as n from activity_logs').get()).toEqual({ n: 1 });
});
