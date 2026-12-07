import type { RequestHandler } from './$types';
import { resourceApi } from '$lib/server/resource-api-runtime';

export const PUT: RequestHandler = (event) => resourceApi.checklist.updateTask(event);
export const DELETE: RequestHandler = (event) => resourceApi.checklist.removeTask(event);
