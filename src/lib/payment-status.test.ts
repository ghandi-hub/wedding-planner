import { describe, expect, it } from 'vitest';
import { paymentStatus, remainingAmount } from './payment-status';

describe('payment status and balance', () => {
	it.each([
		[1000, 0, 'unpaid'],
		[1000, 400, 'partially_paid'],
		[1000, 1000, 'paid'],
		[1000, 1200, 'overpaid'],
		[0, 0, 'unpaid'],
		[0, 100, 'overpaid']
	])('classifies commitment %i and paid %i as %s', (committed, paid, expected) => {
		expect(paymentStatus(committed as number, paid as number)).toBe(expected);
	});
	it('preserves overpayment as negative remaining amount', () => {
		expect(remainingAmount(1000, 1200)).toBe(-200);
	});
});
