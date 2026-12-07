import { and, eq, gt, isNull, or } from 'drizzle-orm';
import crypto from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import type { Db } from '$lib/server/db/client';
import { sessions, users, weddingMembers, weddings } from '$lib/server/db/schema';
import { isProduction } from '$lib/server/env';

export const SESSION_COOKIE = 'wp_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function hashToken(token: string): string {
	return crypto.createHash('sha256').update(token).digest('hex');
}

export function randomToken(bytes = 32): string {
	return crypto.randomBytes(bytes).toString('base64url');
}

export interface SessionContext {
	user: { id: string; email: string; displayName: string; status: string };
	sessionId: string;
	membership: { id: string; role: 'owner' | 'member'; status: string } | null;
	wedding: {
		id: string;
		title: string;
		partnerOneName: string | null;
		partnerTwoName: string | null;
		weddingDate: Date | null;
		location: string | null;
		timezone: string;
	} | null;
}

export async function createSession(
	db: Db,
	userId: string,
	userAgent?: string | null
): Promise<{ token: string; expiresAt: Date }> {
	const token = randomToken();
	const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
	await db.insert(sessions).values({
		id: hashToken(token),
		userId,
		expiresAt,
		userAgentSummary: userAgent ? userAgent.slice(0, 200) : null
	});
	return { token, expiresAt };
}

export async function resolveSession(db: Db, token: string): Promise<SessionContext | null> {
	const sessionId = hashToken(token);
	const rows = await db
		.select({
			sessionId: sessions.id,
			userId: users.id,
			email: users.email,
			displayName: users.displayName,
			userStatus: users.status,
			role: weddingMembers.role,
			memberId: weddingMembers.id,
			memberStatus: weddingMembers.status,
			weddingId: weddings.id,
			weddingTitle: weddings.title,
			partnerOneName: weddings.partnerOneName,
			partnerTwoName: weddings.partnerTwoName,
			weddingDate: weddings.weddingDate,
			location: weddings.location,
			timezone: weddings.timezone
		})
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.leftJoin(
			weddingMembers,
			and(eq(weddingMembers.userId, users.id), eq(weddingMembers.status, 'active'))
		)
		.leftJoin(weddings, eq(weddings.id, weddingMembers.weddingId))
		.where(
			and(
				eq(sessions.id, sessionId),
				isNull(sessions.revokedAt),
				gt(sessions.expiresAt, new Date())
			)
		)
		.limit(1);

	const row = rows[0];
	if (!row) return null;
	if (row.userStatus !== 'active') return null;
	return {
		sessionId: row.sessionId,
		user: {
			id: row.userId,
			email: row.email,
			displayName: row.displayName,
			status: row.userStatus
		},
		membership:
			row.memberId && row.role
				? { id: row.memberId, role: row.role, status: row.memberStatus ?? 'active' }
				: null,
		wedding:
			row.weddingId && row.weddingTitle
				? {
						id: row.weddingId,
						title: row.weddingTitle,
						partnerOneName: row.partnerOneName,
						partnerTwoName: row.partnerTwoName,
						weddingDate: row.weddingDate,
						location: row.location,
						timezone: row.timezone ?? 'Asia/Jakarta'
					}
				: null
	};
}

export async function revokeSession(db: Db, sessionId: string): Promise<void> {
	await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, sessionId));
}

export async function revokeAllUserSessions(db: Db, userId: string): Promise<void> {
	await db
		.update(sessions)
		.set({ revokedAt: new Date() })
		.where(
			and(
				eq(sessions.userId, userId),
				or(isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()))
			)
		);
}

export function setSessionCookie(cookies: Cookies, token: string, expiresAt: Date): void {
	cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: isProduction(),
		expires: expiresAt
	});
}

export function clearSessionCookie(cookies: Cookies): void {
	cookies.set(SESSION_COOKIE, '', { path: '/', httpOnly: true, sameSite: 'lax', maxAge: 0 });
}
