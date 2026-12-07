import type { RequestHandler } from './$types';
import { resourceApi } from '$lib/server/resource-api-runtime';

export const GET: RequestHandler = (event) => resourceApi.checklist.overview(event);
