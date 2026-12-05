import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'

// Execute the real page handlers and API module with only the network/UI boundaries mocked.
const pageSource = readFileSync(new URL('./PurchaseGenericList.vue', import.meta.url), 'utf8')
const script = parse(pageSource).descriptor.scriptSetup.content
const scriptAst = ts.createSourceFile('purchase-list.ts', script, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
const handlerSource = ['handleBatchAudit', 'handleAuditPreviewConfirm'].map((name) => {
  const node = scriptAst.statements.find((item) => ts.isFunctionDeclaration(item) && item.name?.text === name)
  assert.ok(node, `missing ${name}`)
  return node.getText(scriptAst)
}).join('\n')
const handlerJs = ts.transpileModule(handlerSource, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
const apiSource = readFileSync(new URL('../../api/modules/purchase.ts', import.meta.url), 'utf8')
const apiJs = ts.transpileModule(apiSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText

function createHarness(rows, { rejectPost = false } = {}) {
  const calls = []
  const errors = []
  const successes = []
  let refreshes = 0
  const request = {
    toFormData(data) {
      return new URLSearchParams(Object.entries(data).filter(([, value]) => value !== undefined && value !== null && value !== ''))
    },
    post: async (url, data) => {
      calls.push({ method: 'POST', url, data })
      if (rejectPost) throw new Error('后端拒绝反审核')
      return { data: {} }
    },
    get: async (url, params) => {
      calls.push({ method: 'GET', url, params })
      return { data: { items: [] } }
    },
    toMultipart: () => new FormData(),
  }
  const api = {}
  new Function('require', 'exports', apiJs)((name) => {
    if (name === '@/api/modules/documentPdf') return { requestDocumentPdf: () => assert.fail('审核流程不应请求 PDF') }
    assert.equal(name, '@/utils/request')
    return request
  }, api)
  const context = {
    ...api,
    props: { type: 'order' },
    scene: { value: { idField: 'purchase_order_id' } },
    selectedRows: { value: rows },
    auditPreviewDialog: { submitting: false, ids: [], orderCount: 0, data: null, visible: false, loading: false },
    aggregateAuditPreview: () => ({}),
    showErrorDialog: (message) => errors.push(message),
    ElMessage: { success: (message) => successes.push(message) },
    loadData: () => { refreshes++ },
  }
  const handlers = new Function('context', `with (context) { ${handlerJs}\nreturn { handleBatchAudit, handleAuditPreviewConfirm } }`)(context)
  return { ...handlers, api, context, calls, errors, successes, get refreshes() { return refreshes } }
}

test('已审核采购订单反审核调用独立接口，批量 ID 保持完整', async () => {
  const h = createHarness([
    { purchase_order_id: 'po-1', order_no: 'PO1', is_audited: 1 },
    { purchase_order_id: 'po-2', order_no: 'PO2', is_audited: '1' },
  ])
  await h.handleBatchAudit('未审核')
  assert.equal(h.calls.length, 1)
  assert.equal(h.calls[0].url, '/api/v1/tenant-purchase-orders/unaudit')
  assert.deepEqual(JSON.parse(h.calls[0].data.get('purchase_order_id')), ['po-1', 'po-2'])
  assert.equal(h.calls[0].data.has('is_audited'), false)
  assert.deepEqual(h.successes, ['反审核成功'])
  assert.equal(h.refreshes, 1)
})

test('批量包含待审核或已反审核订单时提示对应单号，整批不提交', async () => {
  const h = createHarness([
    { purchase_order_id: 'po-1', order_no: 'PO1', is_audited: 1 },
    { purchase_order_id: 'po-2', order_no: 'PO202609160001', is_audited: 0 },
    { purchase_order_id: 'po-3', order_no: 'PO3', is_audited: 2 },
  ])
  await h.handleBatchAudit('未审核')
  assert.equal(h.calls.length, 0)
  assert.match(h.errors.join(' '), /PO202609160001/)
  assert.match(h.errors.join(' '), /PO3/)
  assert.equal(h.refreshes, 0)
})

test('状态缺失时交由后端校验，后端拒绝不会显示成功', async () => {
  const h = createHarness([{ purchase_order_id: 'po-1', is_audited: null }], { rejectPost: true })
  await h.handleBatchAudit('未审核')
  assert.equal(h.calls[0].url, '/api/v1/tenant-purchase-orders/unaudit')
  assert.deepEqual(h.successes, [])
  assert.equal(h.refreshes, 0)
})

test('单笔反审核请求只传订单 ID', async () => {
  const h = createHarness([])
  await h.api.unauditPurchaseOrder('po-1')
  assert.equal(h.calls[0].url, '/api/v1/tenant-purchase-orders/unaudit')
  assert.equal(h.calls[0].data.get('purchase_order_id'), 'po-1')
  assert.equal(h.calls[0].data.has('is_audited'), false)
})

test('采购订单审核仍先预览，确认后调用审核接口并传状态 1', async () => {
  const h = createHarness([{ purchase_order_id: 'po-1', is_audited: 0 }])
  await h.handleBatchAudit('已审核')
  assert.equal(h.calls[0].url, '/api/v1/tenant-purchase-orders/audit/preview')
  await h.handleAuditPreviewConfirm()
  assert.equal(h.calls[1].url, '/api/v1/tenant-purchase-orders/audit')
  assert.equal(h.calls[1].data.get('is_audited'), '1')
  assert.deepEqual(JSON.parse(h.calls[1].data.get('purchase_order_id')), ['po-1'])
})
