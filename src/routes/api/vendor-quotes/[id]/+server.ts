import type { RequestHandler } from './$types';
import { resourceApi } from '$lib/server/resource-api-runtime';

export const PUT: RequestHandler = (event) => resourceApi.quotes.update(event);
export const DELETE: RequestHandler = (event) => resourceApi.quotes.remove(event);
