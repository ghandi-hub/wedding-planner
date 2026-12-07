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

	// API errors must be JSON: SvelteKit renders an HTML error page otherwise, and a
	// JSON client has no way to read it.
	if (event.url.pathname.startsWith('/api/') && response.status >= 400) {
		const type = response.headers.get('content-type') ?? '';
		if (type.includes('text/html')) {
			const jsonError = new Response(JSON.stringify({ error: 'Terjadi kesalahan pada server.' }), {
				status: response.status,
				headers: { 'Content-Type': 'application/json' }
			});
			for (const header of securityHeaders()) jsonError.headers.set(header[0], header[1]);
			return jsonError;
		}
	}

	for (const [name, value] of securityHeaders()) response.headers.set(name, value);
	return response;
};

function securityHeaders(): [string, string][] {
	const headers: [string, string][] = [
		['X-Content-Type-Options', 'nosniff'],
		['X-Frame-Options', 'DENY'],
		['Referrer-Policy', 'same-origin'],
		['Permissions-Policy', 'camera=(), microphone=(), geolocation=()'],
		['Cross-Origin-Opener-Policy', 'same-origin']
	];
	if (isProduction())
		headers.push(['Strict-Transport-Security', 'max-age=31536000; includeSubDomains']);
	return headers;
}
