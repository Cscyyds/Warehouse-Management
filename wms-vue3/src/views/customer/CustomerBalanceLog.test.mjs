import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'

const source = parse(readFileSync(new URL('./CustomerBalanceLog.vue', import.meta.url), 'utf8')).descriptor.scriptSetup.content
const ast = ts.createSourceFile('CustomerBalanceLog.ts', source, ts.ScriptTarget.Latest, true)

function bindFunction(name, deps) {
  const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name)
  const code = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  return new Function(...Object.keys(deps), `${code}; return ${name}`)(...Object.values(deps))
}

function harness({ dates = null, filters = {}, fail = false } = {}) {
  const calls = []
  const row = { date: '2026-12-01', details: [{ bill_no: 'SO1' }] }
  const data = { daily_groups: [row], current_balance: 18, customer_name: '测试客户', tenant_name: '测试租户', tenant_code: 'tenant1', total: 3, page_size: 20 }
  const load = kind => async params => {
    calls.push({ kind, params })
    if (kind === 'search') {
      const fields = JSON.parse(params.search_field)
      const values = JSON.parse(params.search_value)
      // 与后端入口保持相同的 JSON 类型校验，复现用户看到的错误。
      if (!Array.isArray(fields) || !values || Array.isArray(values) || typeof values !== 'object') {
        throw Error('搜索参数格式错误：search_field 必须为数组，search_value 必须为对象')
      }
      assert.deepEqual(fields, Object.keys(values))
    }
    if (fail) throw Error('request failed')
    return { data }
  }
  const deps = {
    customerId: 'customer1', loading: { value: false }, dailyGroups: { value: [] },
    currentBalance: { value: 0 }, customerName: { value: '' }, tenantInfo: { value: '' },
    pagination: { value: { page: 2, page_size: 20, total: 0 } }, dateRange: { value: dates },
    searchForm: { biz_type: '', record_type: '', bill_no: '', remark: '', ...filters },
    getBalanceLogs: load('query'), searchBalanceLogs: load('search'),
  }
  const run = bindFunction('loadData', deps)
  return { ...deps, calls, row, run, reset: bindFunction('handleReset', { ...deps, loadData: run }) }
}

test('仅选日期时按字段对象传参，覆盖起止日期全天且保留客户和页码', async () => {
  const h = harness({ dates: ['2026-12-01', '2026-12-02'] })
  await h.run()
  assert.equal(h.calls[0].kind, 'search')
  assert.deepEqual(JSON.parse(h.calls[0].params.search_value), {
    start_time: '2026-12-01T00:00:00', end_time: '2026-12-02T23:59:59.999999',
  })
  assert.equal(h.calls[0].params.customer_id, 'customer1')
  assert.equal(h.calls[0].params.page, 2)
  assert.deepEqual(h.dailyGroups.value, [h.row])
  assert.equal(h.currentBalance.value, 18)
  assert.equal(h.pagination.value.total, 3)
  assert.equal(h.loading.value, false)
})

test('同一天及组合条件都按后端字段名映射，清除的条件不发送', async () => {
  const h = harness({ dates: ['2026-12-01', '2026-12-01'], filters: { biz_type: 'SALES_ORDER', record_type: 'USE', bill_no: 'SO1', remark: '审核' } })
  await h.run()
  assert.deepEqual(JSON.parse(h.calls[0].params.search_value), {
    biz_type: 'SALES_ORDER', record_type: 'USE', bill_no: 'SO1', remark: '审核',
    start_time: '2026-12-01T00:00:00', end_time: '2026-12-01T23:59:59.999999',
  })
  h.dateRange.value = null
  h.searchForm.remark = ''
  await h.run()
  assert.deepEqual(JSON.parse(h.calls[1].params.search_value), { biz_type: 'SALES_ORDER', record_type: 'USE', bill_no: 'SO1' })
})

test('无筛选和重置后使用查询接口，不残留时间参数', async () => {
  const h = harness()
  await h.run()
  assert.deepEqual(h.calls[0], { kind: 'query', params: { customer_id: 'customer1', page: 2 } })
  h.dateRange.value = ['2026-12-01', '2026-12-02']
  h.searchForm.bill_no = 'SO1'
  h.reset()
  assert.equal(h.dateRange.value, null)
  assert.equal(h.searchForm.bill_no, '')
  assert.deepEqual(h.calls[1], { kind: 'query', params: { customer_id: 'customer1', page: 1 } })
})

test('请求失败后关闭加载状态', async () => {
  const h = harness({ dates: ['2026-12-01', '2026-12-02'], fail: true })
  await assert.rejects(h.run(), /request failed/)
  assert.equal(h.loading.value, false)
})


test('概况仅展示所属租户名称，不拼接租户编码', async () => {
  const h = harness()
  await h.run()
  assert.equal(h.tenantInfo.value, '测试租户')
})
