/** 详情展示专用：只读取接口金额，不写回表单或提交数据。金额计算全程使用整数分。 */
export type FinalAmountScene = 'salesOrder' | 'purchaseOrder' | 'salesReturn' | 'purchaseReturn'
type Row = Record<string, any>
export interface FinalAmounts {
  values: Array<string | null>
  total: string | null
  message: string
}

export function isFinalAmountScene(value: string): value is FinalAmountScene {
  return ['salesOrder', 'purchaseOrder', 'salesReturn', 'purchaseReturn'].includes(value)
}

/** 接口金额固定两位小数；拒绝空值、负数和缺字段，不能把权限裁剪当作零。 */
export function amountCents(value: unknown): bigint | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const text = String(value).trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null
  const [whole, fraction = ''] = text.split('.')
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
}

function money(value: bigint): string {
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`
}
const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n)
const halfUp = (numerator: bigint, denominator: bigint) => (numerator * 2n + denominator) / (denominator * 2n)

/** 最大余数法：分摊合计精确等于预付款，零金额行不分摊，避免末行补差产生负数。 */
export function allocateAmountCents(weights: bigint[], amount: bigint): bigint[] | null {
  const total = sum(weights)
  if (weights.some(value => value < 0n) || amount < 0n || amount > total) return null
  if (total === 0n) return weights.map(() => 0n)
  const allocated = weights.map(value => amount * value / total)
  const order = weights.map((value, index) => ({ index, remainder: amount * value % total }))
    .sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1)
  const rest = Number(amount - sum(allocated)) // 余数严格小于明细条数。
  for (let i = 0; i < rest; i++) allocated[order[i].index] += 1n
  return allocated
}

function restricted(data: Row): boolean {
  return Array.isArray(data.restricted_sensitive_fields) && data.restricted_sensitive_fields.some((field: Row) =>
    Array.isArray(field.param_names) && field.param_names.some((path: unknown) =>
      typeof path === 'string' && /amount|price|gift|tax|qty|items\[\]$/.test(path)))
}

export function returnSourceId(scene: FinalAmountScene, header: Row): string {
  return String(header[scene === 'salesReturn' ? 'sales_order_id' : 'purchase_order_id'] ?? '').trim()
}

/** 是否确实需要补读原单；零预存款、仅退货、无原单均不额外请求。 */
export function needsReturnSource(scene: FinalAmountScene, header: Row): boolean {
  if (!scene.endsWith('Return') || restricted(header)) return false
  const prepay = amountCents(header.refund_prepayment_amount)
  return prepay !== null && prepay > 0n && !!returnSourceId(scene, header)
}

export function calculateDocumentFinalAmounts(scene: FinalAmountScene, header: Row, source?: Row): FinalAmounts {
  const rows: Row[] = Array.isArray(header.items) ? header.items : []
  const fail = (message: string): FinalAmounts => ({ values: rows.map(() => null), total: null, message })
  const success = (values: bigint[]): FinalAmounts => ({ values: values.map(money), total: money(sum(values)), message: '' })
  if (restricted(header)) return fail('部分金额字段受权限限制，无法计算')
  if (!rows.length) return fail('暂无明细，无法计算')

  if (scene === 'salesOrder' || scene === 'purchaseOrder') {
    const payableKey = scene === 'salesOrder' ? 'line_receivable_amount' : 'payable_amount'
    const target = amountCents(header[scene === 'salesOrder' ? 'receivable_amount' : 'payable_amount'])
    const prepay = amountCents(header.use_prepayment_amount)
    const totalGift = amountCents(header.use_gift_amount)
    if (target === null || prepay === null || totalGift === null) return fail('订单金额字段不完整，无法计算')
    const net: bigint[] = [], gifts: bigint[] = []
    for (const row of rows) {
      const payable = amountCents(row[payableKey]), gift = amountCents(row.line_use_gift_amount)
      if (payable === null || gift === null) return fail('明细金额字段不完整，无法计算')
      if (gift > payable) return fail('明细赠送金额超过应付金额，请核对订单')
      net.push(payable - gift)
      gifts.push(gift)
    }
    if (sum(gifts) !== totalGift || sum(net) - prepay !== target) return fail('明细金额与订单应收／应付金额不一致，请核对订单')
    const allocated = allocateAmountCents(net, prepay)
    if (!allocated) return fail('预付款超过可抵扣金额，请核对订单')
    return success(net.map((value, index) => value - allocated[index]))
  }

  const target = amountCents(header.return_amount)
  const refundPrepay = amountCents(header.refund_prepayment_amount)
  const refundGift = amountCents(header.refund_gift_amount)
  if (target === null || refundPrepay === null || refundGift === null) return fail('退货单金额字段不完整，无法计算')
  const sales = scene === 'salesReturn'
  const method = String(sales ? header.return_method : (header.payment_method_value ?? header.payment_method))
  if (method === 'RETURN_ONLY' || method === '仅退货') {
    return target === 0n && refundPrepay === 0n && refundGift === 0n
      ? success(rows.map(() => 0n)) : fail('仅退货单据存在非零退款金额，请核对单据')
  }
  const gross: bigint[] = [], gifts: bigint[] = []
  for (const row of rows) {
    const amount = amountCents(row[sales ? 'amount' : 'return_amount'])
    const tax = sales ? amountCents(row.return_tax_amount) : 0n
    const gift = amountCents(row.return_gift_amount)
    if (amount === null || tax === null || gift === null) return fail('退货明细金额字段不完整，无法计算')
    gross.push(amount + tax)
    gifts.push(gift)
  }
  if (sum(gross) !== target + refundPrepay + refundGift || sum(gifts) !== refundGift) {
    return fail('退货明细与主单退款金额不一致，请核对单据')
  }
  // 无预存款退款时，接口已经提供每行毛额和应退赠送，无需再次分摊。
  if (refundPrepay === 0n) {
    return gifts.some((gift, index) => gift > gross[index])
      ? fail('明细应退赠送超过退货总额，请核对单据')
      : success(gross.map((value, index) => value - gifts[index]))
  }
  if (!returnSourceId(scene, header)) return fail('缺少关联原订单，无法计算预存款退款')
  if (!source) return fail('正在读取原订单退款分摊信息')
  if (restricted(source)) return fail('原订单部分金额字段受权限限制，无法计算')
  const sourceId = returnSourceId(scene, header)
  const orderKey = sales ? 'sales_order_id' : 'purchase_order_id'
  if (!sourceId || String(source[orderKey] ?? '') !== sourceId) return fail('缺少匹配的原订单，无法计算')
  const originalPrepay = amountCents(source.use_prepayment_amount)
  const originalGift = amountCents(source.use_gift_amount)
  const originalAmount = amountCents(source[sales ? 'total_sales_amount' : 'order_amount'])
  const originalTax = sales ? amountCents(source.total_tax_amount) : 0n
  const rounding = amountCents(source.rounding_amount)
  if (originalPrepay === null || originalGift === null || originalAmount === null || originalTax === null || rounding === null) {
    return fail('原订单金额字段不完整，无法计算')
  }
  const denominator = originalAmount + originalTax - rounding - originalGift
  if (denominator <= 0n) return fail('原订单无可分摊金额，请核对退款信息')
  const itemKey = sales ? 'sales_order_item_id' : 'purchase_order_item_id'
  const sourceRows = new Map<string, Row>((Array.isArray(source.items) ? source.items : []).map((row: Row) => [String(row[itemKey]), row]))
  const calcGifts: bigint[] = [], calcPrepays: bigint[] = []
  for (let index = 0; index < rows.length; index++) {
    const item = sourceRows.get(String(rows[index][itemKey]))
    if (!item) return fail('缺少关联的原订单明细，无法计算')
    const payable = amountCents(item[sales ? 'line_receivable_amount' : 'payable_amount'])
    const gift = amountCents(item.line_use_gift_amount)
    if (payable === null || gift === null || gift > payable) return fail('原订单明细金额缺失或异常，无法计算')
    // 后端当前将比例也 quantize(0.01)，必须按同一顺序舍入，不能用未舍入的比例替代。
    const ratio = payable > 0n ? halfUp(gross[index] * 100n, payable) : 0n
    if (ratio > 100n) return fail('退货金额超过原明细金额，请核对单据')
    const allocated = payable > 0n ? halfUp(originalPrepay * (payable - gift), denominator) : 0n
    calcGifts.push(halfUp(gift * ratio, 100n))
    calcPrepays.push(halfUp(allocated * ratio, 100n))
  }
  // 复现后端的资源总额保护：先按赠送升序回缩，不足再缩预存款。
  let over = sum(calcGifts) + sum(calcPrepays) - sum(gross)
  const indexes = rows.map((_, index) => index).sort((a, b) => calcGifts[a] === calcGifts[b] ? a - b : calcGifts[a] < calcGifts[b] ? -1 : 1)
  for (const resource of [calcGifts, calcPrepays]) {
    for (const index of indexes) {
      if (over <= 0n) break
      const shrink = resource[index] < over ? resource[index] : over
      resource[index] -= shrink
      over -= shrink
    }
  }
  if (sum(calcPrepays) !== refundPrepay || calcGifts.some((value, index) => value !== gifts[index])) {
    return fail('原订单分摊结果与退货单不一致，请刷新或核对原订单')
  }
  const values = gross.map((value, index) => value - gifts[index] - calcPrepays[index])
  if (values.some(value => value < 0n) || sum(values) !== target) return fail('明细退款金额无法与主单对齐，请核对单据')
  return success(values)
}
