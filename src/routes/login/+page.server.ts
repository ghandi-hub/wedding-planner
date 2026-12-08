import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { authenticate, userCount } from '$lib/server/services/auth-service';
import { getDb } from '$lib/server/db/client';
import { setSessionCookie, createSession } from '$lib/server/auth/session';
import { rateLimit } from '$lib/server/security/rate-limit';
import { loginSchema } from '$lib/server/validation/schemas';

export const load: PageServerLoad = async ({ locals }) => {
	if (locals.user) throw redirect(303, '/ringkasan');
	const db = getDb();
	if ((await userCount(db)) === 0) throw redirect(303, '/setup');
	return {};
};

export const actions: Actions = {
	default: async ({ request, cookies, getClientAddress }) => {
		const data = await request.formData();
		const parsed = loginSchema.safeParse({
			email: data.get('email'),
			password: data.get('password')
		});
		if (!parsed.success) {
			return fail(400, { error: 'Email atau kata sandi salah.', email: data.get('email') });
		}
		if (!rateLimit(`page-login:${await getClientAddress()}`, 10, 15 * 60 * 1000)) {
			return fail(429, { error: 'Terlalu banyak percobaan masuk. Coba lagi nanti.' });
		}
		const db = getDb();
		const user = await authenticate(db, parsed.data.email, parsed.data.password);
		if (!user)
			return fail(401, { error: 'Email atau kata sandi salah.', email: parsed.data.email });
		const { token, expiresAt } = await createSession(
			db,
			user.id,
			request.headers.get('user-agent')
		);
		setSessionCookie(cookies, token, expiresAt);
		throw redirect(303, '/ringkasan');
	}
};
