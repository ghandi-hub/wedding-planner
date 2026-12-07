import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, runMigrations } from './client';
import { createPayment } from '../services/payments';

// Never call getDb/getSqlite or use DATABASE_PATH. No persistent DB is opened.
let connection: ReturnType<typeof createDatabase>;
beforeEach(() => {
	connection = createDatabase(':memory:');
	runMigrations(connection.db);
	connection.sqlite.exec(`
		INSERT INTO users (id,email,display_name,password_hash) VALUES
			('u1','one@example.test','One','test-only'),
			('u2','two@example.test','Two','test-only'),
			('u3','three@example.test','Three','test-only');
		INSERT INTO weddings (id,title) VALUES ('w1','One'),('w2','Two');
		INSERT INTO wedding_members (id,wedding_id,user_id) VALUES ('m1','w1','u1');
		INSERT INTO budget_categories (id,wedding_id,name) VALUES ('c1','w1','Food'),('c2','w2','Other');
		INSERT INTO vendors (id,wedding_id,name) VALUES ('v1','w1','Venue');
		INSERT INTO budget_items (id,wedding_id,category_id,title,planned_amount,committed_amount,vendor_id)
			VALUES ('b1','w1','c1','Dinner',1000,800,'v1');
		INSERT INTO funding_sources (id,wedding_id,name) VALUES ('f1','w1','Savings');
		INSERT INTO checklist_categories (id,wedding_id,name) VALUES ('cc1','w1','Day');
		INSERT INTO checklist_tasks (id,wedding_id,category_id,title) VALUES ('t1','w1','cc1','Book');
	`);
});
afterEach(() => connection.sqlite.close());

const payment = {
	budgetItemId: 'b1',
	amount: 200,
	paidAt: new Date('2026-12-07T00:00:00Z'),
	payerUserId: 'u1',
	fundingSourceId: 'f1'
};
const ctx = { weddingId: 'w1', userId: 'u1' };

describe('generated SQLite migration integration', () => {
	it('creates all 15 domain tables with foreign keys and valid integrity', () => {
		const { sqlite } = connection;
		expect(
			sqlite
				.prepare(
					"SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != '__drizzle_migrations'"
				)
				.get()
		).toEqual({ n: 15 });
		expect(sqlite.pragma('foreign_keys', { simple: true })).toBe(1);
		expect(sqlite.pragma('trusted_schema', { simple: true })).toBe(0);
		expect(sqlite.pragma('foreign_key_check')).toEqual([]);
		expect(sqlite.pragma('integrity_check')).toEqual([{ integrity_check: 'ok' }]);
	});

	it('applies SQL timestamps and domain defaults', () => {
		expect(
			connection.sqlite
				.prepare('SELECT ownership_type,owner_user_id,status,created_at FROM budget_items')
				.get()
		).toMatchObject({
			ownership_type: 'shared',
			owner_user_id: null,
			status: 'planned',
			created_at: expect.any(Number)
		});
		expect(
			connection.sqlite
				.prepare('SELECT status,priority,assignee_type,assignee_user_id FROM checklist_tasks')
				.get()
		).toEqual({
			status: 'todo',
			priority: 'medium',
			assignee_type: 'both',
			assignee_user_id: null
		});
	});

	it.each([
		['negative planned', 'UPDATE budget_items SET planned_amount = -1'],
		['negative committed', 'UPDATE budget_items SET committed_amount = -1'],
		['shared item owner', "UPDATE budget_items SET owner_user_id = 'u1'"],
		['individual item missing owner', "UPDATE budget_items SET ownership_type = 'individual'"],
		['shared source owner', "UPDATE funding_sources SET owner_user_id = 'u1'"],
		['individual source missing owner', "UPDATE funding_sources SET ownership_type = 'individual'"],
		['both task assignee', "UPDATE checklist_tasks SET assignee_user_id = 'u1'"],
		['user task missing assignee', "UPDATE checklist_tasks SET assignee_type = 'user'"],
		[
			'zero payment',
			"INSERT INTO payments (id,wedding_id,budget_item_id,amount,paid_at) VALUES ('p','w1','b1',0,1)"
		],
		[
			'negative payment',
			"INSERT INTO payments (id,wedding_id,budget_item_id,amount,paid_at) VALUES ('p','w1','b1',-1,1)"
		],
		[
			'negative quote',
			"INSERT INTO vendor_quotes (id,wedding_id,vendor_id,package_name,quoted_amount) VALUES ('q','w1','v1','Package',-1)"
		],
		[
			'negative extra costs',
			"INSERT INTO vendor_quotes (id,wedding_id,vendor_id,package_name,quoted_amount,additional_costs) VALUES ('q','w1','v1','Package',0,-1)"
		]
	])('enforces CHECK: %s', (_name, statement) => {
		expect(() => connection.sqlite.exec(statement)).toThrow(/CHECK constraint failed/);
	});

	it.each([
		[
			'email',
			"INSERT INTO users (id,email,display_name,password_hash) VALUES ('dup','one@example.test','Dup','hash')"
		],
		['membership', "INSERT INTO wedding_members (id,wedding_id,user_id) VALUES ('dup','w1','u1')"],
		[
			'invitation token',
			"INSERT INTO invitations (id,wedding_id,invited_email,token_hash,expires_at) VALUES ('i1','w1','a@example.test','hash',1),('i2','w1','b@example.test','hash',1)"
		],
		[
			'storage key',
			"INSERT INTO documents (id,wedding_id,original_filename,storage_key,mime_type,file_size) VALUES ('d1','w1','a.pdf','key','application/pdf',1),('d2','w1','b.pdf','key','application/pdf',1)"
		]
	])('enforces UNIQUE: %s', (_name, statement) => {
		expect(() => connection.sqlite.exec(statement)).toThrow(/UNIQUE constraint failed/);
	});

	it('enforces existence and restrict deletion while nulling optional links', () => {
		const { sqlite, db } = connection;
		expect(() => sqlite.exec("UPDATE budget_items SET category_id = 'missing'")).toThrow(
			/FOREIGN KEY/
		);
		createPayment(db, ctx, payment);
		expect(() => sqlite.exec("DELETE FROM budget_items WHERE id = 'b1'")).toThrow(/FOREIGN KEY/);
		expect(() => sqlite.exec("DELETE FROM budget_categories WHERE id = 'c1'")).toThrow(
			/FOREIGN KEY/
		);
		sqlite.exec(
			"DELETE FROM vendors WHERE id = 'v1'; DELETE FROM funding_sources WHERE id = 'f1';"
		);
		expect(sqlite.prepare('SELECT vendor_id FROM budget_items').get()).toEqual({ vendor_id: null });
		expect(sqlite.prepare('SELECT funding_source_id FROM payments').get()).toEqual({
			funding_source_id: null
		});
		expect(sqlite.pragma('foreign_key_check')).toEqual([]);
	});

	it('cascades sessions on user deletion', () => {
		connection.sqlite.exec(
			"INSERT INTO sessions (id,user_id,expires_at) VALUES ('s','u3',1); DELETE FROM users WHERE id = 'u3';"
		);
		expect(connection.sqlite.prepare('SELECT count(*) AS n FROM sessions').get()).toEqual({ n: 0 });
	});

	it('persists payments and audit with planned, committed and paid totals separate', () => {
		createPayment(connection.db, ctx, payment);
		createPayment(connection.db, ctx, { ...payment, amount: 300 });
		expect(
			connection.sqlite
				.prepare(
					'SELECT planned_amount,committed_amount,(SELECT sum(amount) FROM payments WHERE budget_item_id = budget_items.id) AS paid FROM budget_items'
				)
				.get()
		).toEqual({ planned_amount: 1000, committed_amount: 800, paid: 500 });
		expect(
			connection.sqlite.prepare('SELECT DISTINCT funding_source_id FROM payments').all()
		).toEqual([{ funding_source_id: 'f1' }]);
		expect(connection.sqlite.prepare('SELECT count(*) AS n FROM activity_logs').get()).toEqual({
			n: 2
		});
	});

	it('rolls back payment when audit logging fails', () => {
		connection.sqlite.exec(
			"CREATE TRIGGER reject_audit BEFORE INSERT ON activity_logs BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END"
		);
		expect(() => createPayment(connection.db, ctx, payment)).toThrow();
		expect(connection.sqlite.prepare('SELECT count(*) AS n FROM payments').get()).toEqual({ n: 0 });
		expect(connection.sqlite.prepare('SELECT count(*) AS n FROM activity_logs').get()).toEqual({
			n: 0
		});
	});

	it('rejects foreign item without payment or audit', () => {
		connection.sqlite.exec(
			"INSERT INTO budget_items (id,wedding_id,category_id,title) VALUES ('b2','w2','c2','Foreign')"
		);
		expect(() => createPayment(connection.db, ctx, { ...payment, budgetItemId: 'b2' })).toThrow(
			'INVALID_BUDGET_ITEM'
		);
		expect(connection.sqlite.prepare('SELECT count(*) AS n FROM payments').get()).toEqual({ n: 0 });
		expect(connection.sqlite.prepare('SELECT count(*) AS n FROM activity_logs').get()).toEqual({
			n: 0
		});
	});
});

// Characterization only, not desired acceptance criteria. Draft gaps remain
// explicit rather than silently changing schema. Privacy deliberately undecided.
describe('draft schema safety audit: current limitations', () => {
	it('allows cross-wedding references in raw SQL', () => {
		connection.sqlite.exec("UPDATE budget_items SET category_id = 'c2'");
		expect(connection.sqlite.prepare('SELECT category_id FROM budget_items').get()).toEqual({
			category_id: 'c2'
		});
	});
	it('allows more than two active members in raw SQL', () => {
		connection.sqlite.exec(
			"INSERT INTO wedding_members (id,wedding_id,user_id) VALUES ('m2','w1','u2'),('m3','w1','u3')"
		);
		expect(
			connection.sqlite
				.prepare(
					"SELECT count(*) AS n FROM wedding_members WHERE wedding_id = 'w1' AND status = 'active'"
				)
				.get()
		).toEqual({ n: 3 });
	});
	it('allows unsupported MIME and files over 10MB in raw SQL', () => {
		connection.sqlite.exec(
			"INSERT INTO documents (id,wedding_id,original_filename,storage_key,mime_type,file_size) VALUES ('d','w1','bad.exe','key','application/octet-stream',10485761)"
		);
		expect(connection.sqlite.prepare('SELECT file_size FROM documents').get()).toEqual({
			file_size: 10485761
		});
	});
	it('allows invalid status and fractional integer-affinity money in raw SQL', () => {
		connection.sqlite.exec("UPDATE budget_items SET status = 'invalid', planned_amount = 1.5");
		expect(
			connection.sqlite.prepare('SELECT status,planned_amount FROM budget_items').get()
		).toEqual({ status: 'invalid', planned_amount: 1.5 });
	});
});
