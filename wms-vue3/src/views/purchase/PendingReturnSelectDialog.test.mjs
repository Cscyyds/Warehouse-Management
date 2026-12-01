import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { ref, reactive } from 'vue'

const source = readFileSync(new URL('./PendingReturnSelectDialog.vue', import.meta.url), 'utf8')
const script = source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
const executable = ts.transpileModule(script.replace(/^import\s[\s\S]*?from ['"][^'"]+['"]\r?\n/gm, ''), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText

function setup(respond = async () => ({ items: [], total: 0, page_size: 20 })) {
  const calls = []
  let open
  const pagination = reactive({ page: 1, pageSize: 20, total: 0 })
  const dependencies = []
  const context = vm.createContext({
    ref, reactive,
    defineProps: () => ({ modelValue: true, supplierId: 'supplier-1' }),
    defineEmits: () => () => {},
    useDialogOpenReload: options => { open = options },
    useDialogDependencyReload: options => dependencies.push(options),
    useRemoteDialogPagination: () => ({
      loading: ref(false), pagination,
      resetPage: () => { pagination.page = 1 },
      clearPaginationTotal: () => { pagination.total = 0 },
      indexMethod: index => index + 1,
      withMinLoading: task => task(),
    }),
    buildSearchParams: filters => {
      const entries = Object.entries(filters).filter(([, value]) => value)
      return { search_field: JSON.stringify(entries.map(([key]) => key)), search_value: JSON.stringify(Object.fromEntries(entries)) }
    },
    unwrapListData: response => response,
    getAvailableOrderItems: params => { calls.push({ endpoint: 'list', ...params }); return respond(params) },
    searchAvailableOrderItems: params => { calls.push({ endpoint: 'search', ...params }); return respond(params) },
    ElMessage: { warning() {} },
  })
  vm.runInContext(executable, context)
  const state = vm.runInContext('({ filter, list, selected, returnPriceMap, returnQtyMap, tableRef, loadData, handleReturnTypeChange, handleReset, handlePageChange })', context)
  return { ...state, calls, open, pagination, dependencies }
}

async function flush() { await new Promise(resolve => setImmediate(resolve)) }

test('each opening defaults to non-monthly and loads without a parent return type', async () => {
  const state = setup()
  for (let index = 0; index < 2; index++) {
    state.filter.returnType = '月结'
    state.filter.productName = 'old search'
    state.pagination.page = 4
    state.open.reset()
    await state.open.load()
    assert.equal(state.filter.returnType, '其他')
    assert.equal(state.filter.productName, '')
    assert.equal(state.calls.at(-1).return_type, '其他')
    assert.equal(state.calls.at(-1).page, 1)
  }
  assert.equal(state.dependencies.length, 1)
})

test('switching type clears pending selections and reloads first page', async () => {
  const state = setup()
  let cleared = 0
  state.tableRef.value = { clearSelection: () => { cleared++ } }
  state.selected.value = [{ purchase_order_item_id: 'old' }]
  state.returnPriceMap.old = 10
  state.returnQtyMap.old = 2
  state.pagination.page = 3
  state.filter.returnType = '月结'
  state.handleReturnTypeChange()
  await flush()
  assert.equal(cleared, 1)
  assert.equal(state.selected.value.length, 0)
  assert.equal(Object.keys(state.returnPriceMap).length, 0)
  assert.equal(Object.keys(state.returnQtyMap).length, 0)
  assert.equal(state.calls.at(-1).return_type, '月结')
  assert.equal(state.calls.at(-1).page, 1)
})

test('search and pagination retain selected type, reset returns to non-monthly', async () => {
  const state = setup()
  state.filter.returnType = '月结'
  state.filter.productName = 'product'
  await state.loadData()
  assert.equal(state.calls.at(-1).endpoint, 'search')
  assert.equal(state.calls.at(-1).return_type, '月结')
  state.pagination.page = 2
  state.handlePageChange()
  await flush()
  assert.equal(state.calls.at(-1).page, 2)
  assert.equal(state.calls.at(-1).return_type, '月结')
  state.handleReset()
  await flush()
  assert.equal(state.calls.at(-1).endpoint, 'list')
  assert.equal(state.calls.at(-1).return_type, '其他')
  assert.equal(state.calls.at(-1).page, 1)
})

test('older success or failure cannot overwrite a newer type response', async () => {
  for (const failOld of [false, true]) {
    const pending = []
    const state = setup(() => new Promise((resolve, reject) => pending.push({ resolve, reject })))
    const old = state.loadData()
    state.filter.returnType = '月结'
    const current = state.loadData()
    pending[1].resolve({ items: [{ purchase_order_item_id: 'monthly', purchase_price: '10' }], total: 1, page_size: 20 })
    await current
    if (failOld) pending[0].reject(new Error('old request failed'))
    else pending[0].resolve({ items: [{ purchase_order_item_id: 'old' }], total: 9, page_size: 20 })
    await old
    assert.equal(state.list.value[0].purchase_order_item_id, 'monthly')
    assert.equal(state.pagination.total, 1)
  }
})