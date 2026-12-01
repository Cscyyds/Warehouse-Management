import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { ref, reactive, computed } from 'vue'

const source = readFileSync(new URL('./PurchaseReturnSelectDialog.vue', import.meta.url), 'utf8')
const script = source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
const executable = ts.transpileModule(script.replace(/^import\s[\s\S]*?from ['"][^'"]+['"]\r?\n/gm, ''), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText

function setup(propsOverrides = {}) {
  const calls = []
  let open
  const pagination = reactive({ page: 1, pageSize: 20, total: 0 })
  const props = { modelValue: true, multiple: true, mode: 'list', ...propsOverrides }
  const context = vm.createContext({
    ref, reactive, computed,
    defineProps: () => props,
    // 与真实 withDefaults 语义一致：只用默认值补全「未传入」的 props，不覆盖已传入值
    withDefaults: (p, defaults) => {
      const merged = { ...p }
      for (const [key, value] of Object.entries(defaults)) {
        if (merged[key] === undefined) merged[key] = value
      }
      return merged
    },
    defineEmits: () => () => {},
    onSearchEnter: (_event, handler) => handler(),
    useDialogOpenReload: options => { open = options },
    useRemoteDialogPagination: () => ({
      loading: ref(false), pagination,
      resetPage: () => { pagination.page = 1 },
      indexMethod: index => index + 1,
      withMinLoading: task => task(),
    }),
    // 与真实实现保持一致：无筛选时返回 '[]'/'{}'（真值字符串）
    buildSearchParams: filters => {
      const entries = Object.entries(filters).filter(([, v]) => v !== undefined && v !== null && v !== '')
      if (entries.length === 0) return { search_field: '[]', search_value: '{}' }
      return {
        search_field: JSON.stringify(entries.map(([k]) => k)),
        search_value: JSON.stringify(Object.fromEntries(entries)),
      }
    },
    getPurchaseReturnList: p => { calls.push({ endpoint: 'purchase-return/list', ...p }); return respond() },
    searchPurchaseReturn: p => { calls.push({ endpoint: 'purchase-return/search', ...p }); return respond() },
    getRefundablePurchaseReturns: p => { calls.push({ endpoint: 'refundable/list', ...p }); return respond() },
    searchRefundablePurchaseReturns: p => { calls.push({ endpoint: 'refundable/search', ...p }); return respond() },
    ElMessage: { warning() {} },
    Close: {},
  })
  // respond 需在闭包内可访问，用函数声明提升
  function respond() {
    const payload = props.mode === 'refundable'
      ? { data: { items: [], total: 0 } }
      : { data: { purchase_returns: [], total: 0 } }
    return Promise.resolve(payload)
  }
  vm.runInContext(executable, context)
  const state = vm.runInContext('({ filter, list, selected, loadData, handleSearch, handleReset, onSettlementChange, isRefundable, innerSettlementType, activeSettlementType })', context)
  return { ...state, calls, open, pagination }
}

async function flush() { await new Promise(resolve => setImmediate(resolve)) }

test('其他收款单入口：打开弹窗走 refundable-for-supplier，不走通用 list', async () => {
  const state = setup({ mode: 'refundable' })
  state.open.reset()
  await state.open.load()
  assert.equal(state.calls.length, 1)
  assert.deepEqual(state.calls[0], {
    endpoint: 'refundable/list',
    settlement_type: 'OTHER',
    page: 1,
    page_size: 20,
  })
})

test('其他收款单入口：按退货单号查询走 refundable 搜索接口', async () => {
  const state = setup({ mode: 'refundable' })
  state.filter.return_no = 'TH001'
  state.handleSearch()
  await flush()
  const call = state.calls.at(-1)
  assert.equal(call.endpoint, 'refundable/search')
  assert.equal(call.settlement_type, 'OTHER')
  assert.equal(call.search_field, '["return_no"]')
  assert.equal(call.search_value, '{"return_no":"TH001"}')
  // 供应商不在 refundable 的 search_field 白名单内，不得上送
  assert.equal(call.supplier_name, undefined)
})

test('其他收款单入口：切换结算分组后按新分组重查并回到第一页', async () => {
  const state = setup({ mode: 'refundable' })
  state.pagination.page = 3
  state.innerSettlementType.value = 'MONTHLY'
  state.onSettlementChange()
  await flush()
  const call = state.calls.at(-1)
  assert.equal(call.endpoint, 'refundable/list')
  assert.equal(call.settlement_type, 'MONTHLY')
  assert.equal(call.page, 1)
})

test('父级锁定结算分组时，弹窗内不提供切换', async () => {
  const state = setup({ mode: 'refundable', settlementType: 'MONTHLY' })
  state.innerSettlementType.value = 'OTHER'
  state.handleSearch()
  await flush()
  // activeSettlementType 以父级为准
  assert.equal(state.activeSettlementType.value, 'MONTHLY')
  assert.equal(state.calls.at(-1).settlement_type, 'MONTHLY')
})

test('其他收款单入口：重置恢复默认非月结', async () => {
  const state = setup({ mode: 'refundable' })
  state.innerSettlementType.value = 'MONTHLY'
  state.filter.return_no = 'TH001'
  state.handleReset()
  await flush()
  const call = state.calls.at(-1)
  assert.equal(call.endpoint, 'refundable/list')
  assert.equal(call.settlement_type, 'OTHER')
  assert.equal(state.filter.return_no, '')
})

test('默认 list 模式仍走通用接口，行为不变', async () => {
  const state = setup()
  assert.equal(state.isRefundable.value, false)
  state.open.reset()
  await state.open.load()
  assert.deepEqual(state.calls.at(-1), { endpoint: 'purchase-return/list', page: 1, page_size: 20 })

  state.filter.supplier_name = '供应商A'
  state.handleSearch()
  await flush()
  const call = state.calls.at(-1)
  assert.equal(call.endpoint, 'purchase-return/search')
  assert.equal(call.search_field, '["supplier_name"]')
})
