/**
 * 供应商余额/授信/赠送流水「业务类型」统一中文映射。
 *
 * 后端只返回 biz_type 编码（SUPPLIER_CREATE、PURCHASE_ORDER_AUDIT 等），
 * 供应商授信明细 / 赠送金额明细共用 pur_supplier_balance_log，
 * 页面直接展示编码不符合中文习惯。这里集中维护编码 → 中文名，
 * 未知编码原样返回，避免以后新增业务类型时显示成空白。
 */
const BIZ_TYPE_LABELS: Record<string, string> = {
  SUPPLIER_CREATE: '供应商创建',
  SUPPLIER_CREDIT_MANUAL: '手动调整授信',
  SUPPLIER_GIFT_MANUAL: '手动调整赠送金额',
  PURCHASE_ORDER_AUDIT: '采购订单审核',
  PURCHASE_ORDER_DE_AUDIT: '采购订单反审核',
  PAYMENT_ORDER_CREATE: '付款单创建',
  PAYMENT_ORDER_ITEM_ADD: '付款单明细新增',
  PAYMENT_ORDER_ITEM_UPDATE: '付款单明细修改',
  PAYMENT_ORDER_ITEM_DELETE: '付款单明细删除',
  PAYMENT_ORDER_VOID: '付款单作废',
  MONTHLY_PAYMENT_CREATE: '月结付款单创建',
  MONTHLY_PAYMENT_ITEM_ADD: '月结付款单明细新增',
  MONTHLY_PAYMENT_ITEM_UPDATE: '月结付款单明细修改',
  MONTHLY_PAYMENT_ITEM_DELETE: '月结付款单明细删除',
  MONTHLY_PAYMENT_VOID: '月结付款单作废',
  PREPAYMENT_ORDER_CREATE: '预付款单创建',
  PREPAYMENT_ORDER_VOID: '预付款单作废',
  PREPAYMENT_ITEM_ADD: '预付款单明细新增',
  PREPAYMENT_ITEM_UPDATE: '预付款单明细修改',
  PREPAYMENT_ITEM_DELETE: '预付款单明细删除',
  CREDIT_PAYMENT_ORDER_CREATE: '挂账付款单创建',
  CREDIT_PAYMENT_ORDER_ITEM_ADD: '挂账付款单明细新增',
  CREDIT_PAYMENT_ORDER_ITEM_UPDATE: '挂账付款单明细修改',
  CREDIT_PAYMENT_ORDER_ITEM_DELETE: '挂账付款单明细删除',
  CREDIT_PAYMENT_ORDER_VOID: '挂账付款单作废',
  OTHER_PAYMENT_SUPPLIER_PAYMENT: '其他付款-供应商付款',
  OTHER_PAYMENT_UPDATE_ROLLBACK: '其他付款更新回滚',
  OTHER_PAYMENT_VOID_ROLLBACK: '其他付款作废回滚',
  OTHER_RECEIPT_PURCHASE_REFUND: '其他收款-采购退款',
  OTHER_RECEIPT_SUPPLIER_RECEIPT: '其他收款-供应商收款',
  OTHER_RECEIPT_CREDIT_REFUND: '其他收款-挂账退款',
  OTHER_RECEIPT_UPDATE_BALANCE: '其他收款更新-余额调整',
  OTHER_RECEIPT_UPDATE_CREDIT: '其他收款更新-授信调整',
  OTHER_RECEIPT_UPDATE_REFUND: '其他收款更新-退款调整',
  OTHER_RECEIPT_VOID: '其他收款作废',
  OTHER_RECEIPT_DELETE: '其他收款删除',
}

/** 业务类型编码 → 中文名；未知编码原样返回 */
export function supplierBalanceBizTypeLabel(value: unknown): string {
  const code = String(value ?? '').trim()
  if (!code) return '-'
  return BIZ_TYPE_LABELS[code] || code
}
