import crypto from 'node:crypto';
import { z } from 'zod';
import type { RequestEvent } from '@sveltejs/kit';
import type { Db } from '$lib/server/db/client';
import { appOrigin } from '$lib/server/env';
import { rateLimit } from '$lib/server/security/rate-limit';
import {
	clearSessionCookie,
	createSession,
	revokeSession,
	setSessionCookie
} from '$lib/server/auth/session';
import { requireWorkspace } from '$lib/server/authz';
import {
	acceptInviteSchema,
	firstError,
	inviteSchema,
	loginSchema,
	setupSchema
} from '$lib/server/validation/schemas';
import {
	acceptInvitation,
	authenticate,
	bootstrapOwner,
	countActiveMembers,
	createInvitation,
	userCount
} from '$lib/server/services/auth-service';

export interface AuthApiDeps {
	db: (event: RequestEvent) => Db;
	/** Returns the configured SETUP_TOKEN, or null when setup must stay disabled. */
	setupToken: () => string | null;
}

const GENERIC_LOGIN_ERROR = 'Email atau kata sandi salah.';

function json(body: unknown, status = 200): Response {
	return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

/** Constant-time comparison of two secrets, safe against length leaks. */
export function secretMatches(expected: string, provided: string): boolean {
	const a = crypto.createHash('sha256').update(expected).digest();
	const b = crypto.createHash('sha256').update(provided).digest();
	return crypto.timingSafeEqual(a, b);
}

/** Mutations accept JSON from this origin only. */
function rejectUnlessJsonSameOrigin(event: RequestEvent): Response | null {
	const type = event.request.headers.get('content-type') ?? '';
	if (!type.toLowerCase().startsWith('application/json')) {
		return json({ error: 'Permintaan harus berformat JSON.' }, 415);
	}
	const origin = event.request.headers.get('origin');
	const allowed = new Set([event.url.origin]);
	const configured = appOrigin();
	if (configured) allowed.add(configured.replace(/\/$/, ''));
	if (!origin || !allowed.has(origin.replace(/\/$/, ''))) {
		return json({ error: 'Permintaan lintas situs ditolak.' }, 403);
	}
	return null;
}

async function readJson(event: RequestEvent): Promise<Record<string, unknown> | null> {
	try {
		const body = await event.request.json();
		return body && typeof body === 'object' && !Array.isArray(body)
			? (body as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
}

function clientKey(event: RequestEvent, scope: string): string {
	return `${scope}:${event.getClientAddress()}`;
}

function mePayload(event: RequestEvent) {
	const { user, membership, wedding } = event.locals;
	return {
		user: user ? { id: user.id, email: user.email, displayName: user.displayName } : null,
		role: membership?.role ?? null,
		wedding: wedding ? { id: wedding.id, title: wedding.title } : null
	};
}

export function createAuthApi(deps: AuthApiDeps) {
	const db = deps.db;

	async function startSession(event: RequestEvent, database: Db, userId: string) {
		const userAgent = event.request.headers.get('user-agent');
		const { token, expiresAt } = await createSession(database, userId, userAgent);
		setSessionCookie(event.cookies, token, expiresAt);
	}

	return {
		async setup(event: RequestEvent): Promise<Response> {
			const blocked = rejectUnlessJsonSameOrigin(event);
			if (blocked) return blocked;
			const expected = deps.setupToken();
			if (!expected) return json({ error: 'Setup tidak tersedia.' }, 403);
			if (!rateLimit(clientKey(event, 'setup'), 10, 10 * 60 * 1000)) {
				return json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, 429);
			}
			const body = await readJson(event);
			if (!body) return json({ error: 'Data tidak valid.' }, 400);
			const parsed = setupSchema.safeParse(body);
			if (!parsed.success) return json({ error: firstError(parsed.error) }, 400);
			if (!secretMatches(expected, parsed.data.token)) {
				return json({ error: 'Token setup tidak valid.' }, 403);
			}
			const database = db(event);
			if ((await userCount(database)) > 0) {
				return json({ error: 'Setup sudah ditutup.' }, 409);
			}
			let created: { userId: string; weddingId: string };
			try {
				created = await bootstrapOwner(database, {
					email: parsed.data.email,
					displayName: parsed.data.displayName,
					password: parsed.data.password,
					weddingTitle: parsed.data.weddingTitle,
					partnerName: parsed.data.partnerName,
					weddingDate: parsed.data.weddingDate,
					location: parsed.data.location
				});
			} catch {
				return json({ error: 'Setup sudah ditutup.' }, 409);
			}
			await startSession(event, database, created.userId);
			return json({ user: { id: created.userId }, weddingId: created.weddingId }, 201);
		},

		async login(event: RequestEvent): Promise<Response> {
			const blocked = rejectUnlessJsonSameOrigin(event);
			if (blocked) return blocked;
			const body = await readJson(event);
			if (!body) return json({ error: 'Data tidak valid.' }, 400);
			const parsed = loginSchema.safeParse(body);
			if (!parsed.success) return json({ error: GENERIC_LOGIN_ERROR }, 401);
			if (!rateLimit(clientKey(event, 'login'), 10, 15 * 60 * 1000)) {
				return json({ error: 'Terlalu banyak percobaan masuk. Coba lagi nanti.' }, 429);
			}
			const database = db(event);
			const user = await authenticate(database, parsed.data.email, parsed.data.password);
			if (!user) return json({ error: GENERIC_LOGIN_ERROR }, 401);
			await startSession(event, database, user.id);
			return json({ user: { id: user.id, email: user.email, displayName: user.displayName } });
		},

		async logout(event: RequestEvent): Promise<Response> {
			const blocked = rejectUnlessJsonSameOrigin(event);
			if (blocked) return blocked;
			if (event.locals.sessionId) {
				await revokeSession(db(event), event.locals.sessionId);
			}
			clearSessionCookie(event.cookies);
			event.locals.user = null;
			event.locals.membership = null;
			event.locals.wedding = null;
			event.locals.sessionId = null;
			return json({ ok: true });
		},

		async me(event: RequestEvent): Promise<Response> {
			if (!event.locals.user) return json({ error: 'Belum masuk.' }, 401);
			return json(mePayload(event));
		},

		async invite(event: RequestEvent): Promise<Response> {
			const blocked = rejectUnlessJsonSameOrigin(event);
			if (blocked) return blocked;
			if (!event.locals.user) return json({ error: 'Belum masuk.' }, 401);
			if (!event.locals.membership || !event.locals.wedding)
				return json({ error: 'Akses ditolak.' }, 403);
			let workspace;
			try {
				workspace = await requireWorkspace(db(event), event.locals, { ownerOnly: true });
			} catch {
				return json({ error: 'Akses ditolak.' }, 403);
			}
			const body = await readJson(event);
			if (!body) return json({ error: 'Data tidak valid.' }, 400);
			const parsed = inviteSchema.safeParse(body);
			if (!parsed.success) return json({ error: firstError(parsed.error) }, 400);
			if (
				parsed.data.email === event.locals.user?.email ||
				(await countActiveMembers(db(event), workspace.weddingId)) >= 2
			) {
				return json({ error: 'Workspace sudah memiliki dua anggota aktif.' }, 409);
			}
			const result = await createInvitation(db(event), {
				weddingId: workspace.weddingId,
				email: parsed.data.email,
				invitedBy: workspace.userId,
				expiresInDays: parsed.data.expiresInDays === 0 ? null : parsed.data.expiresInDays
			});
			return json(
				{
					invitationId: result.invitationId,
					token: result.token,
					path: `/invite/${result.token}`
				},
				201
			);
		},

		async acceptInvite(event: RequestEvent): Promise<Response> {
			const blocked = rejectUnlessJsonSameOrigin(event);
			if (blocked) return blocked;
			const body = await readJson(event);
			if (!body) return json({ error: 'Data tidak valid.' }, 400);
			const parsed = acceptInviteSchema
				.extend({ token: z.string().trim().min(1, 'Undangan tidak valid.').max(200) })
				.safeParse(body);
			if (!parsed.success) return json({ error: firstError(parsed.error) }, 400);
			if (!rateLimit(clientKey(event, 'accept'), 10, 15 * 60 * 1000)) {
				return json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, 429);
			}
			const database = db(event);
			const result = await acceptInvitation(database, parsed.data);
			if ('error' in result) return json({ error: result.error }, 400);
			await startSession(event, database, result.userId);
			return json({ user: { id: result.userId }, weddingId: result.weddingId }, 201);
		}
	};
}
