import { refundCents, refundMoney } from './otherPaymentRefund'

export function formatSalesReturnRefund(value: unknown): string {
  const cents = refundCents(value)
  return cents === null ? '-' : refundMoney(cents)
}

/** return_amount 为应退余额，赠送和预存款另列；缺失分项时不展示不完整的总额。 */
export function salesReturnRefundTotal(row: {
  return_amount?: unknown
  refund_gift_amount?: unknown
  refund_prepayment_amount?: unknown
}): string {
  const parts = [row.return_amount, row.refund_gift_amount, row.refund_prepayment_amount].map(refundCents)
  if (parts.some(value => value === null)) return '-'
  return refundMoney(parts.reduce<bigint>((sum, value) => sum + value!, 0n))
}
