import type { RequestHandler } from './$types';
import { financeApi } from '$lib/server/api/finance-api-runtime';

export const GET: RequestHandler = (event) => financeApi.listItems(event);

export const POST: RequestHandler = (event) => financeApi.createItem(event);
