export const MAX_AMOUNT = 1_000_000_000_000; // Rp 1 triliun, far below Number.MAX_SAFE_INTEGER

/**
 * Parse an IDR amount typed by a user into integer Rupiah.
 * Accepts "1.000.000", "Rp 1.000.000", "1000000". Rejects fractions, negatives,
 * unsafe large values, and anything else that is not a whole Rupiah amount.
 */
export function parseIdr(input: string | number | null | undefined): number | null {
	if (input === null || input === undefined) return null;
	if (typeof input === 'number') {
		if (!Number.isSafeInteger(input) || input < 0 || input > MAX_AMOUNT) return null;
		return input;
	}
	let raw = input
		.trim()
		.replace(/\u00a0/g, ' ')
		.replace(/\s+/g, '');
	if (!raw) return null;
	raw = raw.replace(/^rp\.?/i, '');
	raw = raw.replace(/,00$/, '');
	if (raw.includes(',') || raw.includes('.')) {
		// Dots are thousand separators only when they group three digits.
		if (raw.includes(',')) return null;
		if (!/^\d{1,3}(\.\d{3})+$/.test(raw)) return null;
		raw = raw.replace(/\./g, '');
	}
	if (!/^\d+$/.test(raw)) return null;
	const value = Number(raw);
	if (!Number.isSafeInteger(value) || value < 0 || value > MAX_AMOUNT) return null;
	return value;
}

const idrFormatter = new Intl.NumberFormat('id-ID', {
	style: 'currency',
	currency: 'IDR',
	maximumFractionDigits: 0
});

export function formatIdr(amount: number | null | undefined): string {
	if (amount === null || amount === undefined || !Number.isFinite(amount)) return 'Rp 0';
	// id-ID renders "Rp 1.000.000"; normalise the non-breaking space some ICU builds emit.
	return idrFormatter.format(Math.trunc(amount)).replace(/\u00a0/g, ' ');
}

/** Date-only values are stored as UTC midnight, so format them in UTC to stay stable. */
const dateFormatter = new Intl.DateTimeFormat('id-ID', {
	day: 'numeric',
	month: 'long',
	year: 'numeric',
	timeZone: 'UTC'
});

const shortDateFormatter = new Intl.DateTimeFormat('id-ID', {
	day: '2-digit',
	month: 'short',
	year: 'numeric',
	timeZone: 'UTC'
});

export function formatDate(date: Date | number | null | undefined): string {
	if (date === null || date === undefined) return '—';
	const d = typeof date === 'number' ? new Date(date) : date;
	if (Number.isNaN(d.getTime())) return '—';
	return dateFormatter.format(d);
}

export function formatShortDate(date: Date | number | null | undefined): string {
	if (date === null || date === undefined) return '—';
	const d = typeof date === 'number' ? new Date(date) : date;
	if (Number.isNaN(d.getTime())) return '—';
	return shortDateFormatter.format(d);
}

const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
	timeZone: 'Asia/Jakarta'
});

export function formatDateTime(date: Date | number | null | undefined): string {
	if (date === null || date === undefined) return '—';
	const d = typeof date === 'number' ? new Date(date) : date;
	if (Number.isNaN(d.getTime())) return '—';
	return dateTimeFormatter.format(d);
}

/** Parse an <input type="date"> value into a UTC-midnight Date. */
export function parseDateInput(value: FormDataEntryValue | null | undefined): Date | null {
	if (typeof value !== 'string' || !value.trim()) return null;
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return null;
	const d = new Date(`${value.trim()}T00:00:00.000Z`);
	return Number.isNaN(d.getTime()) ? null : d;
}

export function toDateInputValue(date: Date | number | null | undefined): string {
	if (date === null || date === undefined) return '';
	const d = typeof date === 'number' ? new Date(date) : date;
	if (Number.isNaN(d.getTime())) return '';
	return d.toISOString().slice(0, 10);
}

export function daysUntil(date: Date | number, now: Date = new Date()): number {
	const target = typeof date === 'number' ? new Date(date) : date;
	const startOfTarget = Date.UTC(
		target.getUTCFullYear(),
		target.getUTCMonth(),
		target.getUTCDate()
	);
	const startOfNow = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
	return Math.round((startOfTarget - startOfNow) / 86_400_000);
}

/** Short label for a URL: first 20 characters plus an ellipsis. */
export function shortUrlLabel(url: string): string {
	return url.length > 20 ? `${url.slice(0, 20)}…` : url;
}

/** Returns the text as a normalized absolute http(s) URL, or null when it is not one. */
export function urlOrNull(text: string | null | undefined): string | null {
	const trimmed = (text ?? '').trim();
	if (!/^https?:\/\//i.test(trimmed)) return null;
	try {
		const url = new URL(trimmed);
		return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
	} catch {
		return null;
	}
}
