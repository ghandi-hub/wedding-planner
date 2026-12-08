import { z } from 'zod';
import { MAX_AMOUNT, parseDateInput, parseIdr } from '$lib/format';

const text = (label: string, max = 200) =>
	z
		.string({ error: `${label} tidak valid.` })
		.trim()
		.min(1, `${label} wajib diisi.`)
		.max(max, `${label} maksimal ${max} karakter.`);

const optionalText = (max = 2000) =>
	z
		.string()
		.trim()
		.max(max, `Maksimal ${max} karakter.`)
		.optional()
		.transform((v) => (v === '' ? undefined : v));

const idr = (label: string, { optional = false } = {}) =>
	z.string().transform((value, ctx): number | null => {
		const trimmed = value.trim();
		if (!trimmed) {
			if (optional) return null;
			ctx.addIssue({ code: 'custom', message: `${label} wajib diisi.` });
			return z.NEVER;
		}
		const parsed = parseIdr(trimmed);
		if (parsed === null) {
			ctx.addIssue({
				code: 'custom',
				message: `${label} harus nominal Rupiah bulat (0 - ${MAX_AMOUNT.toLocaleString('id-ID')}).`
			});
			return z.NEVER;
		}
		return parsed;
	});

const dateOnly = z
	.string()
	.optional()
	.transform((v) => parseDateInput(v ?? null));

const optionalDate = z
	.string()
	.optional()
	.transform((v) => (v && v.trim() ? parseDateInput(v) : null));

export const passwordSchema = z
	.string()
	.min(10, 'Kata sandi minimal 10 karakter.')
	.max(200, 'Kata sandi terlalu panjang.')
	.refine((v) => /[a-zA-Z]/.test(v) && /[0-9]/.test(v), 'Kata sandi harus memuat huruf dan angka.');

const email = z
	.string()
	.trim()
	.min(1, 'Email wajib diisi.')
	.max(254)
	.email('Format email tidak valid.')
	.transform((v) => v.toLowerCase());

export const loginSchema = z.object({
	email,
	password: z.string().min(1, 'Kata sandi wajib diisi.')
});

export const setupSchema = z.object({
	token: text('Token setup', 500),
	displayName: text('Nama Anda', 80),
	email,
	password: passwordSchema,
	partnerName: optionalText(80),
	weddingTitle: optionalText(120),
	weddingDate: optionalDate,
	location: optionalText(200)
});

export const inviteSchema = z.object({
	email,
	// 0 means the invitation never expires.
	expiresInDays: z.coerce.number().int().min(0).max(30).default(7)
});

export const acceptInviteSchema = z.object({
	displayName: text('Nama', 80),
	password: passwordSchema
});

export const weddingSchema = z.object({
	title: text('Judul pernikahan', 120),
	partnerOneName: optionalText(80),
	partnerTwoName: optionalText(80),
	weddingDate: optionalDate,
	location: optionalText(200)
});

export const profileSchema = z.object({
	displayName: text('Nama', 80)
});

export const changePasswordSchema = z.object({
	currentPassword: z.string().min(1, 'Kata sandi saat ini wajib diisi.'),
	newPassword: passwordSchema
});

export const categorySchema = z.object({
	name: text('Nama kategori', 80)
});

export const budgetItemSchema = z
	.object({
		title: text('Nama item', 160),
		categoryId: text('Kategori', 64),
		description: optionalText(),
		ownershipType: z.enum(['shared', 'individual']),
		ownerUserId: z.string().optional(),
		plannedAmount: idr('Anggaran'),
		committedAmount: idr('Komitmen', { optional: true }),
		vendorId: z
			.string()
			.optional()
			.transform((v) => (v && v.trim() ? v.trim() : null)),
		dueDate: optionalDate,
		status: z.enum(['planned', 'confirmed', 'cancelled']).default('planned')
	})
	.refine(
		(v) => v.ownershipType === 'shared' || Boolean(v.ownerUserId),
		'Pilih pemilik anggaran untuk anggaran pribadi.'
	);

export const fundingSourceSchema = z
	.object({
		name: text('Nama sumber dana', 100),
		ownershipType: z.enum(['shared', 'individual']).default('shared'),
		ownerUserId: z.string().optional(),
		notes: optionalText(500)
	})
	.refine(
		(v) => v.ownershipType === 'shared' || Boolean(v.ownerUserId),
		'Pilih pemilik sumber dana.'
	);

export const paymentSchema = z.object({
	budgetItemId: text('Item anggaran', 64),
	amount: idr('Nominal pembayaran'),
	paidAt: dateOnly,
	payerUserId: z
		.string()
		.optional()
		.transform((v) => (v && v.trim() ? v.trim() : null)),
	fundingSourceId: z
		.string()
		.optional()
		.transform((v) => (v && v.trim() ? v.trim() : null)),
	paymentMethod: optionalText(80),
	referenceNumber: optionalText(120),
	notes: optionalText(1000)
});

export const vendorSchema = z.object({
	name: text('Nama vendor', 160),
	category: text('Kategori vendor', 80),
	contactName: optionalText(80),
	phone: optionalText(40),
	email: z
		.string()
		.trim()
		.max(254)
		.optional()
		.transform((v) => (v === '' ? undefined : v))
		.pipe(z.email('Format email tidak valid.').optional()),
	url: optionalText(400),
	address: optionalText(400),
	notes: optionalText(2000),
	status: z
		.enum(['considering', 'contacted', 'shortlisted', 'selected', 'rejected'])
		.default('considering')
});

export const quoteSchema = z.object({
	vendorId: text('Vendor', 64),
	packageName: text('Nama paket', 160),
	quotedAmount: idr('Harga penawaran'),
	quoteDate: optionalDate,
	validUntil: optionalDate,
	includedServices: optionalText(4000),
	excludedServices: optionalText(4000),
	additionalCosts: idr('Biaya tambahan', { optional: true }),
	notes: optionalText(2000),
	status: z.enum(['draft', 'active', 'selected', 'expired', 'rejected']).default('active')
});

export const checklistCategorySchema = z.object({
	name: text('Nama kategori', 80)
});

export const checklistTaskSchema = z
	.object({
		categoryId: text('Kategori', 64),
		title: text('Judul tugas', 200),
		description: optionalText(),
		dueDate: optionalDate,
		priority: z.enum(['low', 'medium', 'high']).default('medium'),
		status: z.enum(['todo', 'in_progress', 'done', 'cancelled']).default('todo'),
		assigneeType: z.enum(['both', 'user']).default('both'),
		assigneeUserId: z.string().optional()
	})
	.refine(
		(v) => v.assigneeType === 'both' || Boolean(v.assigneeUserId),
		'Pilih anggota untuk tugas ini.'
	);

export const documentSchema = z.object({
	category: text('Kategori dokumen', 80),
	relatedBudgetItemId: z
		.string()
		.optional()
		.transform((v) => (v && v.trim() ? v.trim() : null)),
	relatedChecklistTaskId: z
		.string()
		.optional()
		.transform((v) => (v && v.trim() ? v.trim() : null))
});

/** Convert FormData to a plain object, dropping SvelteKit's submit-button value. */
export function formObject(formData: FormData): Record<string, string> {
	const out: Record<string, string> = {};
	for (const [key, value] of formData.entries()) {
		if (key.startsWith('$') || typeof value !== 'string') continue;
		out[key] = value;
	}
	return out;
}

export function firstError(error: z.ZodError): string {
	return error.issues[0]?.message ?? 'Data tidak valid.';
}
