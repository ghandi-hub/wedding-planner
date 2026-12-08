import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from '../db/schema';
import { updateWeddingDetails } from './weddings';

let sqlite: Database.Database;
let db: ReturnType<typeof drizzle<typeof schema>>;
const ctx = { weddingId: 'w1', userId: 'u1' };

beforeEach(() => {
	sqlite = new Database(':memory:');
	sqlite.exec(`
 CREATE TABLE users (id TEXT PRIMARY KEY, status TEXT NOT NULL);
 CREATE TABLE weddings (
   id TEXT PRIMARY KEY, title TEXT NOT NULL, partner_one_name TEXT, partner_two_name TEXT,
   wedding_date INTEGER, timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta', location TEXT,
   created_by TEXT, created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
   updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
 );
 CREATE TABLE activity_logs (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, actor_user_id TEXT,
  action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, summary TEXT NOT NULL, created_at INTEGER DEFAULT 0);
 INSERT INTO users VALUES ('u1','active');
 INSERT INTO weddings (id, title, wedding_date, location) VALUES ('w1', 'Pernikahan Lama', 1700000000000, 'Bandung');
`);
	db = drizzle(sqlite, { schema });
});
afterEach(() => sqlite.close());

describe('wedding details service', () => {
	it('updates title, date and location, and logs the change', () => {
		const newDate = new Date('2027-05-20T00:00:00Z');
		updateWeddingDetails(db, ctx, {
			title: 'Pernikahan Baru',
			weddingDate: newDate,
			location: 'Jakarta'
		});
		const row = sqlite
			.prepare('select title, wedding_date, location from weddings where id = ?')
			.get('w1');
		expect(row).toEqual({
			title: 'Pernikahan Baru',
			wedding_date: newDate.getTime(),
			location: 'Jakarta'
		});
		expect(
			sqlite
				.prepare("select count(*) as n from activity_logs where action = 'wedding.updated'")
				.get()
		).toEqual({ n: 1 });
	});

	it('clears the date when null is passed and rejects an empty title', () => {
		updateWeddingDetails(db, ctx, { weddingDate: null });
		expect(sqlite.prepare('select wedding_date from weddings where id = ?').get('w1')).toEqual({
			wedding_date: null
		});
		expect(() => updateWeddingDetails(db, ctx, { title: '   ' })).toThrow('INVALID_TITLE');
	});
});
