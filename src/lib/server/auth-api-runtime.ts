import { env } from '$env/dynamic/private';
import { getDb } from '$lib/server/db/client';
import { createAuthApi } from './auth-api';

export const authApi = createAuthApi({
	db: () => getDb(),
	setupToken: () => env.SETUP_TOKEN || env.OWNER_SETUP_TOKEN || null
});
