import type { RequestHandler } from './$types';
import { resourceApi } from '$lib/server/resource-api-runtime';

export const GET: RequestHandler = (event) => resourceApi.checklist.listCategories(event);
export const POST: RequestHandler = (event) => resourceApi.checklist.createCategory(event);
