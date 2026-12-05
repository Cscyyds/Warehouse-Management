/** 与后端 split_refund 一致：整数分、最大余数法，同余时余额/预存款/赠送优先。 */
export function refundCents(value: unknown): bigint | null {
  const text = String(value ?? '').trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null
  const [whole, fraction = ''] = text.split('.')
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
}
export function refundMoney(value: bigint): string {
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`
}
export function splitRefund(total: bigint, caps: bigint[]): bigint[] {
  const maximum = caps.reduce((a, b) => a + b, 0n)
  if (total <= 0n || caps.some(v => v < 0n) || total > maximum) throw new Error('退款金额超出可退范围')
  const parts = caps.map(v => total * v / maximum)
  const order = caps.map((v, i) => ({ i, rest: total * v % maximum }))
    .sort((a, b) => a.rest === b.rest ? a.i - b.i : a.rest > b.rest ? -1 : 1)
  const tail = Number(total - parts.reduce((a, b) => a + b, 0n))
  for (let i = 0; i < tail; i++) parts[order[i].i] += 1n
  return parts
}
const capKeys = ['remaining_refundable_balance', 'remaining_refundable_prepayment', 'remaining_refundable_gift']
export function otherPaymentRefundPreview(data: Record<string, any>) {
  const empty = { total: '', balance: '', prepayment: '', gift: '', error: '' }
  if (data.payment_type !== 'SALES_REFUND' || !data.sales_return_id) return empty
  if (data._refund_source_id !== data.sales_return_id) return { ...empty, error: '请重新选择销售退货单以获取可退额度' }
  const caps = capKeys.map(key => refundCents(data[key]))
  if (caps.some(v => v === null)) return { ...empty, error: '未取得可退额度，请刷新后重新选择退货单' }
  const amounts = caps as bigint[]
  const maximum = amounts.reduce((a, b) => a + b, 0n)
  if (Object.hasOwn(data, '_refund_snapshot_total') && refundCents(data._refund_snapshot_total) !== maximum) {
    return { ...empty, error: '可退额度数据不完整或合计不一致，请重新查询退货单' }
  }
  const result = { ...empty, total: refundMoney(maximum) }
  if (data.actual_payment_amount === '' || data.actual_payment_amount == null) return result
  const total = refundCents(data.actual_payment_amount)
  if (total === null || total <= 0n || total > 999999999999999999n) return { ...result, error: '本次退款总额必须大于0，最多保留2位小数' }
  if (total > maximum) return { ...result, error: `本次退款总额不得超过总待退金额（${result.total}）` }
  // 未修改退款总额和关联单时，保留已入账分项，避免历史尾差被预览覆盖。
  const saved = data._refund_saved
  if (saved?.returnId === data.sales_return_id && saved.total === refundMoney(total)) {
    return { ...result, balance: refundMoney(BigInt(saved.parts[0])), prepayment: saved.prepayment, gift: saved.gift }
  }
  const parts = splitRefund(total, amounts)
  return { ...result, balance: refundMoney(parts[0]), prepayment: refundMoney(parts[1]), gift: refundMoney(parts[2]) }
}
export function selectOtherPaymentRefund(data: Record<string, any>, item: Record<string, any>) {
  for (const key of capKeys) data[key] = item[key]
  const saved = data._refund_saved
  if (saved?.returnId === item.sales_return_id) {
    capKeys.forEach((key, i) => {
      const cap = refundCents(data[key])
      if (cap !== null) data[key] = refundMoney(cap + BigInt(saved.parts[i]))
    })
  }
  data._refund_snapshot_total = item.remaining_refundable_total
  if (saved?.returnId === item.sales_return_id) {
    const total = refundCents(item.remaining_refundable_total)
    if (total !== null) data._refund_snapshot_total = refundMoney(total + saved.parts.reduce((a: bigint, b: string) => a + BigInt(b), 0n))
  }
  data._refund_source_id = item.sales_return_id
}
export function otherPaymentEditData(data: Record<string, any>) {
  if (data.payment_type !== 'SALES_REFUND') return data
  const parts = [data.actual_payment_amount, data.actual_refund_prepayment, data.actual_refund_gift_amount].map(refundCents)
  if (parts.some(v => v === null)) throw new Error('退款分项金额格式异常')
  const values = parts as bigint[]
  const total = refundMoney(values.reduce((a, b) => a + b, 0n))
  return { ...data, actual_payment_amount: total, _refund_source_id: data.sales_return_id,
    _refund_saved: { returnId: data.sales_return_id, total,
      prepayment: refundMoney(values[1]), gift: refundMoney(values[2]), parts: values.map(String) } }
}

/** 采购退款编辑：响应 actual_receipt_amount 是余额分项，表单需还原为三项总额。 */
export function otherReceiptEditData(data: Record<string, any>) {
  if (data.receipt_type !== 'PURCHASE_REFUND') return data
  const parts = [data.actual_receipt_amount, data.actual_refund_prepayment, data.actual_refund_gift_amount].map(refundCents)
  if (parts.some(v => v === null)) throw new Error('退款分项金额格式异常')
  const total = refundMoney((parts as bigint[]).reduce((a, b) => a + b, 0n))
  return { ...data, actual_receipt_amount: total, _refund_balance_amount: String(data.actual_receipt_amount) }
}

/** 新增采购退款与销售退款共用同一整数分算法；候选额度都是查询时点快照。 */
export function otherReceiptRefundPreview(data: Record<string, any>) {
  const selected = data._receipt_refund_selection
  const result = otherPaymentRefundPreview({
    ...data,
    payment_type: data.receipt_type === 'PURCHASE_REFUND' ? 'SALES_REFUND' : '',
    sales_return_id: data.purchase_return_id,
    actual_payment_amount: data.actual_receipt_amount,
    _refund_source_id: selected?.id,
    _refund_saved: undefined,
    ...Object.fromEntries(capKeys.map(key => [key, selected?.[key]])),
    _refund_snapshot_total: selected?.remaining_refundable_total,
  })
  return { ...result, error: result.error.replace('销售退货单', '采购退货单') }
}
