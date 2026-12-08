import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from '../db/schema';
import { hashToken } from '../auth/session';
import { hashPassword, verifyPassword } from '../auth/password';
import { acceptInvitation, authenticate, createInvitation, lookupInvitation } from './auth-service';

vi.mock('../auth/password', () => ({ hashPassword: vi.fn(), verifyPassword: vi.fn() }));
let sqlite: Database.Database;
let db: ReturnType<typeof drizzle<typeof schema>>;
beforeEach(() => {
	sqlite = new Database(':memory:');
	sqlite.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL, password_hash TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', last_login_at INTEGER, created_at INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE wedding_members (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL, status TEXT NOT NULL, joined_at INTEGER, created_at INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE invitations (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, invited_email TEXT NOT NULL, token_hash TEXT NOT NULL, role TEXT NOT NULL, expires_at INTEGER, accepted_at INTEGER, revoked_at INTEGER, invited_by TEXT, created_at INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE activity_logs (id TEXT PRIMARY KEY, wedding_id TEXT NOT NULL, actor_user_id TEXT, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, summary TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT 0);
 INSERT INTO wedding_members (id,wedding_id,user_id,role,status) VALUES ('m1','w1','owner','owner','active');`);
	sqlite
		.prepare(
			'INSERT INTO invitations (id,wedding_id,invited_email,token_hash,role,expires_at) VALUES (?,?,?,?,?,?)'
		)
		.run('i1', 'w1', 'partner@example.com', hashToken('token'), 'member', Date.now() + 60000);
	db = drizzle(sqlite, { schema });
	vi.mocked(hashPassword).mockReset();
});
afterEach(() => sqlite.close());

it('rejects login if account is disabled during password verification', async () => {
	sqlite.exec(
		"INSERT INTO users (id,email,display_name,password_hash) VALUES ('u1','user@example.com','User','hash')"
	);
	vi.mocked(verifyPassword).mockImplementation(async () => {
		sqlite.exec("UPDATE users SET status = 'disabled' WHERE id = 'u1'");
		return true;
	});
	expect(await authenticate(db, 'user@example.com', 'password')).toBeNull();
	expect(sqlite.prepare("SELECT last_login_at FROM users WHERE id = 'u1'").get()).toEqual({
		last_login_at: null
	});
});

it('rejects login if password hash changes during verification', async () => {
	sqlite.exec(
		"INSERT INTO users (id,email,display_name,password_hash) VALUES ('u1','user@example.com','User','hash')"
	);
	vi.mocked(verifyPassword).mockImplementation(async () => {
		sqlite.exec("UPDATE users SET password_hash = 'replacement' WHERE id = 'u1'");
		return true;
	});
	expect(await authenticate(db, 'user@example.com', 'password')).toBeNull();
});

it('rejects invitation creation by a non-owner without revoking existing invitations', async () => {
	await expect(
		createInvitation(db, {
			weddingId: 'w1',
			invitedBy: 'attacker',
			email: 'attacker@example.com',
			expiresInDays: 1
		})
	).rejects.toThrow();
	expect(sqlite.prepare('SELECT revoked_at FROM invitations WHERE id = ?').get('i1')).toEqual({
		revoked_at: null
	});
});

it('creates an invitation without expiry that can still be accepted', async () => {
	vi.mocked(hashPassword).mockResolvedValue('hash');
	sqlite.exec(
		"INSERT INTO users (id,email,display_name,password_hash) VALUES ('owner','owner@example.com','Owner','hash')"
	);
	const { token } = await createInvitation(db, {
		weddingId: 'w1',
		invitedBy: 'owner',
		email: 'forever@example.com',
		expiresInDays: null
	});
	expect(
		sqlite
			.prepare("SELECT expires_at FROM invitations WHERE invited_email = 'forever@example.com'")
			.get()
	).toEqual({ expires_at: null });

	const lookup = await lookupInvitation(db, token);
	expect(lookup.ok).toBe(true);
	if (lookup.ok) expect(lookup.invitation.expiresAt).toBeNull();

	const result = await acceptInvitation(db, {
		token,
		displayName: 'Partner',
		password: 'password123'
	});
	expect(result).toEqual({ userId: expect.any(String), weddingId: 'w1' });
});

it('rejects acceptance if invitation expires during password hashing', async () => {
	vi.mocked(hashPassword).mockImplementation(async () => {
		sqlite.exec('UPDATE invitations SET expires_at = 1');
		return 'hash';
	});
	const result = await acceptInvitation(db, {
		token: 'token',
		displayName: 'Partner',
		password: 'password'
	});
	expect(result).toHaveProperty('error');
	expect(sqlite.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 0 });
});

it('rejects acceptance if another member fills the workspace during password hashing', async () => {
	vi.mocked(hashPassword).mockImplementation(async () => {
		sqlite.exec(
			"INSERT INTO wedding_members (id,wedding_id,user_id,role,status) VALUES ('m2','w1','other','member','active')"
		);
		return 'hash';
	});
	const result = await acceptInvitation(db, {
		token: 'token',
		displayName: 'Partner',
		password: 'password'
	});
	expect(result).toHaveProperty('error');
	expect(sqlite.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 0 });
});
