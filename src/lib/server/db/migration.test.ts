import { describe, expect, it } from 'vitest';
import { createDatabase, runMigrations } from './client';

describe('SQLite migrations', () => {
	it('creates the initial schema in a fresh in-memory database and is repeatable', () => {
		const { sqlite, db } = createDatabase(':memory:');
		try {
			runMigrations(db);
			runMigrations(db);
			expect(
				sqlite
					.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'weddings'")
					.get()
			).toEqual({ name: 'weddings' });
			expect(sqlite.prepare('SELECT count(*) AS n FROM __drizzle_migrations').get()).toEqual({
				n: 3
			});
		} finally {
			sqlite.close();
		}
	});
});
