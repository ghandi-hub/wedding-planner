import type { RequestHandler } from './$types';
import { documentsApi } from '$lib/server/documents-api-runtime';

export const GET: RequestHandler = (event) => documentsApi.list(event);
export const POST: RequestHandler = (event) => documentsApi.upload(event);
