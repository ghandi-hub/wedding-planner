import { json } from '@sveltejs/kit';

const notFound = () => json({ error: 'Endpoint tidak ditemukan.' }, { status: 404 });

// Unknown API path should answer JSON, never the HTML error page.
export const GET = notFound;
export const POST = notFound;
export const PUT = notFound;
export const PATCH = notFound;
export const DELETE = notFound;
