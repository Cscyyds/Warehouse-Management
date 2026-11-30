import { normalizeApiError } from './apiError.ts'
import { serverErrorStatus } from './serverErrorDisplay.ts'
import type { DeliveryAction } from '../api/modules/delivery'

export function deliveryCompletionIssue(action: DeliveryAction, details: { load_status: string }[]): string {
  if (action !== 'COMPLETE_LOADING') return ''
  if (!details.length) return '当前任务尚未添加销售订单，请先追加订单并逐单确认装车。'
  const count = details.filter(row => row.load_status !== 'CONFIRMED').length
  return count ? `还有 ${count} 张销售订单未确认装车，请先核对并完成确认。` : ''
}

/** 兼容 WMS data.message 与 FastAPI detail；技术标识仅留在交互层。 */
export function deliveryFailureMessage(error: unknown): string {
  const value = error as { response?: { status?: number; data?: unknown } }
  const raw = value?.response?.data
  const body = raw && typeof raw === 'object' ? raw as { data?: unknown } : undefined
  const message = normalizeApiError(typeof body?.data === 'string' ? { detail: body.data } : raw, '操作未能完成，请稍后重试。').message
  if (serverErrorStatus(message, value?.response?.status)) return '服务暂时不可用，请稍后重试。'
  if (/request[_\s-]?id|请求号|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/i.test(message)) {
    return '操作信息已变化，请刷新任务后重新核对。'
  }
  return message
}
