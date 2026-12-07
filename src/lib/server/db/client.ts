import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'node:path';
import { databasePath, ensureDir } from '$lib/server/env';
import * as schema from './schema';

export type Db = BetterSQLite3Database<typeof schema>;

let singleton: { sqlite: Database.Database; db: Db } | null = null;

/** Apply the pragmas every connection needs. Exported so tests can reuse it. */
export function applyPragmas(sqlite: Database.Database): void {
	sqlite.pragma('foreign_keys = ON');
	sqlite.pragma('journal_mode = WAL');
	sqlite.pragma('busy_timeout = 5000');
	// NORMAL keeps durability of a committed txn against app crashes; only an OS/power
	// crash can lose the last transaction. Acceptable for a two-user planning app.
	// Set SQLITE_SYNCHRONOUS=FULL for stricter durability.
	sqlite.pragma(`synchronous = ${process.env.SQLITE_SYNCHRONOUS === 'FULL' ? 'FULL' : 'NORMAL'}`);
	sqlite.pragma('trusted_schema = OFF');
}

export function createDatabase(file: string): { sqlite: Database.Database; db: Db } {
	if (file !== ':memory:') ensureDir(path.dirname(file));
	const sqlite = new Database(file);
	applyPragmas(sqlite);
	return { sqlite, db: drizzle(sqlite, { schema }) };
}

export function getDb(): Db {
	return getConnection().db;
}

export function getSqlite(): Database.Database {
	return getConnection().sqlite;
}

function getConnection() {
	if (!singleton) {
		singleton = createDatabase(databasePath());
	}
	return singleton;
}

export function runMigrations(db: Db): void {
	migrate(db, { migrationsFolder: path.resolve(process.cwd(), 'drizzle') });
}

export function closeDatabase(): void {
	singleton?.sqlite.close();
	singleton = null;
}

export { schema };
