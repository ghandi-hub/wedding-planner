import crypto from 'node:crypto';
import { and, count, eq, isNull } from 'drizzle-orm';
import type { Db } from '$lib/server/db/client';
import {
	budgetCategories,
	checklistCategories,
	invitations,
	users,
	weddingMembers,
	weddings
} from '$lib/server/db/schema';
import { hashPassword, verifyPassword } from '$lib/server/auth/password';
import { hashToken, randomToken } from '$lib/server/auth/session';
import { logActivity } from '$lib/server/services/activity';

export const DEFAULT_BUDGET_CATEGORIES = [
	'Venue',
	'Catering',
	'Dekorasi',
	'Fotografi & Videografi',
	'Wedding Organizer',
	'Makeup Artist',
	'Busana',
	'Cincin',
	'Souvenir',
	'Undangan',
	'Transportasi',
	'Akomodasi',
	'Hiburan',
	'Administrasi Pernikahan',
	'Seserahan',
	'Lainnya'
];

export const DEFAULT_CHECKLIST_CATEGORIES = [
	'Dokumen Nikah',
	'Akad / Ceremony',
	'Resepsi',
	'Busana & Fitting',
	'Cincin',
	'Seserahan',
	'Souvenir',
	'Vendor',
	'Persiapan Lain'
];

export async function userCount(db: Db): Promise<number> {
	const rows = await db.select({ value: count() }).from(users);
	return rows[0]?.value ?? 0;
}

/** Owner bootstrap. Runs once: refuses as soon as any user exists. */
export async function bootstrapOwner(
	db: Db,
	input: {
		email: string;
		displayName: string;
		password: string;
		weddingTitle?: string;
		partnerName?: string;
		weddingDate?: Date | null;
		location?: string;
	}
): Promise<{ userId: string; weddingId: string }> {
	const passwordHash = await hashPassword(input.password);
	const userId = crypto.randomUUID();
	const weddingId = crypto.randomUUID();
	const now = new Date();
	const weddingTitle =
		input.weddingTitle?.trim() ||
		(input.partnerName ? `${input.displayName} & ${input.partnerName}` : 'Pernikahan Kami');

	db.transaction((tx) => {
		const existing = tx.select({ value: count() }).from(users).all()[0]?.value ?? 0;
		if (existing > 0) {
			throw new Error('SETUP_CLOSED');
		}
		tx.insert(users)
			.values({
				id: userId,
				email: input.email.toLowerCase(),
				displayName: input.displayName,
				passwordHash
			})
			.run();
		tx.insert(weddings)
			.values({
				id: weddingId,
				title: weddingTitle,
				partnerOneName: input.displayName,
				partnerTwoName: input.partnerName?.trim() || null,
				weddingDate: input.weddingDate ?? null,
				location: input.location?.trim() || null,
				createdBy: userId
			})
			.run();
		tx.insert(weddingMembers)
			.values({
				id: crypto.randomUUID(),
				weddingId,
				userId,
				role: 'owner',
				status: 'active',
				joinedAt: now
			})
			.run();
		tx.insert(budgetCategories)
			.values(
				DEFAULT_BUDGET_CATEGORIES.map((name, index) => ({
					id: crypto.randomUUID(),
					weddingId,
					name,
					sortOrder: index
				}))
			)
			.run();
		tx.insert(checklistCategories)
			.values(
				DEFAULT_CHECKLIST_CATEGORIES.map((name, index) => ({
					id: crypto.randomUUID(),
					weddingId,
					name,
					sortOrder: index
				}))
			)
			.run();
	});

	return { userId, weddingId };
}

export async function findUserByEmail(db: Db, email: string) {
	const rows = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
	return rows[0] ?? null;
}

export async function authenticate(
	db: Db,
	email: string,
	password: string
): Promise<{ id: string; email: string; displayName: string } | null> {
	const user = await findUserByEmail(db, email);
	// Always run a hash comparison so timing does not reveal whether the email exists.
	const hash =
		user?.passwordHash ??
		'$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmE';
	const ok = await verifyPassword(hash, password);
	if (!user || !ok || user.status !== 'active') return null;
	const updated = await db
		.update(users)
		.set({ lastLoginAt: new Date() })
		.where(and(eq(users.id, user.id), eq(users.status, 'active'), eq(users.passwordHash, hash)))
		.returning({ id: users.id, email: users.email, displayName: users.displayName });
	return updated[0] ?? null;
}

export async function createInvitation(
	db: Db,
	input: { weddingId: string; email: string; invitedBy: string; expiresInDays: number | null }
): Promise<{ token: string; invitationId: string }> {
	const token = randomToken();
	const invitationId = crypto.randomUUID();
	// `null` means the link never expires; the owner chooses this in the UI.
	const expiresAt =
		input.expiresInDays === null
			? null
			: new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000);

	db.transaction((tx) => {
		const owner = tx
			.select({ id: weddingMembers.id })
			.from(weddingMembers)
			.innerJoin(users, eq(users.id, weddingMembers.userId))
			.where(
				and(
					eq(weddingMembers.weddingId, input.weddingId),
					eq(weddingMembers.userId, input.invitedBy),
					eq(weddingMembers.role, 'owner'),
					eq(weddingMembers.status, 'active'),
					eq(users.status, 'active')
				)
			)
			.all()[0];
		if (!owner) throw new Error('FORBIDDEN');
		// One open invitation at a time keeps the flow simple and auditable.
		tx.update(invitations)
			.set({ revokedAt: new Date() })
			.where(
				and(
					eq(invitations.weddingId, input.weddingId),
					isNull(invitations.acceptedAt),
					isNull(invitations.revokedAt)
				)
			)
			.run();
		tx.insert(invitations)
			.values({
				id: invitationId,
				weddingId: input.weddingId,
				invitedEmail: input.email.toLowerCase(),
				tokenHash: hashToken(token),
				role: 'member',
				expiresAt,
				invitedBy: input.invitedBy
			})
			.run();
	});

	return { token, invitationId };
}

export type InvitationLookup =
	| {
			ok: true;
			invitation: { id: string; weddingId: string; email: string; expiresAt: Date | null };
	  }
	| { ok: false; reason: 'not_found' | 'expired' | 'accepted' | 'revoked' | 'full' };

export async function lookupInvitation(db: Db, token: string): Promise<InvitationLookup> {
	const rows = await db
		.select()
		.from(invitations)
		.where(eq(invitations.tokenHash, hashToken(token)))
		.limit(1);
	const invitation = rows[0];
	if (!invitation) return { ok: false, reason: 'not_found' };
	if (invitation.revokedAt) return { ok: false, reason: 'revoked' };
	if (invitation.acceptedAt) return { ok: false, reason: 'accepted' };
	if (invitation.expiresAt && invitation.expiresAt.getTime() <= Date.now())
		return { ok: false, reason: 'expired' };

	const members = await db
		.select({ value: count() })
		.from(weddingMembers)
		.where(
			and(eq(weddingMembers.weddingId, invitation.weddingId), eq(weddingMembers.status, 'active'))
		);
	if ((members[0]?.value ?? 0) >= 2) return { ok: false, reason: 'full' };

	return {
		ok: true,
		invitation: {
			id: invitation.id,
			weddingId: invitation.weddingId,
			email: invitation.invitedEmail,
			expiresAt: invitation.expiresAt
		}
	};
}

const INVITE_ERRORS: Record<string, string> = {
	not_found: 'Undangan tidak ditemukan.',
	expired: 'Undangan sudah kedaluwarsa. Minta tautan baru dari owner.',
	accepted: 'Undangan ini sudah digunakan.',
	revoked: 'Undangan sudah dicabut.',
	full: 'Workspace sudah memiliki dua anggota aktif.'
};

export function invitationErrorMessage(reason: string): string {
	return INVITE_ERRORS[reason] ?? 'Undangan tidak valid.';
}

export async function acceptInvitation(
	db: Db,
	input: { token: string; displayName: string; password: string }
): Promise<{ userId: string; weddingId: string } | { error: string }> {
	const lookup = await lookupInvitation(db, input.token);
	if (!lookup.ok) return { error: invitationErrorMessage(lookup.reason) };
	const invitation = lookup.invitation;

	const existing = await findUserByEmail(db, invitation.email);
	if (existing) {
		return { error: 'Email undangan sudah memiliki akun. Masuk dengan akun tersebut.' };
	}

	const passwordHash = await hashPassword(input.password);
	const userId = crypto.randomUUID();
	const now = new Date();

	try {
		db.transaction((tx) => {
			const fresh = tx.select().from(invitations).where(eq(invitations.id, invitation.id)).all()[0];
			if (
				!fresh ||
				fresh.acceptedAt ||
				fresh.revokedAt ||
				(fresh.expiresAt && fresh.expiresAt.getTime() <= Date.now())
			)
				throw new Error('INVITE_RACE');
			const activeMembers =
				tx
					.select({ value: count() })
					.from(weddingMembers)
					.where(
						and(eq(weddingMembers.weddingId, fresh.weddingId), eq(weddingMembers.status, 'active'))
					)
					.all()[0]?.value ?? 0;
			if (activeMembers >= 2) throw new Error('WORKSPACE_FULL');

			tx.insert(users)
				.values({
					id: userId,
					email: invitation.email,
					displayName: input.displayName,
					passwordHash
				})
				.run();
			tx.insert(weddingMembers)
				.values({
					id: crypto.randomUUID(),
					weddingId: invitation.weddingId,
					userId,
					role: 'member',
					status: 'active',
					joinedAt: now
				})
				.run();
			tx.update(invitations)
				.set({ acceptedAt: now })
				.where(eq(invitations.id, invitation.id))
				.run();
			logActivity(tx, {
				weddingId: invitation.weddingId,
				actorUserId: userId,
				action: 'invitation.accepted',
				entityType: 'invitation',
				entityId: invitation.id,
				summary: `${input.displayName} bergabung ke workspace.`
			});
		});
	} catch {
		return { error: 'Undangan tidak dapat dipakai lagi. Minta tautan baru dari owner.' };
	}

	return { userId, weddingId: invitation.weddingId };
}

export async function createUserDirectly(
	db: Db,
	input: { email: string; displayName: string; password: string }
): Promise<string> {
	const userId = crypto.randomUUID();
	const passwordHash = await hashPassword(input.password);
	await db.insert(users).values({
		id: userId,
		email: input.email.toLowerCase(),
		displayName: input.displayName,
		passwordHash
	});
	return userId;
}

export async function countActiveMembers(db: Db, weddingId: string): Promise<number> {
	const rows = await db
		.select({ value: count() })
		.from(weddingMembers)
		.where(and(eq(weddingMembers.weddingId, weddingId), eq(weddingMembers.status, 'active')));
	return rows[0]?.value ?? 0;
}

export function normalizeEmail(value: string): string {
	return value.trim().toLowerCase();
}
