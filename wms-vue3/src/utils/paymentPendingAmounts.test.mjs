import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadPaymentPendingAmounts } from './paymentPendingAmounts.ts'
const row = (id, extra = {}) => ({ purchase_order_id: id, payment_amount: '30.00', order_amount: '400.00', po_payment_method: 'CASH', ...extra })
const order = (id, amount, supplier = 's1') => ({ purchase_order_id: id, supplier_id: supplier, pending_payable_amount: amount })
const page = (list, total = list.length, page_size = 100) => ({ data: { list, total, page_size } })

test('重复订单合并查询，读取真实待付370，保持原付款30且不修改源数据', async () => {
  const rows = [row('p1'), row('p1')], calls = []
  const result = await loadPaymentPendingAmounts(rows, 's1', async params => { calls.push(params); return page([order('p1', '370.00')]) })
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0], { supplier_id: 's1', settlement_type: 'OTHER', search_field: '[]', search_value: '{}', page: 1, page_size: 100 })
  assert.equal(result[0].pending_payable_amount, '370.00'); assert.equal(result[1].pending_payable_amount, '370.00')
  assert.equal(result[0].payment_amount, '30.00'); assert.equal(rows[0].pending_payable_amount, undefined)
})

test('按响应页大小继续翻页，匹配采购订单ID后停止', async () => {
  const calls = []
  const result = await loadPaymentPendingAmounts([row('p2')], 's1', async params => { calls.push(params); return page([order(params.page === 1 ? 'p-other' : 'p2', '12.00')], 3, 1) })
  assert.deepEqual(calls.map(c => [c.page, c.page_size]), [[1, 100], [2, 1]])
  assert.equal(result[0].pending_payable_amount, '12.00')
})

test('月结与非月结分别查询，供应商及订单ID均需匹配', async () => {
  const calls = []
  const result = await loadPaymentPendingAmounts([row('cash'), row('monthly', { po_payment_method: 'MONTHLY' })], 's1', async params => {
    calls.push(params)
    return page(params.settlement_type === 'MONTHLY' ? [order('monthly', '88')] : [order('cash', '999', 'other-supplier')])
  })
  assert.deepEqual(calls.map(c => c.settlement_type).sort(), ['MONTHLY', 'OTHER'])
  assert.equal(result[0].pending_payable_amount, undefined); assert.equal(result[1].pending_payable_amount, '88')
})

test('查询失败或未返回订单均为未知，不当成0或回退订单总额', async () => {
  for (const fetch of [async () => { throw new Error('403') }, async () => page([])]) {
    const result = await loadPaymentPendingAmounts([row('p1', { pending_payable_amount: '400' })], 's1', fetch)
    assert.equal(result[0].pending_payable_amount, undefined)
  }
})

test('保留接口明确返回的零值，过滤空白、null、负数及非法数值', async () => {
  for (const value of ['0.00', 0, '', ' ', null, '-1', 'NaN', 'Infinity']) {
    const result = await loadPaymentPendingAmounts([row('p1')], 's1', async () => page([order('p1', value)]))
    assert.equal(result[0].pending_payable_amount, value === '0.00' || value === 0 ? String(value) : undefined)
  }
})
