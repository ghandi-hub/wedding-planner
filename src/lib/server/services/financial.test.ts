import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from '$lib/server/db/schema';
import { createCategory, listCategories } from './budgets';
import { createPayment } from './payments';

let sqlite: Database.Database;
let db: ReturnType<typeof drizzle<typeof schema>>;

beforeEach(() => {
	sqlite = new Database(':memory:');
	sqlite.exec(`CREATE TABLE budget_categories (
		id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, name TEXT NOT NULL,
		sort_order INTEGER NOT NULL DEFAULT 0, is_archived INTEGER NOT NULL DEFAULT 0,
		created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
		updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
	)`);
	db = drizzle(sqlite, { schema });
});
afterEach(() => sqlite.close());

describe('financial services', () => {
	it('persists new budget categories in wedding order', async () => {
		const id = await createCategory(db, 'w1', 'Food');
		const rows = await listCategories(db, 'w1');
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ id, name: 'Food', sortOrder: 0 });
	});
});
