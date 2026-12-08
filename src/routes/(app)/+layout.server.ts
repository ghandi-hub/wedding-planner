import { redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import type { LayoutServerLoad } from './$types';
import { getDb } from '$lib/server/db/client';
import { users, weddingMembers } from '$lib/server/db/schema';
import { daysUntil } from '$lib/format';

export const load: LayoutServerLoad = async ({ locals, url }) => {
	if (!locals.user) throw redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
	if (!locals.membership || !locals.wedding) {
		// A signed-in user without an active membership has no workspace to show.
		return {
			user: locals.user,
			wedding: null,
			members: [],
			daysLeft: null,
			role: null
		};
	}

	const db = getDb();
	const members = await db
		.select({ id: users.id, displayName: users.displayName, role: weddingMembers.role })
		.from(weddingMembers)
		.innerJoin(users, eq(users.id, weddingMembers.userId))
		.where(
			and(eq(weddingMembers.weddingId, locals.wedding.id), eq(weddingMembers.status, 'active'))
		);

	return {
		user: locals.user,
		wedding: locals.wedding,
		members,
		daysLeft: locals.wedding.weddingDate ? daysUntil(locals.wedding.weddingDate) : null,
		role: locals.membership.role
	};
};
