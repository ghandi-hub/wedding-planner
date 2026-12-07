import { getDb } from '$lib/server/db/client';
import { uploadDir } from '$lib/server/env';
import { createDocumentsApi } from './documents-api';

export const documentsApi = createDocumentsApi({
	db: () => getDb(),
	uploadDir: () => uploadDir()
});
