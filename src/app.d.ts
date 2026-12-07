import type { SessionContext } from '$lib/server/auth/session';

declare global {
	namespace App {
		interface Locals {
			user: SessionContext['user'] | null;
			membership: SessionContext['membership'];
			wedding: SessionContext['wedding'];
			sessionId: string | null;
		}
		// interface Error {}
		// interface PageData {}
		// interface Platform {}
	}
}

export {};
