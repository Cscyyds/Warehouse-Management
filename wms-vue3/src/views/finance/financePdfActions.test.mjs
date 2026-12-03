import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import * as Vue from 'vue'
import * as apiErrors from '../../utils/apiError.ts'
import * as binaryDownload from '../../utils/binaryDownload.ts'

const root = new URL('../../', import.meta.url)
const methods = {
  collectionReceipt: 'printCollectionReceiptPdf', monthlyReceipt: 'printMonthlyReceiptOrderPdf',
  precollection: 'printPrecollectionOrderPdf', otherReceipt: 'printOtherReceiptPdf',
  paymentOrder: 'printPaymentOrderPdf', monthlyPayment: 'printMonthlyPaymentOrderPdf',
  prepayment: 'printPrepaymentOrderPdf', otherPayment: 'printOtherPaymentPdf',
}
const originalMethods = { purchase: 'printPurchaseOrderPdf', sales: 'printSalesOrderPdf', customerOrder: 'printCustomerOrderPdf' }

function harness(kind = 'collectionReceipt') {
  const env = { session: { kind: 'wms', token: 'SESSION-A', company_id: 'TENANT-A', operator_id: 'USER-A' },
    saved: [], errors: [], success: [], pending: [], hooks: {}, started: 0, finished: 0 }
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  globalThis.document = { body: { appendChild() {} }, createElement: () => ({ click() { env.saved.push(this.download) }, remove() {} }) }
  const cache = new Map()
  function load(url) {
    if (cache.has(url.href)) return cache.get(url.href)
    const output = {}
    cache.set(url.href, output)
    const code = ts.transpileModule(readFileSync(url, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
    const require = spec => {
      if (spec === 'vue') return { ...Vue,
        onActivated: fn => { env.hooks.activate = fn }, onDeactivated: fn => { env.hooks.deactivate = fn },
        onBeforeUnmount: fn => { env.hooks.unmount = fn },
      }
      if (spec === '@/utils/session') return { activeSession: () => env.session }
      if (spec === '@/api/modules/finance') return Object.fromEntries(Object.values(methods).map(method => [method,
        (id, options) => new Promise((resolve, reject) => env.pending.push({ method, id, options, resolve, reject }))]))
      if (spec === 'element-plus') return { ElMessage: { success: message => env.success.push(message) } }
      if (spec === '@/utils/errorFeedback') return { showErrorDialog: message => env.errors.push(message) }
      if (spec === './apiError') return apiErrors
      if (spec === './binaryDownload') return binaryDownload
      if (spec.startsWith('@/')) return load(new URL(spec.slice(2) + '.ts', root))
      throw new Error(spec)
    }
    new Function('exports', 'require', code)(output, require)
    return output
  }
  const scope = Vue.effectScope()
  const instance = scope.run(() => kind in methods
    ? load(new URL('composables/useFinancePdfExport.ts', root)).useFinancePdfExport(kind)
    : load(new URL('composables/useDocumentPdfExport.ts', root)).useDocumentPdfExport(kind,
      (id, options) => new Promise((resolve, reject) => env.pending.push({ method: originalMethods[kind], id, options, resolve, reject }))))
  instance.pdfDialogRef.value = { startSubmitting() { env.started++ }, finish() { env.finished++ } }
  const snapshot = (id = 'ID') => load(new URL('utils/pdfExport.ts', root)).buildPdfExportSnapshot({ kind, billId: id, billNo: id, pageOrientation: 'landscape' })
  return { ...instance, env, snapshot, cleanup() {
    env.hooks.unmount?.(); scope.stop()
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
    else delete globalThis.document
  } }
}

for (const [kind, method] of Object.entries({ ...methods, ...originalMethods })) {
  test(kind + ': actual download utility saves the selected document and direction', async () => {
    const h = harness(kind)
    try {
      h.openPdf('ID', 'ID')
      const pending = h.onPdfDialogConfirm(h.snapshot())
      assert.equal(h.env.pending[0].method, method)
      assert.equal(h.env.pending[0].id, 'ID')
      assert.equal(h.env.pending[0].options.page_orientation, 'landscape')
      h.env.pending[0].resolve(new Blob(['%PDF-1.4\n']))
      await pending
      assert.equal(h.env.saved.length, 1)
      assert.equal(h.pdfDialog.value.visible, false)
      assert.equal(h.printingId.value, '')
    } finally { h.cleanup() }
  })
}

test('a server 403 displays one Chinese error and keeps the current dialog for retry', async () => {
  const h = harness()
  try {
    h.openPdf('ID', 'ID')
    const pending = h.onPdfDialogConfirm(h.snapshot())
    h.env.pending[0].reject(Object.assign(new Error('Request failed with status code 403'), {
      response: { data: new Blob([JSON.stringify({ data: { message: '当前角色无权限查看，禁止导出打印' } })], { type: 'application/json' }) },
    }))
    await pending
    assert.equal(h.env.errors.length, 1)
    assert.match(h.env.errors[0], /无权限/)
    assert.equal(h.pdfDialog.value.visible, true)
    assert.equal(h.printingId.value, '')
    assert.deepEqual(h.env.saved, [])
  } finally { h.cleanup() }
})

test('closing and starting a new document makes the previous result and finally harmless', async () => {
  const h = harness()
  try {
    h.openPdf('OLD', 'OLD')
    const old = h.onPdfDialogConfirm(h.snapshot('OLD'))
    h.pdfDialog.value.visible = false
    h.openPdf('NEW', 'NEW')
    const fresh = h.onPdfDialogConfirm(h.snapshot('NEW'))
    h.env.pending[0].resolve(new Blob(['%PDF-1.4\n']))
    await old
    assert.equal(h.printingId.value, 'NEW')
    assert.deepEqual(h.env.saved, [])
    h.env.pending[1].resolve(new Blob(['%PDF-1.4\n']))
    await fresh
    assert.deepEqual(h.env.saved, ['收款单_NEW.pdf'])
  } finally { h.cleanup() }
})

test('switching account during download discards the old file without showing a stale error', async () => {
  const h = harness()
  try {
    h.openPdf('ID', 'ID')
    const pending = h.onPdfDialogConfirm(h.snapshot())
    h.env.session = { ...h.env.session, token: 'SESSION-B', company_id: 'TENANT-B' }
    h.env.pending[0].resolve(new Blob(['%PDF-1.4\n']))
    await pending
    assert.deepEqual(h.env.saved, [])
    assert.deepEqual(h.env.errors, [])
    assert.equal(h.pdfDialog.value.visible, false)
  } finally { h.cleanup() }
})

test('preview normalizes JSON success errors and deactivation drops a valid late PDF', async () => {
  const h = harness()
  try {
    h.openPdf('ID', 'ID')
    const request = { kind: 'collectionReceipt', billId: 'ID', hideFields: [], hideSections: [], pageOrientation: 'auto' }
    const invalid = h.previewPdf(request)
    h.env.pending[0].resolve(new Blob([JSON.stringify({ detail: { message: '无权预览' } })], { type: 'application/json' }))
    await assert.rejects(invalid, /无权预览/)
    assert.deepEqual(h.env.errors, [])
    const stale = h.previewPdf(request)
    h.env.hooks.deactivate()
    h.env.pending[1].resolve(new Blob(['%PDF-1.4\n']))
    await assert.rejects(stale, /单据或会话已变化/)
    assert.equal(h.pdfDialog.value.visible, false)
  } finally { h.cleanup() }
})
