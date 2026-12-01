import { ElMessage } from 'element-plus'
import { get, post, toMultipart } from '@/utils/request'

const DOCUMENTS = {
  purchaseOrder: { base: '/api/v1/tenant-purchase-orders', id: 'purchase_order_id', status: 'is_audited' },
  salesOrder: { base: '/api/v1/tenant-sales-orders', id: 'sales_order_id', status: 'audit_status' },
  customerOrder: { base: '/api/v1/tenant-customer-orders', id: 'customer_order_id', status: 'audit_status' },
  purchaseReconciliation: { base: '/api/v1/tenant-reconciliation', id: 'reconciliation_id', status: 'audit_status' },
  salesReconciliation: { base: '/api/v1/tenant-sales-reconciliation', id: 'reconciliation_id', status: 'audit_status' },
} as const

export type ResettableDocument = keyof typeof DOCUMENTS

/** 仅在内容已保存后调用；以最新详情为准，只将已反审核(2)重置为待审核(0)。 */
export async function resetUnauditedDocumentAfterUpdate(type: ResettableDocument, id: string): Promise<boolean> {
  const document = DOCUMENTS[type]
  try {
    const response = await get<Record<string, unknown>>(`${document.base}/detail`, { [document.id]: id }, { silent: true })
    if (Number(response.data?.[document.status]) !== 2) return false
    await post(`${document.base}/audit`, toMultipart({
      [document.id]: JSON.stringify([id]),
      [document.status]: '0',
    }), { silent: true })
    return true
  } catch (error) {
    // 内容已落库，不能把状态重置失败当成整次保存失败，诱导用户重复新增明细。
    const reason = error instanceof Error ? error.message : ''
    ElMessage.warning({
      message: `单据内容已保存，但自动转为待审核未完成，请刷新核对状态。${reason ? `原因：${reason}` : ''}`,
      duration: 0,
      showClose: true,
    })
    return false
  }
}

/** 多接口保存必须全部完成，才检查和重置状态；保存异常时不发任何重置请求。 */
export async function updateDocumentAndResetAudit<T>(type: ResettableDocument, id: string, update: () => Promise<T>): Promise<T> {
  const result = await update()
  await resetUnauditedDocumentAfterUpdate(type, id)
  return result
}
