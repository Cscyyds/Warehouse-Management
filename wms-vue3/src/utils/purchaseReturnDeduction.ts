/** 已有行读取实际冲减量；新增行按确认的公式计算空闲量、最少冲减量及超量拦截。 */
export interface PurchaseReturnDeductionRow {
  purchase_return_item_id?: unknown
  purchase_order_item_id?: unknown
  deducted_receipt_qty?: unknown
  return_qty?: unknown
  remaining?: unknown
  qty?: unknown
  received_qty?: unknown
  returned_qty?: unknown
  pending_receipt_qty?: unknown
  pending_return_qty?: unknown
  exception_qty?: unknown
  received_available?: unknown
  receipt_item_deductions?: unknown
}

export function isSavedPurchaseReturnItem(row: PurchaseReturnDeductionRow): boolean {
  return !!String(row.purchase_return_item_id ?? '').trim()
}

function readQuantity(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined
  if (typeof value === 'string' && !value.trim()) return undefined
  const quantity = Number(value)
  return Number.isFinite(quantity) && quantity >= 0 ? quantity : undefined
}

// 接口数量精度为四位小数，以整数比较，避免 0.4 - 0.1 > 0.3 的误判。
function quantityUnits(value: unknown): number | undefined {
  const quantity = readQuantity(value)
  return quantity === undefined ? undefined : Math.round(quantity * 10000)
}

export function getPurchaseReturnIdleQty(row?: PurchaseReturnDeductionRow | null): number | undefined {
  if (!row) return undefined
  const remaining = quantityUnits(row.remaining)
  const receivedAvailable = quantityUnits(row.received_available)
  const pendingReceipt = quantityUnits(row.pending_receipt_qty)
  const exception = quantityUnits(row.exception_qty)
  if (remaining === undefined || receivedAvailable === undefined || pendingReceipt === undefined || exception === undefined) return undefined
  return Math.max(0, remaining - receivedAvailable - pendingReceipt - exception) / 10000
}

/** R > remaining 属于超可退数量，直接拦截；不存在 required。 */
export function isPurchaseReturnQtyExceeded(row?: PurchaseReturnDeductionRow | null): boolean {
  if (!row) return false
  const requested = quantityUnits(row.return_qty)
  const remaining = quantityUnits(row.remaining)
  return requested !== undefined && remaining !== undefined && requested > remaining
}

/** 缺少当前分支必需的字段或 R > remaining 时返回 undefined，不能当成0放行。 */
export function getRequiredPurchaseReturnDeductionQty(row?: PurchaseReturnDeductionRow | null): number | undefined {
  if (!row) return 0
  const requested = quantityUnits(row.return_qty)
  const remaining = quantityUnits(row.remaining)
  if (requested === undefined || remaining === undefined) return undefined
  if (requested > remaining) return undefined
  const receivedAvailable = quantityUnits(row.received_available)
  const idle = quantityUnits(getPurchaseReturnIdleQty(row))
  if (receivedAvailable === undefined || idle === undefined) return undefined
  return Math.max(0, requested - receivedAvailable - idle) / 10000
}

export function getSelectedPurchaseReturnDeductionQty(value: unknown): number {
  const deductions = Array.isArray(value) ? value : []
  return deductions.reduce((sum, item) => sum + (quantityUnits(item?.deduction_qty) ?? 0), 0) / 10000
}

export function hasSufficientPurchaseReturnDeduction(row: PurchaseReturnDeductionRow): boolean {
  const required = quantityUnits(getRequiredPurchaseReturnDeductionQty(row))
  if (required === undefined) return false
  const selected = quantityUnits(getSelectedPurchaseReturnDeductionQty(row.receipt_item_deductions)) ?? 0
  return selected >= required
}

export function getPurchaseReturnDeductionStatus(row: PurchaseReturnDeductionRow) {
  if (isSavedPurchaseReturnItem(row)) {
    const deducted = readQuantity(row.deducted_receipt_qty)
    if (deducted === undefined) return '状态待确认'
    return deducted > 0 ? '已冲减' : '无需冲减'
  }
  // 无采购记录的新增行不允许冲减入库。
  if (!String(row.purchase_order_item_id ?? '').trim()) return '无需冲减'
  if (isPurchaseReturnQtyExceeded(row)) return '超过可退数量'
  const required = getRequiredPurchaseReturnDeductionQty(row)
  if (required === undefined) return '状态待确认'
  if (required === 0) return '无需冲减'
  return hasSufficientPurchaseReturnDeduction(row) ? '已补足' : '待补冲减'
}
