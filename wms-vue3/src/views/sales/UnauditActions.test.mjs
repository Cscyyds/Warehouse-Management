import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const compile = source => ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText
const sources = Object.fromEntries(['CustomerOrder', 'SalesReturn', 'Reconciliation', 'AfterSales']
  .map(page => [page, parse(read(`./${page}.vue`)).descriptor]))
const apiSources = ['sales', 'customerOrder', 'purchase'].map(name => compile(read(`../../api/modules/${name}.ts`)))

// Execute the actual page actions and API modules; only confirmation and network boundaries are mocked.
function harness({ cancel = false, rejectPost = false } = {}) {
  const calls = [], successes = [], warnings = []
  let refreshes = 0
  const request = {
    toMultipart(data) {
      const form = new FormData()
      for (const [key, value] of Object.entries(data)) form.append(key, String(value))
      return form
    },
    toFormData: data => new URLSearchParams(data),
    post: async (url, data) => {
      calls.push({ url, fields: Object.fromEntries(data.entries()) })
      if (rejectPost) throw new Error('backend rejected')
      return { data: {} }
    },
    get: async () => ({ data: {} }),
  }
  const api = {}
  for (const source of apiSources) new Function('require', 'exports', source)(name => {
    if (name === '@/api/modules/documentPdf') {
      return { requestDocumentPdf: () => { throw new Error('unexpected PDF request') } }
    }
    assert.equal(name, '@/utils/request')
    return request
  }, api)
  const context = {
    ...api,
    confirmAction: async () => { if (cancel) throw new Error('cancel') },
    ElMessage: { success: message => successes.push(message), warning: message => warnings.push(message) },
    loadData: () => { refreshes++ },
    AUDIT_ACTIONS: { 0: '重置', 1: '审核', 2: '反审核', 3: '审核失败' },
    selectedRows: { value: [{ sales_return_id: 'sr-1' }, { sales_return_id: 'sr-2' }] },
    auditAfterSale: async () => { throw new Error('must not call the legacy stub') },
  }
  function action(page, name) {
    const ast = ts.createSourceFile('page.ts', sources[page].scriptSetup.content, ts.ScriptTarget.Latest, true)
    const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name)
    assert.ok(fn, `${page}.${name}`)
    return new Function('context', `with (context) { ${compile(fn.getText(ast))}\nreturn ${name} }`)(context)
  }
  return { action, api, calls, successes, warnings, get refreshes() { return refreshes } }
}

const cases = [
  { page: 'CustomerOrder', action: 'handleAudit', args: [{ customer_order_id: 'co-1', order_no: 'CO-1' }, 2],
    endpoint: 'tenant-customer-orders', fields: { customer_order_id: '["co-1"]' } },
  { page: 'SalesReturn', action: 'handleAudit', args: [{ sales_return_id: 'sr-1', return_no: 'SR-1' }, 2],
    endpoint: 'tenant-sales-returns', fields: { sales_return_id: 'sr-1' } },
  { page: 'SalesReturn', action: 'handleBatchAudit', args: [2],
    endpoint: 'tenant-sales-returns', fields: { sales_return_id: '["sr-1","sr-2"]' } },
  { page: 'Reconciliation', action: 'audit', args: [{ reconciliation_id: 'rc-1', reconciliation_no: 'RC-1' }, 2],
    endpoint: 'tenant-sales-reconciliation', fields: { reconciliation_id: '["rc-1"]' } },
]

for (const item of cases) {
  test(`${item.page}.${item.action}: 反审核仅向独立接口提交 ID，成功后刷新`, async () => {
    const h = harness()
    await h.action(item.page, item.action)(...item.args)
    assert.deepEqual(h.calls, [{ url: `/api/v1/${item.endpoint}/unaudit`, fields: item.fields }])
    assert.equal(h.successes.length, 1)
    assert.equal(h.refreshes, 1)
  })

  test(`${item.page}.${item.action}: 取消或后端拒绝不提示成功、不刷新`, async () => {
    for (const options of [{ cancel: true }, { rejectPost: true }]) {
      const h = harness(options)
      await h.action(item.page, item.action)(...item.args)
      assert.equal(h.calls.length, options.cancel ? 0 : 1)
      assert.equal(h.successes.length, 0)
      assert.equal(h.refreshes, 0)
    }
  })
}

test('客户订货单的审核、重置、审核失败及销售退货的单笔、批量审核仍使用审核接口', async () => {
  const h = harness()
  for (const status of [0, 1, 3]) {
    await h.action('CustomerOrder', 'handleAudit')({ customer_order_id: 'co-1' }, status)
    assert.equal(h.calls.at(-1).url, '/api/v1/tenant-customer-orders/audit')
    assert.equal(h.calls.at(-1).fields.audit_status, String(status))
  }
  await h.action('SalesReturn', 'handleAudit')({ sales_return_id: 'sr-1' }, 1)
  await h.action('SalesReturn', 'handleBatchAudit')(1)
  assert.ok(h.calls.slice(-2).every(call => call.url === '/api/v1/tenant-sales-returns/audit' && call.fields.audit_status === '1'))
})

test('客户订货单和销售退货反审核按钮绑定独立反审核权限', () => {
  for (const [page, endpoint, count] of [['CustomerOrder', 'tenant-customer-orders', 1], ['SalesReturn', 'tenant-sales-returns', 2]]) {
    const buttons = [...sources[page].template.content.matchAll(/<el-button\b[^>]*>反审核<\/el-button>|<el-button\b[^>]*>\s*<el-icon><Back \/><\/el-icon>反审核<\/el-button>/g)]
    assert.equal(buttons.length, count)
    for (const [button] of buttons) assert.ok(button.includes(`POST /api/v1/${endpoint}/unaudit`), button)
  }
})

test('采购退货场景配置独立反审核权限，按钮不回退到审核权限', () => {
  const source = read('../purchase/PurchaseGenericList.vue')
  const scene = source.slice(source.indexOf('  return: {'), source.indexOf('  returnSummary: {'))
  assert.match(scene, /unaudit: 'POST \/api\/v1\/tenant-purchase-returns\/unaudit'/)
  assert.ok(source.includes('v-perm="scene.permEndpoints?.unaudit"'))
})

test('售后反审核没有后端接口时禁止调用占位函数和提示成功', async () => {
  const h = harness()
  await h.action('AfterSales', 'handleAudit')({ id: 'after-1' }, '待审核')
  assert.equal(h.warnings.length, 1)
  assert.equal(h.successes.length, 0)
  assert.equal(h.refreshes, 0)
  assert.match(sources.AfterSales.template.content, /<el-button\b[^>]*\bdisabled[^>]*>反审核<\/el-button>/)
})
