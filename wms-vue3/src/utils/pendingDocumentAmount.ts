export const PENDING_AMOUNT_HEADER_TIP = '仅审核通过后有效，- 表示尚未生成'

function hasAmount(value: unknown): boolean {
  return (typeof value === 'string' || typeof value === 'number')
    && String(value).trim() !== '' && Number.isFinite(Number(value))
}

export function formatDocumentAmount(value: unknown): string {
  return hasAmount(value)
    ? Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '-'
}

/** 审核状态决定金额是否有效，不能用金额是否为零判断。 */
export function pendingAmountHint(value: unknown, auditStatus: unknown): string {
  if (String(auditStatus) !== '1') return '审核通过后生成该金额'
  if (!hasAmount(value)) return '暂未返回金额，请刷新后重试'
  return ''
}

export function formatPendingDocumentAmount(value: unknown, auditStatus: unknown): string {
  if (pendingAmountHint(value, auditStatus)) return '-'
  return formatDocumentAmount(value)
}
