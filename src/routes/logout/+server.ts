import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDb } from '$lib/server/db/client';
import { revokeSession, clearSessionCookie } from '$lib/server/auth/session';

export const POST: RequestHandler = async ({ locals, cookies }) => {
	if (locals.sessionId) await revokeSession(getDb(), locals.sessionId);
	clearSessionCookie(cookies);
	throw redirect(303, '/login');
};
