import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { resolveReturnMethod } from '../../utils/returnRefundOnly.ts'

function script(path) {
  const vue = readFileSync(new URL(path, import.meta.url), 'utf8')
  return vue.split('<script setup lang="ts">')[1].split('</script>')[0]
}

function compile(source, name, dependencies, prefix = '') {
  const ast = ts.createSourceFile(`${name}.ts`, source, ts.ScriptTarget.Latest, true)
  let fn
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) fn = node
    ts.forEachChild(node, visit)
  }
  visit(ast)
  assert.ok(fn, `未找到函数 ${name}`)
  const code = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  return new Function(...Object.keys(dependencies), `${prefix}\n${code}\nreturn ${name}`)(...Object.values(dependencies))
}

const methods = [
  ['退货退款', 'RETURN_AND_REFUND'],
  ['仅退货', 'RETURN_ONLY'],
  ['仅退款', 'REFUND_ONLY'],
]

test('退货方式解析支持中文、标准枚举并拒绝空值/非法值', () => {
  for (const [input, expected] of methods) {
    assert.equal(resolveReturnMethod(input), expected)
    assert.equal(resolveReturnMethod(expected), expected)
  }
  for (const input of [undefined, null, '', '  ', '全部', 'INVALID']) assert.equal(resolveReturnMethod(input), null)
})

const purchaseSource = script('../purchase/PendingReturnSelectDialog.vue')

function purchaseHarness(method, search = false) {
  const calls = []
  const warnings = []
  const deps = {
    requestReturnMethod: { value: resolveReturnMethod(method) },
    isRefundOnly: { value: method === 'REFUND_ONLY' || method === '仅退款' },
    props: { supplierId: 'supplier-1' },
    list: { value: [] },
    clearPaginationTotal: () => {},
    ElMessage: { warning: text => warnings.push(text) },
    filter: { returnType: '其他', productName: search ? '产品' : '', orderNo: '' },
    withMinLoading: callback => callback(),
    buildSearchParams: () => ({ search_field: search ? '["product_name"]' : '[]', search_value: search ? '{"product_name":"产品"}' : '{}' }),
    getAvailableOrderItems: async params => { calls.push(['list', params]); return { data: {} } },
    searchAvailableOrderItems: async params => { calls.push(['search', params]); return { data: {} } },
    unwrapListData: () => ({ items: [], total: 0, page_size: 20 }),
    pagination: { page: 1, pageSize: 20, total: 0 },
    returnQtyMap: {}, returnPriceMap: {},
  }
  const loadData = compile(purchaseSource, 'loadData', deps, 'let loadVersion = 0')
  return { loadData, calls, warnings }
}

test('采购可退明细列表和搜索始终携带当前退货方式', async () => {
  for (const [input, expected] of methods) {
    for (const search of [false, true]) {
      const h = purchaseHarness(input, search)
      await h.loadData()
      assert.equal(h.calls.length, 1)
      assert.equal(h.calls[0][0], search ? 'search' : 'list')
      assert.equal(h.calls[0][1].return_method, expected)
    }
  }
})

test('采购未选择退货方式时提示且不请求接口', async () => {
  const h = purchaseHarness('')
  await h.loadData()
  assert.deepEqual(h.calls, [])
  assert.deepEqual(h.warnings, ['请先选择退货方式'])
})

const salesSource = script('../sales/SalesReturnItemSelectDialog.vue')

function salesHarness(method, search = false) {
  const calls = []
  const warnings = []
  const deps = {
    requestReturnMethod: { value: resolveReturnMethod(method) },
    isRefundOnly: { value: method === 'REFUND_ONLY' || method === '仅退款' },
    props: { customerId: 'customer-1' },
    groups: { value: [] }, flatItems: { value: [] }, loading: { value: false },
    ElMessage: { warning: text => warnings.push(text) },
    getAvailableSalesOrderItems: async params => { calls.push(['list', params]); return { data: { items: [] } } },
    searchAvailableSalesOrderItems: async params => { calls.push(['search', params]); return { data: { items: [] } } },
    qtyMap: {}, priceMap: {},
    filterKeyword: { value: search ? '产品' : '' }, filterOrderNo: { value: '' },
    setTimeout: callback => { callback(); return 0 },
  }
  return {
    loadData: compile(salesSource, 'loadData', deps),
    doSearch: compile(salesSource, 'doSearch', deps),
    calls,
    warnings,
  }
}

test('销售可退明细列表和搜索始终携带当前退货方式', async () => {
  for (const [input, expected] of methods) {
    for (const search of [false, true]) {
      const h = salesHarness(input, search)
      await (search ? h.doSearch() : h.loadData())
      assert.equal(h.calls.length, 1)
      assert.equal(h.calls[0][0], search ? 'search' : 'list')
      assert.equal(h.calls[0][1].return_method, expected)
    }
  }
})

test('销售未选择退货方式时提示且不请求接口', async () => {
  const list = salesHarness('')
  await list.loadData()
  const search = salesHarness('', true)
  await search.doSearch()
  assert.deepEqual(list.calls, [])
  assert.deepEqual(search.calls, [])
  assert.deepEqual(list.warnings, ['请先选择退货方式'])
  assert.deepEqual(search.warnings, ['请先选择退货方式'])
})
