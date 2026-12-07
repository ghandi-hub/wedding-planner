import { error, redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import type { Db } from '$lib/server/db/client';
import { users, weddingMembers } from '$lib/server/db/schema';

export interface Workspace {
	userId: string;
	weddingId: string;
	role: 'owner' | 'member';
	displayName: string;
}

/**
 * Every workspace route calls this. It re-reads membership from the database on each
 * request, so removing or disabling a member takes effect immediately.
 */
export async function requireWorkspace(
	db: Db,
	locals: App.Locals,
	options: { ownerOnly?: boolean } = {}
): Promise<Workspace> {
	if (!locals.user) throw redirect(303, '/login');
	if (!locals.membership || !locals.wedding) {
		throw redirect(303, '/invite');
	}
	const rows = await db
		.select({ role: weddingMembers.role, status: weddingMembers.status, userStatus: users.status })
		.from(weddingMembers)
		.innerJoin(users, eq(users.id, weddingMembers.userId))
		.where(
			and(
				eq(weddingMembers.userId, locals.user.id),
				eq(weddingMembers.weddingId, locals.wedding.id)
			)
		)
		.limit(1);
	const membership = rows[0];
	if (!membership || membership.status !== 'active' || membership.userStatus !== 'active') {
		throw error(403, 'Akses workspace tidak aktif.');
	}
	if (options.ownerOnly && membership.role !== 'owner') {
		throw error(403, 'Hanya owner yang dapat melakukan tindakan ini.');
	}
	return {
		userId: locals.user.id,
		weddingId: locals.wedding.id,
		role: membership.role,
		displayName: locals.user.displayName
	};
}

/** Validate that a user id belongs to an active member of the given wedding. */
export async function isWeddingMember(db: Db, weddingId: string, userId: string): Promise<boolean> {
	const rows = await db
		.select({ id: weddingMembers.id })
		.from(weddingMembers)
		.innerJoin(users, eq(users.id, weddingMembers.userId))
		.where(
			and(
				eq(weddingMembers.weddingId, weddingId),
				eq(weddingMembers.userId, userId),
				eq(weddingMembers.status, 'active'),
				eq(users.status, 'active')
			)
		)
		.limit(1);
	return rows.length > 0;
}
