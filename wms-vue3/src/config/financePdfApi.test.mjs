import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import axios from 'axios'

const root = new URL('../', import.meta.url)
const cache = new Map()
const requests = []
function load(url) {
  if (cache.has(url.href)) return cache.get(url.href)
  const output = {}
  cache.set(url.href, output)
  const compiled = ts.transpileModule(readFileSync(url, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  const require = spec => {
    if (spec === '@/utils/request') return {
      get(path, params, config) { requests.push({ path, params, config }); return Promise.resolve(new Blob(['%PDF-1.4\n'])) },
      post() {}, toMultipart() {}, toFormData() {},
    }
    if (spec.startsWith('@/')) return load(new URL(spec.slice(2) + '.ts', root))
    throw new Error('Unexpected dependency: ' + spec)
  }
  new Function('exports', 'require', compiled)(output, require)
  return output
}

const api = load(new URL('api/modules/finance.ts', root))
const cases = [
  ['printCollectionReceiptPdf', 'receipt_id', 'collection-receipts'],
  ['printMonthlyReceiptOrderPdf', 'monthly_receipt_id', 'monthly-receipt-orders'],
  ['printPrecollectionOrderPdf', 'precollection_order_id', 'precollection-orders'],
  ['printOtherReceiptPdf', 'other_receipt_id', 'other-receipts'],
  ['printPaymentOrderPdf', 'payment_order_id', 'payment-orders'],
  ['printMonthlyPaymentOrderPdf', 'monthly_payment_id', 'monthly-payment-orders'],
  ['printPrepaymentOrderPdf', 'prepayment_order_id', 'prepayment-orders'],
  ['printOtherPaymentPdf', 'other_payment_id', 'other-payments'],
]

for (const [name, idParam, base] of cases) {
  test(name + ' uses the correct ID, Blob transport and repeated standard query keys', async () => {
    const fields = ['order.bank_account_no', 'order.remark']
    const result = await api[name]('id/%+1', { hide_fields: fields, hide_sections: ['notes'], page_orientation: 'landscape' })
    const request = requests.at(-1)
    fields.push('order.bank_name')
    assert.equal(request.path, `/api/v1/tenant-finance/${base}/print/pdf`)
    assert.equal(request.config.responseType, 'blob')
    assert.equal(request.config.silent, true)
    const uri = axios.getUri({ url: request.path, params: request.params, ...request.config })
    const params = new URL(uri, 'https://fixture.invalid').searchParams
    assert.equal(params.get(idParam), 'id/%+1')
    assert.deepEqual(params.getAll('hide_fields'), ['order.bank_account_no', 'order.remark'])
    assert.deepEqual(params.getAll('hide_sections'), ['notes'])
    assert.equal(params.get('page_orientation'), 'landscape')
    assert.ok(!uri.includes('%5B') && !uri.includes('%2C'))
    assert.ok((await result.text()).startsWith('%PDF'))
  })
}

test('old one-argument calls keep their defaults', async () => {
  await api.printPaymentOrderPdf('ID')
  assert.deepEqual(requests.at(-1).params, { payment_order_id: 'ID' })
})
