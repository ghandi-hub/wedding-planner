import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from '../db/schema';
import {
	archiveFundingSource,
	createFundingSource,
	listFundingSources,
	updateFundingSource
} from './budgets';

let sqlite: Database.Database;
let db: ReturnType<typeof drizzle<typeof schema>>;
const ctx = { weddingId: 'w1', userId: 'u1' };

beforeEach(() => {
	sqlite = new Database(':memory:');
	sqlite.exec(`
 CREATE TABLE users (id TEXT PRIMARY KEY, status TEXT NOT NULL);
 CREATE TABLE wedding_members (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL);
 CREATE TABLE funding_sources (
  id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, name TEXT NOT NULL,
  ownership_type TEXT NOT NULL DEFAULT 'shared', owner_user_id TEXT, opening_balance_amount INTEGER NOT NULL DEFAULT 0, notes TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
 );
 CREATE TABLE activity_logs (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, actor_user_id TEXT,
  action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, summary TEXT NOT NULL, created_at INTEGER DEFAULT 0);
 CREATE TABLE payments (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, budget_item_id TEXT NOT NULL,
  payer_user_id TEXT, funding_source_id TEXT, amount INTEGER NOT NULL, payment_status TEXT NOT NULL DEFAULT 'paid',
  paid_at INTEGER NOT NULL, payment_method TEXT, reference_number TEXT, notes TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000), updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000));
 INSERT INTO users VALUES ('u1','active'),('u2','active');
 INSERT INTO wedding_members VALUES ('m1','w1','u1','active'),('m2','w1','u2','active'),('m3','w2','u3','active');
 INSERT INTO users VALUES ('u3','active');
 `);
	db = drizzle(sqlite, { schema });
});
afterEach(() => sqlite.close());

describe('funding source service', () => {
	it('updates name, ownership and notes of a funding source in the wedding', async () => {
		const id = await createFundingSource(db, ctx, { name: 'Tabungan', ownershipType: 'shared' });
		updateFundingSource(db, ctx, id, {
			name: 'Tabungan Bersama',
			ownershipType: 'individual',
			ownerUserId: 'u2',
			notes: 'dari bonus'
		});
		const row = sqlite
			.prepare(
				'select name, ownership_type, owner_user_id, notes from funding_sources where id = ?'
			)
			.get(id);
		expect(row).toEqual({
			name: 'Tabungan Bersama',
			ownership_type: 'individual',
			owner_user_id: 'u2',
			notes: 'dari bonus'
		});
		expect(
			sqlite
				.prepare("select count(*) as n from activity_logs where action = 'funding_source.updated'")
				.get()
		).toEqual({ n: 1 });
	});

	it('clears the owner when ownership returns to shared', async () => {
		const id = await createFundingSource(db, ctx, {
			name: 'Gaji',
			ownershipType: 'individual',
			ownerUserId: 'u1'
		});
		updateFundingSource(db, ctx, id, { name: 'Gaji', ownershipType: 'shared' });
		expect(
			sqlite
				.prepare('select ownership_type, owner_user_id from funding_sources where id = ?')
				.get(id)
		).toEqual({ ownership_type: 'shared', owner_user_id: null });
	});

	it('rejects an owner who is not an active member of this wedding', async () => {
		const id = await createFundingSource(db, ctx, { name: 'Hadiah', ownershipType: 'shared' });
		expect(() =>
			updateFundingSource(db, ctx, id, {
				name: 'Hadiah',
				ownershipType: 'individual',
				ownerUserId: 'u3'
			})
		).toThrow('INVALID_OWNER');
		expect(
			sqlite.prepare('select ownership_type from funding_sources where id = ?').get(id)
		).toEqual({ ownership_type: 'shared' });
	});

	it('rejects a funding source that belongs to another wedding', async () => {
		const id = await createFundingSource(
			db,
			{ weddingId: 'w2', userId: 'u3' },
			{
				name: 'Lain',
				ownershipType: 'shared'
			}
		);
		expect(() =>
			updateFundingSource(db, ctx, id, { name: 'Bajakan', ownershipType: 'shared' })
		).toThrow('NOT_FOUND');
	});

	it('lists only active sources and drops archived ones', async () => {
		const a = await createFundingSource(db, ctx, { name: 'A', ownershipType: 'shared' });
		const b = await createFundingSource(db, ctx, { name: 'B', ownershipType: 'shared' });
		await archiveFundingSource(db, ctx, b);
		const rows = await listFundingSources(db, 'w1');
		expect(rows.map((r) => r.id)).toEqual([a]);
	});

	it('stores opening balance, rejects negatives, and reports balance after payments', async () => {
		const id = await createFundingSource(db, ctx, {
			name: 'BCA',
			ownershipType: 'shared',
			openingBalanceAmount: 30_000_000
		});
		await expect(
			createFundingSource(db, ctx, {
				name: 'Negatif',
				ownershipType: 'shared',
				openingBalanceAmount: -1
			})
		).rejects.toThrow('INVALID_AMOUNT');
		sqlite
			.prepare(
				"INSERT INTO payments (id, wedding_id, budget_item_id, funding_source_id, amount, paid_at) VALUES ('p1', 'w1', 'bi1', ?, 10000000, unixepoch() * 1000)"
			)
			.run(id);
		const rows = await listFundingSources(db, 'w1');
		expect(rows[0]).toMatchObject({
			id,
			openingBalanceAmount: 30_000_000,
			paidTotal: 10_000_000,
			balance: 20_000_000
		});
	});
});
