import { hash, verify } from '@node-rs/argon2';

// 2 is Algorithm.Argon2id from @node-rs/argon2. It is referenced numerically because
// the package exposes Algorithm as an ambient const enum, which cannot be read at
// runtime under `verbatimModuleSyntax`.
const OPTIONS = {
	algorithm: 2 as const,
	memoryCost: 19_456,
	timeCost: 2,
	parallelism: 1
} as const;

export async function hashPassword(password: string): Promise<string> {
	return hash(password, OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
	try {
		return await verify(passwordHash, password, OPTIONS);
	} catch {
		return false;
	}
}

export function passwordProblems(password: string): string | null {
	if (password.length < 10) return 'Kata sandi minimal 10 karakter.';
	if (password.length > 200) return 'Kata sandi terlalu panjang.';
	if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
		return 'Kata sandi harus memuat huruf dan angka.';
	}
	return null;
}
