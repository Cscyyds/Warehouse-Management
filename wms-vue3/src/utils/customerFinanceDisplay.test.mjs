import { test } from 'node:test'
import assert from 'node:assert/strict'
import { customerFinanceBusinessType } from './customerFinanceDisplay.ts'
import { nativeActionBlocker } from './nativeActionBlocker.ts'

test('赠送初始化、调整、使用和退回均映射中文，未知和空类型有兜底', () => {
  for (const value of ['CUSTOMER_CREATE_INITIAL', 'CUSTOMER_GIFT_MANUAL', 'SALES_ORDER_AUDIT', 'SALES_ORDER_DE_AUDIT']) {
    assert.match(customerFinanceBusinessType(value), /[\u3400-\u9fff]/)
    assert.doesNotMatch(customerFinanceBusinessType(value), /[A-Z_]/)
  }
  assert.equal(customerFinanceBusinessType('UNKNOWN'), '其他业务')
  assert.equal(customerFinanceBusinessType(null), '—')
})

test('发送失败优先保留后端具体数量原因，兼容原因编码和缺失数据', () => {
  const message = '产品 A-01 需求 10 件，可用 2 件，库存不足'
  assert.equal(nativeActionBlocker({ blocked_reason_messages: { send: message } }, 'send'), message)
  assert.match(nativeActionBlocker({ blocked_reasons: { send: 'WAREHOUSE_STOCK_INSUFFICIENT' } }, 'send'), /库存不足/)
  assert.equal(nativeActionBlocker({ blocked_reasons_messages: { audit: '无有效明细' } }, 'approve'), '无有效明细')
  assert.equal(nativeActionBlocker({}, 'send'), undefined)
})
