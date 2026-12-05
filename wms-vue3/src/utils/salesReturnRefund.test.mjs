import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

function load(file, dependencies = {}) {
  const code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  new Function('require', 'exports', code)(name => dependencies[name], exports)
  return exports
}
const { formatSalesReturnRefund, salesReturnRefundTotal } = load('./salesReturnRefund.ts', {
  './otherPaymentRefund': load('./otherPaymentRefund.ts'),
})

test('总额包含余额、赠送及预存款，按分精确相加', () => {
  assert.equal(salesReturnRefundTotal({ return_amount: '17.80', refund_gift_amount: '2.20', refund_prepayment_amount: '0.00' }), '20.00')
  assert.equal(salesReturnRefundTotal({ return_amount: '0.10', refund_gift_amount: '0.20', refund_prepayment_amount: '0.01' }), '0.31')
  assert.equal(salesReturnRefundTotal({ return_amount: '0', refund_gift_amount: 0, refund_prepayment_amount: '0.00' }), '0.00')
})

test('缺失或被遮蔽的分项不能拼成看似完整的总额', () => {
  for (const value of [undefined, null, '', '***', '无权限', 'NaN']) {
    assert.equal(salesReturnRefundTotal({ return_amount: '17.80', refund_gift_amount: value, refund_prepayment_amount: '0' }), '-')
    assert.equal(formatSalesReturnRefund(value), '-')
  }
  assert.equal(formatSalesReturnRefund('2.2'), '2.20')
})
