import type { RequestHandler } from './$types';
import { financeApi } from '$lib/server/api/finance-api-runtime';

export const PUT: RequestHandler = (event) => financeApi.updateFundingSource(event);

export const DELETE: RequestHandler = (event) => financeApi.deleteFundingSource(event);
