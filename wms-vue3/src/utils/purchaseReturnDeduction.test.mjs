import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  getPurchaseReturnIdleQty as idle,
  getRequiredPurchaseReturnDeductionQty as required,
  getPurchaseReturnDeductionStatus as status,
  hasSufficientPurchaseReturnDeduction as sufficient,
  isPurchaseReturnQtyExceeded as exceeded,
} from './purchaseReturnDeduction.ts'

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

const source = {
  purchase_order_item_id: 'poi',
  qty: '100',
  received_qty: '20',
  returned_qty: '0',
  pending_receipt_qty: '80',
  pending_return_qty: '0',
  exception_qty: '0',
  remaining: '100',
  received_available: '20',
}

test('空闲量按 remaining - received_available - pending_receipt_qty - exception_qty 计算', () => {
  assert.equal(idle(source), 0)
  const row = { ...source, return_qty: '30' }
  assert.equal(required(row), 10)
  assert.equal(status(row), '待补冲减')
  assert.equal(status({ ...row, receipt_item_deductions: [{ deduction_qty: '9.9999' }] }), '待补冲减')
  assert.equal(status({ ...row, receipt_item_deductions: [{ deduction_qty: '10' }] }), '已补足')
  assert.equal(status({ ...row, return_qty: '20' }), '无需冲减')
})

test('R > remaining 直接拦截，required 不存在，已选冲减也不能补足', () => {
  const row = { ...source, return_qty: '110', receipt_item_deductions: [{ deduction_qty: 10 }] }
  assert.equal(exceeded(row), true)
  assert.equal(required(row), undefined)
  assert.equal(sufficient(row), false)
  assert.equal(status(row), '超过可退数量')
  assert.equal(required({ purchase_order_item_id: 'poi', return_qty: 110, remaining: 100 }), undefined)
  assert.equal(status({ purchase_order_item_id: 'poi', return_qty: 110, remaining: 100 }), '超过可退数量')
})

test('R 等于 remaining 进入否则分支；超出 0.0001 也拦截', () => {
  assert.equal(required({ ...source, return_qty: '100' }), 80)
  assert.equal(status({ ...source, return_qty: '100' }), '待补冲减')
  assert.equal(exceeded({ ...source, return_qty: '100.0001' }), true)
  assert.equal(required({ ...source, return_qty: '100.0001' }), undefined)
})

test('空闲量不再使用 qty、received_qty、returned_qty、pending_return_qty', () => {
  const row = {
    ...source,
    qty: '999',
    received_qty: '999',
    returned_qty: '999',
    pending_return_qty: '999',
    remaining: '70',
    received_available: '25',
    pending_receipt_qty: '20',
    exception_qty: '5',
    return_qty: '50',
  }
  // 空闲 70-25-20-5=20，最少冲减 50-25-20=5。
  assert.equal(idle(row), 20)
  assert.equal(required(row), 5)
  assert.equal(status({ ...row, return_qty: '45' }), '无需冲减')
  assert.equal(sufficient({ ...row, receipt_item_deductions: [{ deduction_qty: 4 }] }), false)
})

test('空闲量最低为 0；required 使用 received_available 而非 received_qty', () => {
  const floored = { ...source, remaining: '10', received_available: '8', pending_receipt_qty: '5', exception_qty: '1', return_qty: '10' }
  assert.equal(idle(floored), 0)
  assert.equal(required(floored), 2)

  const available = { ...source, received_qty: '100', pending_receipt_qty: '0', received_available: '3', return_qty: '100' }
  assert.equal(idle(available), 97)
  assert.equal(required(available), 0)
  assert.equal(status(available), '无需冲减')
})

test('新增行选择补足、修改数量后实时重新判断', () => {
  const row = { ...source, return_qty: 30, receipt_item_deductions: [{ deduction_qty: 4 }, { deduction_qty: 6 }] }
  assert.equal(status(row), '已补足')
  assert.equal(status({ ...row, return_qty: 31 }), '待补冲减')
  assert.equal(status({ ...row, return_qty: 20 }), '无需冲减')
  assert.equal(status({ ...row, purchase_order_item_id: '' }), '无需冲减')
})

test('小数按四位精度比较，状态和提交校验保持一致', () => {
  const row = {
    ...source,
    remaining: '0.4',
    received_available: '0.1',
    pending_receipt_qty: '0.1',
    exception_qty: '0',
    return_qty: '0.4',
    receipt_item_deductions: [{ deduction_qty: '0.1' }],
  }
  assert.equal(idle(row), 0.2)
  assert.equal(required(row), 0.1)
  assert.equal(status(row), '已补足')
  assert.equal(sufficient(row), true)
  assert.equal(exceeded({ ...row, return_qty: '0.4001' }), true)
  assert.equal(sufficient({ ...row, return_qty: '0.4001' }), false)
  assert.equal(status({ ...row, return_qty: '0.1' }), '无需冲减')
  assert.equal(required(null), 0)
})

test('否则分支缺字段或数值非法时待确认，不使用旧字段回退', () => {
  for (const key of ['return_qty', 'remaining', 'received_available', 'pending_receipt_qty', 'exception_qty']) {
    for (const bad of [undefined, null, '', ' ', 'bad', NaN, Infinity, -1, true]) {
      const row = { ...source, return_qty: 30, [key]: bad, deduction_free_qty: 100, idle_return_qty: 100, received_available_qty: 100 }
      assert.equal(status(row), '状态待确认', key + ':' + String(bad))
      assert.equal(sufficient(row), false)
      assert.equal(required(row), undefined)
    }
  }
})

test('旧空闲量字段缺失不影响新公式', () => {
  const row = { ...source, qty: undefined, received_qty: undefined, returned_qty: undefined, pending_return_qty: undefined, return_qty: 30 }
  assert.equal(idle(row), 0)
  assert.equal(required(row), 10)
})

test('无采购记录退货不进入冲减公式', () => {
  const row = { ...source, purchase_order_item_id: '', return_qty: 110 }
  assert.equal(status(row), '无需冲减')
})
