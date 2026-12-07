import type { RequestHandler } from './$types';
import { resourceApi } from '$lib/server/resource-api-runtime';

export const GET: RequestHandler = (event) => resourceApi.quotes.list(event);
export const POST: RequestHandler = (event) => resourceApi.quotes.create(event);
