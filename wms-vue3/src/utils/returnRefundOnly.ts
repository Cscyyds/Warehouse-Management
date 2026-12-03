export type ReturnMethod = 'RETURN_AND_REFUND' | 'RETURN_ONLY' | 'REFUND_ONLY'

const RETURN_METHOD_MAP: Record<string, ReturnMethod> = {
  '退货退款': 'RETURN_AND_REFUND',
  '仅退货': 'RETURN_ONLY',
  '仅退款': 'REFUND_ONLY',
}

export function normalizeReturnMethod(value: unknown): string {
  const text = String(value ?? '').trim()
  return RETURN_METHOD_MAP[text] || text
}

export function resolveReturnMethod(value: unknown): ReturnMethod | null {
  const method = normalizeReturnMethod(value)
  return method === 'RETURN_AND_REFUND' || method === 'RETURN_ONLY' || method === 'REFUND_ONLY'
    ? method
    : null
}

export function isRefundOnlyReturn(value: unknown): boolean {
  return normalizeReturnMethod(value) === 'REFUND_ONLY'
}

function toCents(value: unknown): bigint | null {
  const text = String(value ?? '').trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null
  const [whole, fraction = ''] = text.split('.')
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
}

function money(value: bigint): string {
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`
}

/**
 * 仅退款退货明细：数量必须为0，单价承载本行退款毛额。
 * 新增明细必须带本行额度与订单额度；编辑已有明细时可由后端再次校验额度。
 */
export function validateRefundOnlyReturnItems(
  items: Array<Record<string, any>>,
  options: { orderIdKey: string; checkCaps?: boolean },
): void {
  const checkCaps = options.checkCaps !== false
  const orderTotals = new Map<string, { amount: bigint; cap: bigint; name: string }>()

  for (const row of items) {
    const name = String(row.product_name || row.product_code || '退货明细')
    if (Number(row.return_qty) !== 0) {
      throw new Error(`明细「${name}」仅退款时退货数量必须为 0`)
    }
    const amount = toCents(row.return_price)
    if (amount === null || amount <= 0n) {
      throw new Error(`明细「${name}」请填写有效的退款金额，最多保留 2 位小数`)
    }
    if (!checkCaps) continue

    const lineCap = toCents(row.remaining_refund_only_amount)
    if (lineCap === null) {
      throw new Error(`明细「${name}」缺少本行可退款金额，请重新选择退货明细`)
    }
    if (amount > lineCap) {
      throw new Error(`明细「${name}」退款金额不能超过本行可退款金额 ${money(lineCap)}`)
    }

    const orderId = String(row[options.orderIdKey] || '').trim()
    if (!orderId) throw new Error(`明细「${name}」缺少关联订单信息，请重新选择退货明细`)
    const orderCap = toCents(row.remaining_refundable_total)
    if (orderCap === null) {
      throw new Error(`明细「${name}」缺少订单可退总额，请重新选择退货明细`)
    }
    const current = orderTotals.get(orderId)
    if (current) current.amount += amount
    else orderTotals.set(orderId, { amount, cap: orderCap, name })
  }

  for (const total of orderTotals.values()) {
    if (total.amount > total.cap) {
      throw new Error(`订单「${total.name}」本次退款合计 ${money(total.amount)} 超过可退总额 ${money(total.cap)}`)
    }
  }
}
