import { getDb } from '$lib/server/db/client';
import { createFinanceApi } from './finance-api';

export const financeApi = createFinanceApi({ db: () => getDb() });
