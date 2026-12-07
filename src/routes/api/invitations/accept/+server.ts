import type { RequestHandler } from './$types';
import { authApi } from '$lib/server/auth-api-runtime';

export const POST: RequestHandler = (event) => authApi.acceptInvite(event);
