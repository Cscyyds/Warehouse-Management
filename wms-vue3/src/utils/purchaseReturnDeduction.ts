/** 已有退货行读取接口的实际冲减量；新增行校验本次冲减选择。 */
export interface PurchaseReturnDeductionRow {
  purchase_return_item_id?: unknown
  purchase_order_item_id?: unknown
  deducted_receipt_qty?: unknown
  return_qty?: unknown
  remaining?: unknown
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
function quantityUnits(value: unknown): number {
  return Math.round((readQuantity(value) ?? 0) * 10000)
}

export function getRequiredPurchaseReturnDeductionQty(row?: PurchaseReturnDeductionRow | null): number {
  if (!row) return 0
  return Math.max(quantityUnits(row.return_qty) - quantityUnits(row.remaining), 0) / 10000
}

export function hasSufficientPurchaseReturnDeduction(row: PurchaseReturnDeductionRow): boolean {
  const required = Math.max(quantityUnits(row.return_qty) - quantityUnits(row.remaining), 0)
  const deductions = Array.isArray(row.receipt_item_deductions) ? row.receipt_item_deductions : []
  const selected = deductions.reduce((sum, item) => sum + quantityUnits(item?.deduction_qty), 0)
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
  const required = Math.max(quantityUnits(row.return_qty) - quantityUnits(row.remaining), 0)
  if (required === 0) return '无需冲减'
  return hasSufficientPurchaseReturnDeduction(row) ? '已补足' : '待补冲减'
}
