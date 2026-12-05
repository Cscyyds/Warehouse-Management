const reasons: Record<string, string> = {
  WAREHOUSE_STOCK_INSUFFICIENT: '商品仓库库存不足，无法发送仓库，请补足库存或调整单据数量',
  RESERVATION_STATE_MISMATCH: '领料单的库存数据需要核对，请联系管理员',
  PRODUCT_NOT_FOUND: '关联商品不存在、已删除或已停用，请核对商品资料',
  PRODUCT_NOT_PHYSICAL: '该商品不支持生产出入库，请选择可入库或出库的商品',
  UNIT_NOT_FOUND: '商品的计量单位不存在或已失效，请维护后重试',
  SEND_STATE_CONFLICT: '单据须审核通过、有有效明细且未发送仓库，请核对单据状态',
  AUDIT_STATE_CONFLICT: '单据当前无法审核，请核对审核状态、仓库状态和明细',
  DOCUMENT_NOT_EDITABLE: '当前单据状态不允许此操作，请刷新单据并核对状态',
}

export function nativeActionBlocker(bill: {
  blocked_reason_messages?: Record<string, string>
  blocked_reasons_messages?: Record<string, string>
  blocked_reasons?: Record<string, string>
}, action: string): string | undefined {
  const key = action === 'approve' ? 'audit' : action
  return bill.blocked_reasons_messages?.[key] || bill.blocked_reason_messages?.[key]
    || reasons[bill.blocked_reasons?.[key] || '']
}
