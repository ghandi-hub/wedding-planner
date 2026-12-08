import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db/client';
import { weddings } from '$lib/server/db/schema';
import {
	acceptInvitation,
	invitationErrorMessage,
	lookupInvitation
} from '$lib/server/services/auth-service';
import { acceptInviteSchema, firstError } from '$lib/server/validation/schemas';
import { createSession, setSessionCookie } from '$lib/server/auth/session';
import { rateLimit } from '$lib/server/security/rate-limit';

export const load: PageServerLoad = async ({ params, locals }) => {
	const db = getDb();
	const lookup = await lookupInvitation(db, params.token);
	if (!lookup.ok) {
		return {
			valid: false,
			error: locals.user
				? `${invitationErrorMessage(lookup.reason)} Anda sudah masuk sebagai ${locals.user.displayName}.`
				: invitationErrorMessage(lookup.reason),
			email: null,
			expiresAt: null,
			weddingTitle: null
		};
	}

	const wedding = await db
		.select({ title: weddings.title })
		.from(weddings)
		.where(eq(weddings.id, lookup.invitation.weddingId))
		.limit(1);

	return {
		valid: true,
		error: null,
		email: lookup.invitation.email,
		expiresAt: lookup.invitation.expiresAt ? lookup.invitation.expiresAt.toISOString() : null,
		weddingTitle: wedding[0]?.title ?? 'Ruang kerja pernikahan'
	};
};

export const actions: Actions = {
	default: async ({ request, params, cookies, getClientAddress }) => {
		const db = getDb();
		const lookup = await lookupInvitation(db, params.token);
		if (!lookup.ok) {
			return fail(400, { error: invitationErrorMessage(lookup.reason), displayName: null });
		}

		if (!rateLimit(`page-invite-accept:${await getClientAddress()}`, 10, 15 * 60 * 1000)) {
			return fail(429, { error: 'Terlalu banyak percobaan. Coba lagi nanti.', displayName: null });
		}

		const data = await request.formData();
		const displayName = String(data.get('displayName') ?? '');
		const parsed = acceptInviteSchema.safeParse({
			displayName,
			password: data.get('password')
		});
		if (!parsed.success) return fail(400, { error: firstError(parsed.error), displayName });

		const confirmation = String(data.get('confirmPassword') ?? '');
		if (confirmation !== parsed.data.password) {
			return fail(400, { error: 'Konfirmasi kata sandi tidak cocok.', displayName });
		}

		const result = await acceptInvitation(db, {
			token: params.token,
			displayName: parsed.data.displayName,
			password: parsed.data.password
		});
		if ('error' in result) return fail(400, { error: result.error, displayName });

		const { token, expiresAt } = await createSession(
			db,
			result.userId,
			request.headers.get('user-agent')
		);
		setSessionCookie(cookies, token, expiresAt);
		throw redirect(303, '/ringkasan');
	}
};
