interface Entry {
	count: number;
	resetAt: number;
}

const buckets = new Map<string, Entry>();

/**
 * Minimal fixed-window limiter. Intentionally in-memory: the app is documented as a
 * single Node instance, so a shared store would add infrastructure with no benefit.
 */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
	const now = Date.now();
	const entry = buckets.get(key);
	if (!entry || entry.resetAt <= now) {
		buckets.set(key, { count: 1, resetAt: now + windowMs });
		return true;
	}
	if (entry.count >= limit) return false;
	entry.count += 1;
	return true;
}

export function resetRateLimit(key: string): void {
	buckets.delete(key);
}
