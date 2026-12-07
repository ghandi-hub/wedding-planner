import type { RequestHandler } from './$types';
import { documentsApi } from '$lib/server/documents-api-runtime';

export const GET: RequestHandler = (event) => documentsApi.download(event);
export const DELETE: RequestHandler = (event) => documentsApi.remove(event);
