import { describe, expect, it } from 'vitest';
import { hashPassword, passwordProblems, verifyPassword } from './password';

// Dummy credentials live only in tests; no account or production seed created.
describe('password hashing', () => {
	it('uses salted Argon2id and verifies without exposing plaintext', async () => {
		const input = 'Test-only-passphrase-1842';
		const hash = await hashPassword(input);
		expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
		expect(hash).not.toContain(input);
		expect(await verifyPassword(hash, input)).toBe(true);
		expect(await verifyPassword(hash, input + 'wrong')).toBe(false);
		expect(await hashPassword(input)).not.toBe(hash);
	});
	it('rejects malformed hashes', async () => {
		expect(await verifyPassword('invalid', 'Test-only-passphrase-1842')).toBe(false);
	});
	it('enforces length and letter/digit policy', () => {
		expect(passwordProblems('abc123')).toBeTruthy();
		expect(passwordProblems('a'.repeat(201) + '1')).toBeTruthy();
		expect(passwordProblems('1234567890')).toBeTruthy();
		expect(passwordProblems('abcdefghij')).toBeTruthy();
		expect(passwordProblems('Test-only-passphrase-1842')).toBeNull();
	});
});
