import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const vue = readFileSync(new URL('./CustomerFinancePrepay.vue', import.meta.url), 'utf8')
const script = vue.split('<script setup lang="ts">')[1].split('</script>')[0]
const ast = ts.createSourceFile('CustomerFinancePrepay.ts', script, ts.ScriptTarget.Latest, true)
const node = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'loadData')
const js = ts.transpileModule(node.getText(ast) + '; return loadData', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
function harness(name, response) {
  const calls = []
  const load = async params => { calls.push(params); return response }
  const deps = { loading: { value: false }, tableData: { value: [] }, searchForm: { customerName: name },
    pagination: { page: 2, pageSize: 20, total: 0 }, sortBy: { value: 'customer_name' }, sortOrder: { value: 'ASC' },
    getPrepaymentSummaryList: name ? () => { throw Error('unexpected query') } : load,
    searchPrepaymentSummary: name ? load : () => { throw Error('unexpected search') } }
  return { ...deps, calls, run: new Function(...Object.keys(deps), js)(...Object.values(deps)) }
}
for (const name of ['', '测试客户']) {
  test(name ? '搜索接口 items 记录进入表格，缺失累计金额不补零' : '查询接口 items 记录进入表格并保留分页总数及零金额', async () => {
    const row = { customer_id: 'c1', customer_name: '测试客户', prepayment_amount: 0 }
    const h = harness(name, { data: { total: 32, page: 2, page_size: 20, items: [row] } })
    await h.run()
    assert.deepEqual(h.tableData.value, [row])
    assert.equal(h.pagination.total, 32)
    assert.equal(h.loading.value, false)
    assert.equal(h.calls[0].page, 2)
    assert.equal(h.calls[0].sort_by, 'customer_name')
    assert.equal(Object.hasOwn(h.tableData.value[0], 'cumulative_used_prepayment_amount'), false)
    if (name) assert.deepEqual(JSON.parse(h.calls[0].search_value), { customer_name: name })
  })
}
test('空列表正常显示空表和零总数', async () => {
  const h = harness('', { data: { total: 0, items: [] } })
  await h.run()
  assert.deepEqual(h.tableData.value, [])
  assert.equal(h.pagination.total, 0)
  assert.equal(h.loading.value, false)
})
