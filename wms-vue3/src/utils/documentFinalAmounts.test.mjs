import { test } from 'node:test'
import assert from 'node:assert/strict'
import { amountCents, allocateAmountCents, calculateDocumentFinalAmounts as calculate, needsReturnSource } from './documentFinalAmounts.ts'

const order = (sales) => ({
  [sales ? 'sales_order_id' : 'purchase_order_id']: 'order-1',
  [sales ? 'total_sales_amount' : 'order_amount']: '300.00',
  total_tax_amount: '0.00', rounding_amount: '0.00',
  use_gift_amount: '30.00', use_prepayment_amount: '54.00',
  [sales ? 'receivable_amount' : 'payable_amount']: '216.00',
  items: [100, 200].map((amount, i) => ({
    [sales ? 'sales_order_item_id' : 'purchase_order_item_id']: `item-${i}`,
    [sales ? 'line_receivable_amount' : 'payable_amount']: `${amount}.00`,
    line_use_gift_amount: `${amount / 10}.00`,
  })),
})
const returned = (sales) => ({
  [sales ? 'sales_order_id' : 'purchase_order_id']: 'order-1',
  [sales ? 'return_method' : 'payment_method_value']: 'RETURN_AND_REFUND',
  return_amount: '72.00', refund_prepayment_amount: '18.00', refund_gift_amount: '10.00',
  items: [0, 1].map(i => ({
    [sales ? 'sales_order_item_id' : 'purchase_order_item_id']: `item-${i}`,
    [sales ? 'amount' : 'return_amount']: sales ? '45.00' : '50.00',
    return_tax_amount: '5.00', return_gift_amount: '5.00',
    // 仓库可能已操作完：不能再用剩余退货数量反推已保存的行金额。
    return_qty: '0', planned_return_qty: '10', return_price: '5.00',
  })),
})

test('金额以整数分读取；缺失、权限裁剪、非法及超出接口精度不默认为零', () => {
  assert.equal(amountCents('10000000000000000.01'), 1000000000000000001n)
  assert.equal(amountCents('0.10'), 10n)
  for (const invalid of [null, undefined, '', ' ', 'NaN', NaN, Infinity, -1, '1.001', true]) assert.equal(amountCents(invalid), null)
})

for (const sales of [true, false]) {
  const scene = sales ? 'salesOrder' : 'purchaseOrder'
  const returnScene = sales ? 'salesReturn' : 'purchaseReturn'
  test(`${scene}：按扣赠送后的权重分摊预付款，合计与主单精确一致`, () => {
    assert.deepEqual(calculate(scene, order(sales)), { values: ['72.00', '144.00'], total: '216.00', message: '' })
  })
  test(`${scene}：税额与抹零已计入行应付，不能重复加减`, () => {
    const data = order(sales)
    data.items[0][sales ? 'line_receivable_amount' : 'payable_amount'] = '110.00'
    data[sales ? 'receivable_amount' : 'payable_amount'] = '226.00'
    data.total_tax_amount = '13.00'; data.rounding_amount = '3.00'
    assert.equal(calculate(scene, data).total, '226.00')
  })
  test(`${scene}：缺金额、赠送超过行金额或主单不一致时不给出虚假数字`, () => {
    for (const mutate of [
      d => delete d.items[0].line_use_gift_amount,
      d => delete d.use_prepayment_amount,
      d => { d.items[0].line_use_gift_amount = '101.00' },
      d => { d[sales ? 'receivable_amount' : 'payable_amount'] = '215.99' },
    ]) {
      const data = order(sales); mutate(data)
      assert.equal(calculate(scene, data).total, null)
    }
  })
  test(`${returnScene}：按原单逐行拆分退款，使用已保存的行金额而非剩余数量`, () => {
    const header = returned(sales)
    const before = JSON.stringify([header, order(sales)])
    assert.deepEqual(calculate(returnScene, header, order(sales)), { values: ['36.00', '36.00'], total: '72.00', message: '' })
    assert.equal(JSON.stringify([header, order(sales)]), before)
    assert.equal(needsReturnSource(returnScene, header), true)
  })
  test(`${returnScene}：复现后端退货比例先舍入到两位的顺序`, () => {
    const header = returned(sales)
    header.items = [header.items[0]]
    header.items[0][sales ? 'amount' : 'return_amount'] = sales ? '28.33' : '33.33'
    header.items[0].return_gift_amount = '3.30'
    header.refund_gift_amount = '3.30'; header.refund_prepayment_amount = '5.94'; header.return_amount = '24.09'
    assert.equal(calculate(returnScene, header, order(sales)).total, '24.09')
  })
  test(`${returnScene}：仅退款不乘零数量；无预存款不额外读取原单`, () => {
    const header = returned(sales)
    header[sales ? 'return_method' : 'payment_method_value'] = 'REFUND_ONLY'
    header.refund_prepayment_amount = '0.00'; header.return_amount = '90.00'
    assert.equal(needsReturnSource(returnScene, header), false)
    assert.deepEqual(calculate(returnScene, header).values, ['45.00', '45.00'])
  })
  test(`${returnScene}：仅退货清零，无原订单时纯余额退款`, () => {
    const header = returned(sales)
    header[sales ? 'return_method' : 'payment_method_value'] = 'RETURN_ONLY'
    header.return_amount = header.refund_prepayment_amount = header.refund_gift_amount = '0.00'
    assert.deepEqual(calculate(returnScene, header).values, ['0.00', '0.00'])
    delete header[sales ? 'sales_order_id' : 'purchase_order_id']
    header[sales ? 'return_method' : 'payment_method_value'] = 'RETURN_AND_REFUND'
    header.return_amount = '100.00'
    header.items.forEach(row => { row.return_gift_amount = '0.00' })
    assert.equal(calculate(returnScene, header).total, '100.00')
  })
  test(`${returnScene}：原单查询失败、缺字段或原单变化不能硬凑主单金额`, () => {
    const header = returned(sales), source = order(sales)
    assert.equal(calculate(returnScene, header).total, null)
    delete source.items[0].line_use_gift_amount
    assert.equal(calculate(returnScene, header, source).total, null)
    source.items[0].line_use_gift_amount = '11.00'
    assert.equal(calculate(returnScene, header, source).total, null)
  })
  test(`${returnScene}：小额资源舍入溢出时按后端顺序回缩赠送，不产生负退款`, () => {
    const header = returned(sales), source = order(sales)
    source[sales ? 'total_sales_amount' : 'order_amount'] = '0.04'
    source.use_gift_amount = source.use_prepayment_amount = '0.02'
    source.items.forEach(row => {
      row[sales ? 'line_receivable_amount' : 'payable_amount'] = '0.02'
      row.line_use_gift_amount = '0.01'
    })
    header.return_amount = header.refund_gift_amount = '0.00'
    header.refund_prepayment_amount = '0.02'
    header.items.forEach(row => {
      row[sales ? 'amount' : 'return_amount'] = '0.01'
      row.return_tax_amount = row.return_gift_amount = '0.00'
    })
    assert.deepEqual(calculate(returnScene, header, source).values, ['0.00', '0.00'])
  })
  test(`${returnScene}：响应明确标记敏感限制时不使用保留的金额推算`, () => {
    const header = returned(sales), source = order(sales)
    source.restricted_sensitive_fields = [{ param_names: ['items[].line_use_gift_amount'] }]
    assert.equal(calculate(returnScene, header, source).total, null)
    delete source.restricted_sensitive_fields
    header.restricted_sensitive_fields = [{ param_names: ['return_amount'] }]
    assert.equal(needsReturnSource(returnScene, header), false)
    assert.equal(calculate(returnScene, header, source).total, null)
  })
}

test('零金额、全部抵扣和分币尾差保持精确且不会产生负明细', () => {
  assert.deepEqual(allocateAmountCents([1n, 1n, 1n, 0n], 1n), [1n, 0n, 0n, 0n])
  assert.deepEqual(allocateAmountCents([1n, 1n, 1n], 2n), [1n, 1n, 0n])
  assert.deepEqual(allocateAmountCents([1n, 2n], 3n), [1n, 2n])
  assert.deepEqual(allocateAmountCents([0n, 0n], 0n), [0n, 0n])
  assert.equal(allocateAmountCents([1n], 2n), null)
})

test('10000组确定性随机分摊：合计恰等于预付款且每行抵扣不超过净额', () => {
  let seed = 42
  const random = max => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % max }
  for (let i = 0; i < 10000; i++) {
    const weights = Array.from({ length: random(40) + 1 }, () => BigInt(random(100000)))
    const total = weights.reduce((a, b) => a + b, 0n), amount = BigInt(random(Number(total) + 1))
    const allocation = allocateAmountCents(weights, amount)
    assert.equal(allocation.reduce((a, b) => a + b, 0n), amount)
    assert.ok(allocation.every((value, index) => value >= 0n && value <= weights[index]))
  }
})
