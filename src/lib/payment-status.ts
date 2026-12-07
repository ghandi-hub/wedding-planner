export type PaymentStatus = 'unpaid' | 'partially_paid' | 'paid' | 'overpaid';

/** Single source of truth for payment status. Paid amount comes from payment rows. */
export function paymentStatus(committedAmount: number, paidAmount: number): PaymentStatus {
	if (paidAmount <= 0) return 'unpaid';
	if (paidAmount < committedAmount) return 'partially_paid';
	if (paidAmount === committedAmount) return 'paid';
	return 'overpaid';
}

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
	unpaid: 'Belum dibayar',
	partially_paid: 'Sebagian',
	paid: 'Lunas',
	overpaid: 'Lebih bayar'
};

export function remainingAmount(committedAmount: number, paidAmount: number): number {
	return committedAmount - paidAmount;
}
