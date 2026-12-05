import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'

// Exercise the actual row action and sales API module, mocking only UI and network boundaries.
const pageSource = readFileSync(new URL('./SalesOrder.vue', import.meta.url), 'utf8')
const script = parse(pageSource).descriptor.scriptSetup.content
const ast = ts.createSourceFile('sales-order.ts', script, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
const action = ast.statements.find((item) => ts.isFunctionDeclaration(item) && item.name?.text === 'handleAudit')
assert.ok(action)
const actionJs = ts.transpileModule(action.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
const apiSource = readFileSync(new URL('../../api/modules/sales.ts', import.meta.url), 'utf8')
const apiJs = ts.transpileModule(apiSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText

function createHarness({ cancel = false, rejectPost = false } = {}) {
  const calls = []
  const successes = []
  const previews = []
  let refreshes = 0
  const request = {
    toMultipart(data) {
      const form = new FormData()
      for (const [key, value] of Object.entries(data)) form.append(key, String(value))
      return form
    },
    post: async (url, data, config) => {
      calls.push({ url, data, config })
      if (rejectPost) throw new Error('后端拒绝反审核')
      return { data: {} }
    },
    get: async () => ({ data: {} }),
  }
  const api = {}
  new Function('require', 'exports', apiJs)((name) => {
    if (name === '@/api/modules/documentPdf') return { requestDocumentPdf: () => assert.fail('审核流程不应请求 PDF') }
    assert.equal(name, '@/utils/request')
    return request
  }, api)
  const context = {
    ...api,
    confirmAction: async () => { if (cancel) throw new Error('cancel') },
    openAuditPreview: async (ids) => previews.push(ids),
    ElMessage: { success: (message) => successes.push(message) },
    loadData: () => { refreshes++ },
  }
  const handleAudit = new Function('context', `with (context) { ${actionJs}\nreturn handleAudit }`)(context)
  return { handleAudit, api, calls, previews, successes, get refreshes() { return refreshes } }
}

const row = { sales_order_id: 'so-1', sales_order_no: 'SO202609150002', audit_status: 1 }

test('销售订单反审核调用独立接口，仅传订单 ID', async () => {
  const h = createHarness()
  await h.handleAudit(row, 2)
  assert.equal(h.calls.length, 1)
  assert.equal(h.calls[0].url, '/api/v1/tenant-sales-orders/unaudit')
  assert.equal(h.calls[0].data.get('sales_order_id'), 'so-1')
  assert.equal(h.calls[0].data.has('audit_status'), false)
  assert.deepEqual(h.successes, ['反审核成功'])
  assert.equal(h.refreshes, 1)
})

test('销售反审核接口支持批量订单 ID', async () => {
  const h = createHarness()
  await h.api.unauditSalesOrderV2(['so-1', 'so-2'])
  assert.equal(h.calls[0].url, '/api/v1/tenant-sales-orders/unaudit')
  assert.deepEqual(JSON.parse(h.calls[0].data.get('sales_order_id')), ['so-1', 'so-2'])
  assert.equal(h.calls[0].data.has('audit_status'), false)
})

test('审核仍先预览，重置和审核失败仍通过审核接口', async () => {
  const h = createHarness()
  await h.handleAudit(row, 1)
  assert.deepEqual(h.previews, [['so-1']])
  assert.equal(h.calls.length, 0)
  for (const status of [0, 3]) {
    await h.handleAudit(row, status)
    const call = h.calls.at(-1)
    assert.equal(call.url, '/api/v1/tenant-sales-orders/audit')
    assert.equal(call.data.get('audit_status'), String(status))
  }
})

test('取消确认或后端拒绝时不提示成功或刷新', async () => {
  const cancelled = createHarness({ cancel: true })
  await cancelled.handleAudit(row, 2)
  assert.equal(cancelled.calls.length, 0)
  assert.deepEqual(cancelled.successes, [])
  assert.equal(cancelled.refreshes, 0)
  const failed = createHarness({ rejectPost: true })
  await failed.handleAudit(row, 2)
  assert.equal(failed.calls[0].url, '/api/v1/tenant-sales-orders/unaudit')
  assert.deepEqual(failed.successes, [])
  assert.equal(failed.refreshes, 0)
})
