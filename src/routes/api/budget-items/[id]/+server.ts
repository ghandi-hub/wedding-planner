import type { RequestHandler } from './$types';
import { financeApi } from '$lib/server/api/finance-api-runtime';

export const GET: RequestHandler = (event) => financeApi.getItem(event);

export const PUT: RequestHandler = (event) => financeApi.updateItem(event);

export const DELETE: RequestHandler = (event) => financeApi.cancelItem(event);
