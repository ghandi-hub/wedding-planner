import type { RequestHandler } from './$types';
import { authApi } from '$lib/server/auth-api-runtime';

export const GET: RequestHandler = (event) => authApi.me(event);
