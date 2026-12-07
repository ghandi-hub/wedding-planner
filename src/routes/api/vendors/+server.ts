import type { RequestHandler } from './$types';
import { resourceApi } from '$lib/server/resource-api-runtime';

export const GET: RequestHandler = (event) => resourceApi.vendors.list(event);
export const POST: RequestHandler = (event) => resourceApi.vendors.create(event);
