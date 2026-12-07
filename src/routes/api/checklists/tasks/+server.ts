import type { RequestHandler } from './$types';
import { resourceApi } from '$lib/server/resource-api-runtime';

export const POST: RequestHandler = (event) => resourceApi.checklist.createTask(event);
