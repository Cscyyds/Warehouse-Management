import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hasSufficientPurchaseReturnDeduction as sufficient, getRequiredPurchaseReturnDeductionQty as required, getPurchaseReturnDeductionStatus as status } from './purchaseReturnDeduction.ts'

const saved = { purchase_return_item_id: 'ret-item', purchase_order_item_id: 'po-item', planned_return_qty: '10.0000', return_qty: '10.0000', warehouse_out_qty: '6.0000', actual_return_qty: '0.0000' }

test('已有明细按实际冲减数量显示，不依赖详情未返回的草稿字段', () => {
  assert.equal(status({ ...saved, deducted_receipt_qty: '4.0000' }), '已冲减')
  assert.equal(status({ ...saved, deducted_receipt_qty: '0.0000' }), '无需冲减')
})
test('剩余量、实际退货及临时冲减选择不覆盖已有行的冲减结果', () => {
  assert.equal(status({ ...saved, return_qty: '0.0000', actual_return_qty: '10.0000', deducted_receipt_qty: '4.0000' }), '已冲减')
  assert.equal(status({ ...saved, remaining: 100, deducted_receipt_qty: 4 }), '已冲减')
  assert.equal(status({ ...saved, deducted_receipt_qty: 0, receipt_item_deductions: [{ deduction_qty: 10 }] }), '无需冲减')
  assert.equal(status({ ...saved, purchase_order_item_id: '', deducted_receipt_qty: 4 }), '已冲减')
})
test('已有行数量缺失、空白或非法时显示待确认，不当作零', () => {
  for (const value of [undefined, null, '', ' ', 'bad', NaN, Infinity, -1, true, [], {}]) {
    assert.equal(status({ ...saved, deducted_receipt_qty: value }), '状态待确认', String(value))
  }
  assert.equal(status({ ...saved, deducted_receipt_qty: '0.0001' }), '已冲减')
})
test('新增行保持无需冲减、待补冲减、已补足三个阶段', () => {
  const draft = { purchase_order_item_id: 'po-item', return_qty: '10', remaining: '6' }
  assert.equal(status({ ...draft, return_qty: '6' }), '无需冲减')
  assert.equal(status(draft), '待补冲减')
  assert.equal(status({ ...draft, receipt_item_deductions: [{ deduction_qty: '3' }] }), '待补冲减')
  assert.equal(status({ ...draft, receipt_item_deductions: [{ deduction_qty: '1.5' }, { deduction_qty: '2.5' }] }), '已补足')
  assert.equal(status({ ...draft, receipt_item_deductions: [{ deduction_qty: 5 }] }), '已补足')
  assert.equal(status({ ...draft, purchase_order_item_id: '' }), '无需冲减')
})
test('新增小数数量以接口四位精度比较，编辑退货量后重新判断', () => {
  const draft = { purchase_order_item_id: 'po-item', return_qty: '0.4', remaining: '0.1', receipt_item_deductions: [{ deduction_qty: '0.3' }] }
  assert.equal(status(draft), '已补足')
  assert.equal(status({ ...draft, return_qty: '0.5' }), '待补冲减')
  assert.equal(status({ ...draft, return_qty: '0.1' }), '无需冲减')
})

test('展示、弹窗所需数量和提交校验共用四位精度口径', () => {
  const row = { return_qty: '0.4', remaining: '0.1', receipt_item_deductions: [{ deduction_qty: '0.3' }] }
  assert.equal(required(row), 0.3)
  assert.equal(sufficient(row), true)
  assert.equal(sufficient({ ...row, return_qty: '0.4001' }), false)
  assert.equal(required(null), 0)
})
