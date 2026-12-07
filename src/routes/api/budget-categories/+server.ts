import type { RequestHandler } from './$types';
import { financeApi } from '$lib/server/api/finance-api-runtime';

export const GET: RequestHandler = (event) => financeApi.listCategories(event);

export const POST: RequestHandler = (event) => financeApi.createCategory(event);
