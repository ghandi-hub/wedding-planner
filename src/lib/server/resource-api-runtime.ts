import { getDb } from '$lib/server/db/client';
import { createResourceApi } from './resource-api';

export const resourceApi = createResourceApi({ db: () => getDb() });
