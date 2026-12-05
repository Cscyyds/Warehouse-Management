import { effectivePageSize } from '../api/utils/fetchAllPages.ts'
import type { UnpaidOrderSearchParams } from '../api/modules/finance'

type SourceRow = { purchase_order_id: string; po_payment_method?: string | null }
type PendingPage = { data: { list: Array<{ purchase_order_id: string; supplier_id: string; pending_payable_amount?: unknown }>; total: number; page_size: number } }

/** 只使用财务可付款接口返回的当前待付值；未返回、权限不足及失败均保持未知。 */
export async function loadPaymentPendingAmounts<T extends SourceRow>(
  rows: T[], supplierId: string, fetchPage: (params: UnpaidOrderSearchParams) => Promise<PendingPage>,
): Promise<Array<T & { pending_payable_amount: string | undefined }>> {
  const amounts = new Map<string, string>()
  if (supplierId) await Promise.all((['OTHER', 'MONTHLY'] as const).map(async settlement => {
    const ids = new Set(rows.filter(row => (['MONTHLY', '月结'].includes(row.po_payment_method || '') ? 'MONTHLY' : 'OTHER') === settlement)
      .map(row => row.purchase_order_id).filter(Boolean))
    if (!ids.size) return
    let page = 1, pageSize = 100
    try {
      while (ids.size && page <= 200) {
        const { data } = await fetchPage({ supplier_id: supplierId, settlement_type: settlement,
          search_field: '[]', search_value: '{}', page, page_size: pageSize })
        if (!Array.isArray(data?.list)) return
        pageSize = effectivePageSize(data.page_size, pageSize)
        for (const order of data.list) {
          if (!ids.has(order.purchase_order_id) || order.supplier_id !== supplierId) continue
          ids.delete(order.purchase_order_id)
          const value = order.pending_payable_amount
          if ((typeof value === 'string' || typeof value === 'number') && /^\d+(?:\.\d+)?$/.test(String(value).trim())
            && Number.isFinite(Number(value))) amounts.set(order.purchase_order_id, String(value).trim())
        }
        if (!data.list.length || page * pageSize >= Number(data.total)) break
        page++
      }
    } catch { /* 余额无法核实时展示为空，不能用订单金额或0兜底。 */ }
  }))
  return rows.map(row => ({ ...row, pending_payable_amount: amounts.get(row.purchase_order_id) }))
}
