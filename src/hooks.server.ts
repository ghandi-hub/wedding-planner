import type { Handle, ServerInit } from '@sveltejs/kit';
import { building } from '$app/environment';
import { SESSION_COOKIE, resolveSession } from '$lib/server/auth/session';
import { getDb, runMigrations } from '$lib/server/db/client';
import { isProduction } from '$lib/server/env';

export const init: ServerInit = async () => {
	if (building) return;
	runMigrations(getDb());
};

export const handle: Handle = async ({ event, resolve }) => {
	const db = getDb();
	const token = event.cookies.get(SESSION_COOKIE);
	const ctx = token ? await resolveSession(db, token) : null;

	event.locals.user = ctx?.user ?? null;
	event.locals.membership = ctx?.membership ?? null;
	event.locals.wedding = ctx?.wedding ?? null;
	event.locals.sessionId = ctx?.sessionId ?? null;

	// A cookie that no longer resolves is stale: clear it so the browser stops sending it.
	if (token && !ctx) {
		event.cookies.delete(SESSION_COOKIE, { path: '/' });
	}

	const response = await resolve(event);

	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Referrer-Policy', 'same-origin');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
	if (isProduction()) {
		response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	}
	return response;
};
