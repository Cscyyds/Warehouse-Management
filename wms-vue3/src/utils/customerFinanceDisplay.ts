const businessTypes: Record<string, string> = {
  CUSTOMER_CREATE_INITIAL: '客户创建初始化',
  CUSTOMER_IMPORT_INITIAL: '客户导入初始化',
  CUSTOMER_GIFT_MANUAL: '赠送金额调整',
  CUSTOMER_CREDIT_MANUAL: '授信调整',
  CUSTOMER_PREPAYMENT_MANUAL: '预存款调整',
  SALES_ORDER: '销售订单',
  SALES_ORDER_AUDIT: '销售订单审核',
  SALES_ORDER_DE_AUDIT: '销售订单反审核',
  SALES_ORDER_ITEM_CREATE: '销售明细新增',
  SALES_ORDER_ITEM_UPDATE: '销售明细修改',
  SALES_ORDER_ITEM_DELETE: '销售明细删除',
  PRECOLLECTION_ORDER_CREATE: '预存款单创建',
  PRECOLLECTION_ORDER_VOID: '预存款单作废',
  PRECOLLECTION_ITEM_ADD: '预存款明细新增',
  PRECOLLECTION_ITEM_UPDATE: '预存款明细修改',
  PRECOLLECTION_ITEM_DELETE: '预存款明细删除',
  OTHER_PAYMENT_SALES_REFUND: '销售退款',
  OTHER_PAYMENT_VOID: '其他付款单作废',
  OTHER_RECEIPT: '其他收款单',
  OTHER_RECEIPT_CUSTOMER_RECEIPT: '客户收款',
  COLLECTION_RECEIPT: '收款单',
  COLLECTION_RECEIPT_CREATE: '收款单创建',
  COLLECTION_RECEIPT_VOID: '收款单作废',
  MONTHLY_COLLECTION: '月结收款',
  MONTHLY_RECEIPT: '月结收款',
  RETURN: '退货',
  CREDIT_ADJUST: '授信调整',
  GIFT_ADJUST: '赠送调整',
  PREPAYMENT_ADJUST: '预付款调整',
  LEGACY_BALANCE_ADJUST: '历史余额调整',
}

export function customerFinanceBusinessType(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '—'
  return businessTypes[value] || (/^[\u3400-\u9fff]+$/.test(value) ? value : '其他业务')
}
