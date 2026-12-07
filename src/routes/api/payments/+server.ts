import type { RequestHandler } from './$types';
import { financeApi } from '$lib/server/api/finance-api-runtime';

export const GET: RequestHandler = (event) => financeApi.listPayments(event);

export const POST: RequestHandler = (event) => financeApi.createPayment(event);
