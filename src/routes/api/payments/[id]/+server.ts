import type { RequestHandler } from './$types';
import { financeApi } from '$lib/server/api/finance-api-runtime';

export const PUT: RequestHandler = (event) => financeApi.updatePayment(event);

export const DELETE: RequestHandler = (event) => financeApi.deletePayment(event);
