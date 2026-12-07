import type { RequestHandler } from './$types';
import { resourceApi } from '$lib/server/resource-api-runtime';

export const GET: RequestHandler = (event) => resourceApi.vendors.get(event);
export const PUT: RequestHandler = (event) => resourceApi.vendors.update(event);
export const DELETE: RequestHandler = (event) => resourceApi.vendors.archive(event);
