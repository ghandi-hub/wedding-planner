import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { bootstrapOwner, userCount } from '$lib/server/services/auth-service';
import { getDb } from '$lib/server/db/client';
import { createSession, setSessionCookie } from '$lib/server/auth/session';
import { rateLimit } from '$lib/server/security/rate-limit';
import { setupSchema, firstError } from '$lib/server/validation/schemas';
import { env } from '$env/dynamic/private';

const setupToken = () => env.SETUP_TOKEN || env.OWNER_SETUP_TOKEN || null;

export const load: PageServerLoad = async () => {
	const db = getDb();
	if ((await userCount(db)) > 0) throw redirect(303, '/login');
	return { tokenConfigured: Boolean(setupToken()) };
};

export const actions: Actions = {
	default: async ({ request, cookies, getClientAddress }) => {
		const data = await request.formData();
		const expected = setupToken();
		if (!expected) return fail(403, { error: 'Setup tidak tersedia.' });
		if (!rateLimit(`page-setup:${await getClientAddress()}`, 10, 10 * 60 * 1000)) {
			return fail(429, { error: 'Terlalu banyak percobaan. Coba lagi nanti.' });
		}
		const parsed = setupSchema.safeParse({
			token: data.get('token'),
			displayName: data.get('displayName'),
			email: data.get('email'),
			password: data.get('password'),
			partnerName: data.get('partnerName'),
			weddingTitle: data.get('weddingTitle'),
			weddingDate: data.get('weddingDate') || undefined,
			location: data.get('location')
		});
		if (!parsed.success) return fail(400, { error: firstError(parsed.error) });
		if (parsed.data.token !== expected) return fail(403, { error: 'Token setup tidak valid.' });

		const db = getDb();
		if ((await userCount(db)) > 0) return fail(409, { error: 'Setup sudah ditutup.' });
		let created: { userId: string; weddingId: string };
		try {
			created = await bootstrapOwner(db, {
				email: parsed.data.email,
				displayName: parsed.data.displayName,
				password: parsed.data.password,
				weddingTitle: parsed.data.weddingTitle ?? '',
				partnerName: parsed.data.partnerName,
				weddingDate: parsed.data.weddingDate,
				location: parsed.data.location
			});
		} catch {
			return fail(409, { error: 'Setup sudah ditutup.' });
		}
		const { token, expiresAt } = await createSession(
			db,
			created.userId,
			request.headers.get('user-agent')
		);
		setSessionCookie(cookies, token, expiresAt);
		throw redirect(303, '/ringkasan');
	}
};
