import { fail, redirect } from '@sveltejs/kit';
import { and, eq, isNull } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db/client';
import { invitations, users, weddingMembers } from '$lib/server/db/schema';
import { createInvitation, countActiveMembers } from '$lib/server/services/auth-service';
import { inviteSchema, firstError } from '$lib/server/validation/schemas';
import { rateLimit } from '$lib/server/security/rate-limit';

const MAX_MEMBERS = 2;
const SLOT_FULL_ERROR = 'Ruang kerja sudah memiliki dua anggota aktif.';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) throw redirect(303, '/login');
	if (!locals.membership || !locals.wedding) throw redirect(303, '/login');
	if (locals.membership.role !== 'owner') throw redirect(303, '/ringkasan');

	const db = getDb();
	const members = await db
		.select({
			id: users.id,
			email: users.email,
			displayName: users.displayName,
			role: weddingMembers.role,
			joinedAt: weddingMembers.joinedAt
		})
		.from(weddingMembers)
		.innerJoin(users, eq(users.id, weddingMembers.userId))
		.where(
			and(eq(weddingMembers.weddingId, locals.wedding.id), eq(weddingMembers.status, 'active'))
		);

	const pending = await db
		.select({ email: invitations.invitedEmail, expiresAt: invitations.expiresAt })
		.from(invitations)
		.where(
			and(
				eq(invitations.weddingId, locals.wedding.id),
				isNull(invitations.acceptedAt),
				isNull(invitations.revokedAt)
			)
		)
		.limit(1);

	return {
		members,
		pending: pending[0] ?? null,
		slotsLeft: Math.max(MAX_MEMBERS - members.length, 0),
		baseUrl: url.origin
	};
};

export const actions: Actions = {
	default: async ({ request, locals, url, getClientAddress }) => {
		if (!locals.user) return fail(401, { error: 'Belum masuk.' });
		if (!locals.membership || !locals.wedding || locals.membership.role !== 'owner')
			return fail(403, { error: 'Hanya pemilik ruang kerja yang dapat mengundang.' });

		const data = await request.formData();
		const parsed = inviteSchema.safeParse({
			email: data.get('email'),
			expiresInDays: data.get('expiresInDays') ?? 7
		});
		if (!parsed.success) return fail(400, { error: firstError(parsed.error) });

		if (!rateLimit(`page-invite:${await getClientAddress()}`, 10, 15 * 60 * 1000)) {
			return fail(429, { error: 'Terlalu banyak percobaan. Coba lagi nanti.' });
		}

		const db = getDb();
		if ((await countActiveMembers(db, locals.wedding.id)) >= MAX_MEMBERS) {
			return fail(409, { error: SLOT_FULL_ERROR });
		}
		if (parsed.data.email === locals.user.email) {
			return fail(409, { error: 'Email Anda sendiri tidak dapat diundang.' });
		}

		let created: Awaited<ReturnType<typeof createInvitation>>;
		try {
			created = await createInvitation(db, {
				weddingId: locals.wedding.id,
				email: parsed.data.email,
				invitedBy: locals.user.id,
				expiresInDays: parsed.data.expiresInDays === 0 ? null : parsed.data.expiresInDays
			});
		} catch {
			return fail(403, { error: 'Hanya pemilik ruang kerja yang dapat mengundang.' });
		}

		const expiresAt =
			parsed.data.expiresInDays === 0
				? null
				: new Date(Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000).toISOString();

		return {
			ok: true,
			email: parsed.data.email,
			expiresAt,
			inviteUrl: `${url.origin}/invite/${created.token}`
		};
	}
};
