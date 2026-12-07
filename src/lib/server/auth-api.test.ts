import { afterEach, beforeEach, expect, it } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { createDatabase, runMigrations } from './db/client';
import { resolveSession, SESSION_COOKIE } from './auth/session';

let connection: ReturnType<typeof createDatabase>;
let savedCookies: Map<string, { value: string; options: Record<string, unknown> }>;
beforeEach(() => {
	connection = createDatabase(':memory:');
	runMigrations(connection.db);
	savedCookies = new Map();
});
afterEach(() => connection.sqlite.close());

function event(
	path: string,
	data: unknown,
	options: { token?: string; origin?: string; type?: string; method?: string; ip?: string } = {}
): RequestEvent {
	const url = new URL(path, 'https://planner.example');
	return {
		url,
		request: new Request(url, {
			method: options.method ?? 'POST',
			headers: {
				origin: options.origin ?? url.origin,
				'content-type': options.type ?? 'application/json'
			},
			body: options.method === 'GET' ? undefined : JSON.stringify(data)
		}),
		cookies: {
			get: () => options.token,
			set: (name: string, value: string, cookieOptions: Record<string, unknown>) =>
				savedCookies.set(name, { value, options: cookieOptions })
		},
		getClientAddress: () => options.ip ?? crypto.randomUUID(),
		locals: { user: null, membership: null, wedding: null, sessionId: null }
	} as unknown as RequestEvent;
}

const owner = {
	token: 'secret',
	email: 'OWNER@example.com',
	displayName: 'Owner',
	password: 'validPassword123'
};

it('bootstraps owner with a protected session cookie and hashed database token', async () => {
	const module = await import('./auth-api').catch(() => null);
	expect(module?.createAuthApi).toBeTypeOf('function');
	if (!module) return;
	const api = module.createAuthApi({ db: () => connection.db, setupToken: () => 'secret' });
	const response = await api.setup(event('/api/auth/setup', owner));
	expect(response.status).toBe(201);
	const cookie = savedCookies.get(SESSION_COOKIE)!;
	expect(cookie.options).toMatchObject({ path: '/', httpOnly: true, sameSite: 'lax' });
	const session = await resolveSession(connection.db, cookie.value);
	expect(session?.user.email).toBe('owner@example.com');
	expect(session?.membership?.role).toBe('owner');
	expect(JSON.stringify(await response.json())).not.toContain(cookie.value);
	expect(connection.sqlite.prepare('SELECT id FROM sessions').get()).not.toEqual({
		id: cookie.value
	});
});

it('exposes the JSON setup endpoint', async () => {
	const route = await import('../../routes/api/auth/setup/+server').catch(() => null);
	expect(route?.POST).toBeTypeOf('function');
});

it('exports every backend-only JSON endpoint', async () => {
	const routes: Record<string, Record<string, unknown> | null> = {
		'auth/setup': await import('../../routes/api/auth/setup/+server').catch(() => null),
		'auth/login': await import('../../routes/api/auth/login/+server').catch(() => null),
		'auth/logout': await import('../../routes/api/auth/logout/+server').catch(() => null),
		'auth/me': await import('../../routes/api/auth/me/+server').catch(() => null),
		invitations: await import('../../routes/api/invitations/+server').catch(() => null),
		'invitations/accept': await import('../../routes/api/invitations/accept/+server').catch(
			() => null
		)
	};
	const expected: [string, string][] = [
		['auth/setup', 'POST'],
		['auth/login', 'POST'],
		['auth/logout', 'POST'],
		['auth/me', 'GET'],
		['invitations', 'POST'],
		['invitations/accept', 'POST']
	];
	for (const [path, method] of expected) {
		expect(routes[path]?.[method], path).toBeTypeOf('function');
	}
});

async function freshApi(setupToken: string | null = 'secret') {
	const module = await import('./auth-api');
	return module.createAuthApi({ db: () => connection.db, setupToken: () => setupToken });
}

it('disables setup when SETUP_TOKEN is absent and rejects a wrong token', async () => {
	const api = await freshApi(null);
	expect((await api.setup(event('/api/auth/setup', owner))).status).toBe(403);
	const secured = await freshApi('secret');
	expect((await secured.setup(event('/api/auth/setup', { ...owner, token: 'wrong' }))).status).toBe(
		403
	);
	expect(connection.sqlite.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 0 });
});

it('closes setup once an owner exists', async () => {
	const api = await freshApi();
	expect((await api.setup(event('/api/auth/setup', owner))).status).toBe(201);
	const second = await api.setup(
		event('/api/auth/setup', { ...owner, email: 'second@example.com', token: 'secret' })
	);
	expect(second.status).toBe(409);
	expect(connection.sqlite.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 1 });
});

it('rejects non-JSON and cross-origin bootstrap attempts', async () => {
	const api = await freshApi();
	const form = await api.setup(event('/api/auth/setup', owner, { type: 'text/plain' }));
	expect(form.status).toBe(415);
	const cross = await api.setup(
		event('/api/auth/setup', owner, { origin: 'https://evil.example' })
	);
	expect(cross.status).toBe(403);
});

it('returns one generic error for an unknown email and for a wrong password', async () => {
	const api = await freshApi();
	await api.setup(event('/api/auth/setup', owner));
	const unknown = await api.login(
		event('/api/auth/login', { email: 'nobody@example.com', password: 'validPassword123' })
	);
	const wrong = await api.login(
		event('/api/auth/login', { email: 'owner@example.com', password: 'wrongPassword123' })
	);
	expect(unknown.status).toBe(401);
	expect(wrong.status).toBe(401);
	expect(await unknown.json()).toEqual({ error: 'Email atau kata sandi salah.' });
	expect(await wrong.json()).toEqual({ error: 'Email atau kata sandi salah.' });
});

it('rate limits repeated failed logins from one address', async () => {
	const api = await freshApi();
	await api.setup(event('/api/auth/setup', owner));
	const attempt = () =>
		api.login(
			event(
				'/api/auth/login',
				{ email: 'owner@example.com', password: 'wrongPassword123' },
				{ ip: '10.0.0.9' }
			)
		);
	let last = 0;
	for (let i = 0; i < 12; i += 1) last = (await attempt()).status;
	expect(last).toBe(429);
});

it('logs in, reports the session, then logs out and revokes it', async () => {
	const api = await freshApi();
	await api.setup(event('/api/auth/setup', owner));
	const login = await api.login(
		event('/api/auth/login', { email: 'owner@example.com', password: 'validPassword123' })
	);
	expect(login.status).toBe(200);
	const token = savedCookies.get(SESSION_COOKIE)!.value;
	const session = await resolveSession(connection.db, token);
	expect(session?.user.email).toBe('owner@example.com');
	const meEvent = event('/api/auth/me', null, { method: 'GET', token });
	meEvent.locals = {
		user: session!.user,
		membership: session!.membership,
		wedding: session!.wedding,
		sessionId: session!.sessionId
	};
	const me = await api.me(meEvent);
	expect(me.status).toBe(200);
	expect((await me.json()).role).toBe('owner');
	const out = await api.logout(meEvent);
	expect(out.status).toBe(200);
	expect(await resolveSession(connection.db, token)).toBeNull();
	expect(savedCookies.get(SESSION_COOKIE)!.options.maxAge).toBe(0);
	expect((await api.me(event('/api/auth/me', null, { method: 'GET' }))).status).toBe(401);
});

async function signedEvent(path: string, data: unknown) {
	const token = savedCookies.get(SESSION_COOKIE)!.value;
	const session = await resolveSession(connection.db, token);
	const request = event(path, data, { token });
	request.locals = {
		user: session!.user,
		membership: session!.membership,
		wedding: session!.wedding,
		sessionId: session!.sessionId
	};
	return request;
}

it('creates an invitation as owner and rejects a member', async () => {
	const api = await freshApi();
	await api.setup(event('/api/auth/setup', owner));
	const invite = await api.invite(
		await signedEvent('/api/invitations', { email: 'partner@example.com' })
	);
	expect(invite.status).toBe(201);
	const body = await invite.json();
	expect(body.token).toBeTypeOf('string');
	const memberEvent = await signedEvent('/api/invitations', { email: 'x@example.com' });
	connection.sqlite.exec("UPDATE wedding_members SET role = 'member'");
	memberEvent.locals = {
		...memberEvent.locals,
		membership: { id: 'm', role: 'member', status: 'active' }
	};
	const denied = await api.invite(memberEvent);
	expect(denied.status).toBe(403);
	expect(await denied.json()).toHaveProperty('error');
});

it('rejects a weak password at setup before creating any account', async () => {
	const api = await freshApi();
	const response = await api.setup(event('/api/auth/setup', { ...owner, password: 'short' }));
	expect(response.status).toBe(400);
	expect(await response.json()).toHaveProperty('error');
	expect(connection.sqlite.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 0 });
});

it('refuses a third member once the workspace is full', async () => {
	const api = await freshApi();
	await api.setup(event('/api/auth/setup', owner));
	const ownerToken = savedCookies.get(SESSION_COOKIE)!.value;
	const invite = await api.invite(
		await signedEvent('/api/invitations', { email: 'partner@example.com' })
	);
	const { token } = await invite.json();
	await api.acceptInvite(
		event('/api/invitations/accept', { token, displayName: 'Partner', password: 'partnerPass123' })
	);
	const ownerSession = await resolveSession(connection.db, ownerToken);
	const again = event('/api/invitations', { email: 'third@example.com' }, { token: ownerToken });
	again.locals = {
		user: ownerSession!.user,
		membership: ownerSession!.membership,
		wedding: ownerSession!.wedding,
		sessionId: ownerSession!.sessionId
	};
	const refused = await api.invite(again);
	expect(refused.status).toBe(409);
});

it('accepts a valid invitation, signing the partner in', async () => {
	const api = await freshApi();
	await api.setup(event('/api/auth/setup', owner));
	const invite = await api.invite(
		await signedEvent('/api/invitations', { email: 'partner@example.com' })
	);
	const { token } = await invite.json();
	const accept = await api.acceptInvite(
		event('/api/invitations/accept', { token, displayName: 'Partner', password: 'partnerPass123' })
	);
	expect(accept.status).toBe(201);
	const session = await resolveSession(connection.db, savedCookies.get(SESSION_COOKIE)!.value);
	expect(session?.membership?.role).toBe('member');
	expect(session?.user.email).toBe('partner@example.com');
	const second = await api.acceptInvite(
		event('/api/invitations/accept', { token, displayName: 'Other', password: 'otherPass1234' })
	);
	expect(second.status).not.toBe(201);
});
