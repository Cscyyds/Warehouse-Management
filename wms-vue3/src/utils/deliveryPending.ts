import type { DeliveryOperationPayload } from '../api/modules/delivery'

/** 按租户、员工和任务隔离；先落盘再提交，不保存令牌。 */
export function deliveryPendingKey(companyId: string, operatorId: string, taskId: string) {
  if (!companyId || !operatorId || !taskId) throw new Error('当前登录身份不完整，请重新登录')
  return `delivery_pending_v1:${encodeURIComponent(companyId)}:${encodeURIComponent(operatorId)}:${encodeURIComponent(taskId)}`
}

export function readDeliveryPending(storage: Storage, key: string, taskId: string): DeliveryOperationPayload | undefined {
  const raw = storage.getItem(key)
  if (!raw) return
  const data = JSON.parse(raw) as DeliveryOperationPayload
  if (data.delivery_task_id !== taskId || !data.request_id || !Number.isInteger(data.expected_version) || !data.action) {
    throw new Error('未确认操作记录异常，请联系管理员核查，勿重复操作')
  }
  return data
}

export function deliveryResultUnknown(error: unknown) {
  const status = (error as { response?: { status?: number } })?.response?.status
  return !status || status >= 500 || status === 408
}
