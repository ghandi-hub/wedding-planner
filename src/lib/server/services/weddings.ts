import { eq } from 'drizzle-orm';
import type { Db } from '$lib/server/db/client';
import { weddings } from '$lib/server/db/schema';
import { logActivity } from '$lib/server/services/activity';

export interface WeddingDetailsInput {
	title?: string;
	weddingDate?: Date | null;
	location?: string;
}

/** Updates the editable wedding details for the active workspace. */
export function updateWeddingDetails(
	db: Db,
	ctx: { weddingId: string; userId: string },
	input: WeddingDetailsInput
): void {
	db.transaction((tx) => {
		const updates: Record<string, unknown> = { updatedAt: new Date() };
		if (input.title !== undefined) {
			const title = input.title.trim();
			if (!title || title.length > 120) throw new Error('INVALID_TITLE');
			updates.title = title;
		}
		if (input.weddingDate !== undefined) updates.weddingDate = input.weddingDate;
		if (input.location !== undefined) {
			const location = input.location.trim();
			if (location.length > 200) throw new Error('INVALID_LOCATION');
			updates.location = location || null;
		}
		tx.update(weddings).set(updates).where(eq(weddings.id, ctx.weddingId)).run();
		logActivity(tx, {
			weddingId: ctx.weddingId,
			actorUserId: ctx.userId,
			action: 'wedding.updated',
			entityType: 'wedding',
			entityId: ctx.wedding.id,
			summary: 'Memperbarui detail pernikahan.'
		});
	});
}
