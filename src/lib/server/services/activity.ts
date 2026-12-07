import crypto from 'node:crypto';
import type { Db } from '$lib/server/db/client';
import { activityLogs } from '$lib/server/db/schema';

export interface ActivityInput {
	weddingId: string;
	actorUserId: string;
	action: string;
	entityType: string;
	entityId: string;
	summary: string;
}

/**
 * Write one activity row. Call inside the same transaction as the mutation it describes
 * so the log can never disagree with the data.
 */
export type ActivityWriter = Pick<Db, 'insert'>;

export function logActivity(db: ActivityWriter, input: ActivityInput): void {
	db.insert(activityLogs)
		.values({
			id: crypto.randomUUID(),
			weddingId: input.weddingId,
			actorUserId: input.actorUserId,
			action: input.action,
			entityType: input.entityType,
			entityId: input.entityId,
			summary: input.summary.slice(0, 500)
		})
		.run();
}
