import { afterEach, beforeEach, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './db/schema';
import { isWeddingMember, requireWorkspace } from './authz';

let sqlite: Database.Database;
let db: ReturnType<typeof drizzle<typeof schema>>;
const locals = {
	user: { id: 'u1', email: 'x@example.com', displayName: 'X' },
	membership: { id: 'm1', weddingId: 'w1', userId: 'u1', role: 'owner', status: 'active' },
	wedding: { id: 'w1' },
	sessionId: 's'
} as unknown as App.Locals;

beforeEach(() => {
	sqlite = new Database(':memory:');
	sqlite.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, display_name TEXT, password_hash TEXT, status TEXT, last_login_at INTEGER, created_at INTEGER, updated_at INTEGER);
 CREATE TABLE wedding_members (id TEXT PRIMARY KEY, wedding_id TEXT, user_id TEXT, role TEXT, status TEXT, joined_at INTEGER, created_at INTEGER);
 INSERT INTO users (id,status) VALUES ('u1','active');
 INSERT INTO wedding_members (id,wedding_id,user_id,role,status) VALUES ('m1','w1','u1','owner','removed');`);
	db = drizzle(sqlite, { schema });
});
afterEach(() => sqlite.close());

it('does not consider a disabled user an active workspace member', async () => {
	sqlite.exec("UPDATE wedding_members SET status = 'active'; UPDATE users SET status = 'disabled'");
	expect(await isWeddingMember(db, 'w1', 'u1')).toBe(false);
});

it('rejects a removed member even when request locals are stale', async () => {
	await expect(requireWorkspace(db, locals)).rejects.toMatchObject({ status: 403 });
});
