import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const root = new URL('../', import.meta.url)
const cache = new Map()
function load(url) {
  if (cache.has(url.href)) return cache.get(url.href)
  const output = {}
  cache.set(url.href, output)
  const js = ts.transpileModule(readFileSync(url, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  new Function('exports', 'require', js)(output, spec => {
    if (spec.startsWith('@/')) return load(new URL(spec.slice(2) + '.ts', root))
    throw new Error(spec)
  })
  return output
}

const catalogue = load(new URL('config/pdfExportOptions.ts', root))
const raw = load(new URL('config/financePdfCatalogue.generated.ts', root)).FINANCE_PDF_CATALOGUE_DATA
const exports = load(new URL('utils/pdfExport.ts', root))
const preview = load(new URL('utils/pdfPreview.ts', root))

test('all eleven catalogues exist and eight financial field sets match the backend contract', () => {
  assert.equal(Object.keys(catalogue.PDF_CATALOGUES).length, 11)
  assert.equal(raw.length, 8)
  for (const row of raw) {
    const configured = catalogue.getPdfCatalogue(row.kind)
    const fields = [...configured.orderFields, ...configured.itemFields]
    assert.deepEqual(new Set(fields.map(field => field.key)), new Set(row.fields.map(field => field.key)))
    assert.equal(new Set(catalogue.allFieldKeys(configured)).size, row.fields.length + 6)
    assert.deepEqual(configured.moneyFields, row.moneyFields)
    for (const section of configured.sections) {
      assert.ok(section.fields.every(key => catalogue.allFieldKeys(configured).includes(key)))
    }
  }
})

test('bound bank account number and opening bank are default-visible independent fields', () => {
  for (const row of raw) {
    const configured = catalogue.getPdfCatalogue(row.kind)
    const shown = catalogue.defaultShownFields(configured)
    assert.ok(shown.includes('order.bank_account_no') && shown.includes('order.bank_name'))
    assert.ok(!configured.moneyFields.includes('order.bank_account_no'))
  }
  const supplier = catalogue.getPdfCatalogue('prepayment')
  assert.ok(!catalogue.defaultShownFields(supplier).includes('items.supplier_bank_account'))
  assert.ok(!catalogue.defaultShownFields(supplier).includes('items.supplier_bank_name'))
})

test('other receipts/payments have no invented item table and show Chinese subtype hints', () => {
  for (const kind of ['otherReceipt', 'otherPayment']) {
    const configured = catalogue.getPdfCatalogue(kind)
    assert.deepEqual(configured.itemFields, [])
    assert.ok(!configured.sections.some(section => section.key === 'items'))
    const refund = configured.orderFields.find(field => field.key === 'order.actual_refund_prepayment')
    assert.ok(refund.note.includes(kind === 'otherReceipt' ? '采购退款' : '销售退款'))
    assert.ok(!refund.note.includes('REFUND'))
  }
})

test('primary amount controls its uppercase copy in notes through the same field key', () => {
  for (const row of raw) {
    const configured = catalogue.getPdfCatalogue(row.kind)
    assert.ok(catalogue.isCrossSectionField(configured, row.primaryAmount))
    assert.ok(configured.moneyFields.includes(row.primaryAmount))
    const snapshot = exports.buildPdfExportSnapshot({ kind: row.kind, billId: 'ID', billNo: 'NO', hideFields: ['document.order_no'] })
    assert.equal(snapshot.fileName, row.title + '.pdf')
  }
})

test('paper orientation is frozen into download and preview and affects request equality', () => {
  const fields = ['order.remark']
  const snapshot = exports.buildPdfExportSnapshot({ kind: 'collectionReceipt', billId: 'ID', billNo: 'NO', hideFields: fields, pageOrientation: 'landscape' })
  fields.push('order.bank_name')
  assert.ok(Object.isFrozen(snapshot) && Object.isFrozen(snapshot.hideFields))
  assert.throws(() => snapshot.hideFields.push('order.bank_account_no'), TypeError)
  assert.equal(exports.snapshotToRequestParams(snapshot).page_orientation, 'landscape')
  const request = preview.snapshotToPreviewRequest(snapshot)
  assert.equal(request.pageOrientation, 'landscape')
  assert.deepEqual(request.hideFields, ['order.remark'])
  assert.equal(preview.isSamePreviewRequest(request, { ...request, pageOrientation: 'portrait' }), false)
  assert.equal(exports.buildPdfExportSnapshot({ kind: 'paymentOrder', billId: 'ID' }).pageOrientation, 'portrait')
})

test('financial UI reproduces purchase/sales grouping without a new amount or direction panel', () => {
  for (const row of raw) {
    const configured = catalogue.getPdfCatalogue(row.kind)
    assert.deepEqual(configured.sections.map(section => section.key), configured.itemFields.length ? ['basic', 'items', 'notes'] : ['basic', 'notes'])
    const basic = configured.sections.find(section => section.key === 'basic')
    assert.ok(basic.fields.includes(row.primaryAmount))
  }
  const dialog = readFileSync(new URL('../components/PdfExportDialog.vue', import.meta.url), 'utf8')
  assert.ok(!dialog.includes('<el-radio-group'))
  assert.ok(!dialog.includes('纸张方向'))
})
