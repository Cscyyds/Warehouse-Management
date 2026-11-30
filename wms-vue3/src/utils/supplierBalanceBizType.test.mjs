import { test } from 'node:test'
import assert from 'node:assert/strict'
import { supplierBalanceBizTypeLabel } from './supplierBalanceBizType.ts'

test('供应商流水业务类型映射为中文，未知编码原样保留', () => {
  assert.equal(supplierBalanceBizTypeLabel('SUPPLIER_CREATE'), '供应商创建')
  assert.equal(supplierBalanceBizTypeLabel('SUPPLIER_CREDIT_MANUAL'), '手动调整授信')
  assert.equal(supplierBalanceBizTypeLabel('SUPPLIER_GIFT_MANUAL'), '手动调整赠送金额')
  assert.equal(supplierBalanceBizTypeLabel('PURCHASE_ORDER_AUDIT'), '采购订单审核')
  assert.equal(supplierBalanceBizTypeLabel('PURCHASE_ORDER_DE_AUDIT'), '采购订单反审核')
  assert.equal(supplierBalanceBizTypeLabel('OTHER_RECEIPT_PURCHASE_REFUND'), '其他收款-采购退款')
  assert.equal(supplierBalanceBizTypeLabel('OTHER_PAYMENT_SUPPLIER_PAYMENT'), '其他付款-供应商付款')
  assert.equal(supplierBalanceBizTypeLabel('FUTURE_UNKNOWN_CODE'), 'FUTURE_UNKNOWN_CODE')
  assert.equal(supplierBalanceBizTypeLabel(''), '-')
  assert.equal(supplierBalanceBizTypeLabel(null), '-')
})
