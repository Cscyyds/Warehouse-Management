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
const source = { purchase_order_item_id: 'poi', qty: '100', received_qty: '20', returned_qty: '0', pending_receipt_qty: '80', pending_return_qty: '0', exception_qty: '0', remaining: '100', received_available: '20' }

test('R小于remaining：待入库不能当成已入库可用量，退30需冲减10', () => {
  const row = { ...source, return_qty: '30' }
  assert.equal(required(row), 10)
  assert.equal(status(row), '待补冲减')
  assert.equal(status({ ...row, receipt_item_deductions: [{ deduction_qty: '9.9999' }] }), '待补冲减')
  assert.equal(status({ ...row, receipt_item_deductions: [{ deduction_qty: '10' }] }), '已补足')
  assert.equal(status({ ...row, return_qty: '20' }), '无需冲减')
})
test('R大于remaining：必须优先使用R-remaining，其他分项不参与', () => {
  const row = { ...source, return_qty: '110' }
  assert.equal(required(row), 10)
  assert.equal(sufficient({ ...row, receipt_item_deductions: [{ deduction_qty: 10 }] }), true)
  assert.equal(required({ purchase_order_item_id: 'poi', return_qty: 110, remaining: 100 }), 10)
  assert.equal(status({ purchase_order_item_id: 'poi', return_qty: 110, remaining: 100 }), '待补冲减')
})
test('R等于remaining：进入否则分支，不能当成无需冲减', () => {
  assert.equal(required({ ...source, return_qty: '100' }), 80)
  assert.equal(status({ ...source, return_qty: '100' }), '待补冲减')
  assert.equal(required({ ...source, return_qty: '100.0001' }), 0.0001)
})
test('空闲量逐项扣除入库、已退、待入库、待退和异常量', () => {
  const row = { ...source, received_qty: 40, returned_qty: 10, pending_receipt_qty: 20, pending_return_qty: 20, exception_qty: 5, remaining: 70, received_available: 25, return_qty: 35 }
  // 空闲100-40-10-20-20-5=5，最少冲减35-25-5=5。
  assert.equal(required(row), 5)
  assert.equal(status({ ...row, return_qty: 30 }), '无需冲减')
  assert.equal(sufficient({ ...row, receipt_item_deductions: [{ deduction_qty: 4 }] }), false)
})
test('空闲量最低为0；使用received_available而非received_qty', () => {
  const row = { ...source, received_qty: 100, pending_receipt_qty: 10, received_available: 3, return_qty: 10 }
  assert.equal(required(row), 7)
})
test('新增行选择补足、修改数量后实时重新判断', () => {
  const row = { ...source, return_qty: 30, receipt_item_deductions: [{ deduction_qty: 4 }, { deduction_qty: 6 }] }
  assert.equal(status(row), '已补足')
  assert.equal(status({ ...row, return_qty: 31 }), '待补冲减')
  assert.equal(status({ ...row, return_qty: 20 }), '无需冲减')
  assert.equal(status({ ...row, purchase_order_item_id: '' }), '无需冲减')
})
test('小数按四位精度比较，状态和提交校验保持一致', () => {
  const row = { ...source, qty: '0.4', received_qty: '0.1', pending_receipt_qty: '0.3', remaining: '1', received_available: '0.1', return_qty: '0.4', receipt_item_deductions: [{ deduction_qty: '0.1' }, { deduction_qty: '0.2' }] }
  assert.equal(required(row), 0.3)
  assert.equal(status(row), '已补足')
  assert.equal(sufficient(row), true)
  assert.equal(sufficient({ ...row, return_qty: '0.4001' }), false)
  assert.equal(status({ ...row, return_qty: '0.1' }), '无需冲减')
  assert.equal(required(null), 0)
})
test('否则分支缺字段或数值非法时待确认，不使用累计入库量或旧自造字段回退', () => {
  for (const key of ['qty', 'received_qty', 'returned_qty', 'pending_receipt_qty', 'pending_return_qty', 'exception_qty', 'remaining', 'received_available']) {
    for (const bad of [undefined, null, '', ' ', 'bad', NaN, Infinity, -1, true]) {
      const row = { ...source, return_qty: 30, [key]: bad, deduction_free_qty: 100, idle_return_qty: 100, received_available_qty: 100 }
      assert.equal(status(row), '状态待确认', key + ':' + String(bad))
      assert.equal(sufficient(row), false)
      assert.equal(required(row), undefined)
    }
  }
})
test('分支判断本身也不将空退货量或空remaining默认为0', () => {
  assert.equal(status({ ...source, return_qty: '' }), '状态待确认')
  assert.equal(status({ ...source, return_qty: 30, remaining: null }), '状态待确认')
})
