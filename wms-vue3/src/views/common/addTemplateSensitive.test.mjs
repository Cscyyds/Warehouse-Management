import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parse, compileScript } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as Vue from 'vue'
import * as paths from '../../utils/sensitiveFields.ts'
import * as policyUtils from '../../utils/sensitiveForm.ts'
import { sensitiveFormBindings } from '../../config/sensitivePageBindings.ts'

function compile(source) { return ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText }
const componentCode = compile(compileScript(parse(readFileSync(new URL('./AddTemplate.vue', import.meta.url), 'utf8')).descriptor, { id: 'add-sensitive-test' }).content)
const policyCode = compile(readFileSync(new URL('../../composables/useSensitiveForm.ts', import.meta.url), 'utf8'))
const fieldsCode = compile(readFileSync(new URL('../../composables/useSensitiveFields.ts', import.meta.url), 'utf8'))
const tick = async () => { for (let i = 0; i < 8; i++) { await Promise.resolve(); await Vue.nextTick() } }
const renderer = Vue.createRenderer({ createElement: () => ({}), createText: () => ({}), createComment: () => ({}), insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null })

async function mount(options = {}) {
  const saved = ['document', 'localStorage', 'sessionStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)])
  const cache = new Map(Object.entries(options.cache ?? {}))
  globalThis.document = new EventTarget()
  globalThis.localStorage = { getItem: () => 'session' }
  globalThis.sessionStorage = { getItem: key => cache.get(key) ?? null, removeItem: key => cache.delete(key), setItem: (key, value) => cache.set(key, value) }
  const errors = [], writes = [], routes = [], fields = [
    { key: 'remark', label: '备注', type: 'input' },
    { key: 'factory_price', label: '出厂价', type: 'number', required: true, defaultValue: 0 },
    { key: 'min_sale_price', label: '最低价', type: 'number', required: true },
    { key: 'gross_profit_ctrl_rate', label: '毛利率', type: 'computed', compute: fd => fd.factory_price == null ? undefined : '100.00' },
    { key: 'sale_prices', type: 'dynamic-table', columns: [{ key: 'sale_price', type: 'input', required: true }, { key: 'remark', type: 'input' }] },
  ]
  if (options.type === 'purchaseOrder') fields.push({ key: 'items', type: 'dynamic-table', columns: [{ key: '_supplier_avg_cost_price', type: 'display' }, { key: 'purchase_price' }] })
  const binding = sensitiveFormBindings.productInfo
  const endpoints = [...new Set([binding.detail, ...Object.values(binding.fields).flatMap(field => field.input ? [field.input.interfacePath] : [])])]
  const store = Vue.reactive({ entries: new Map(endpoints.map(path => [path, { status: 'ready', fields: [] }])), revision: 0, normalizePath: path => path, load: async path => store.entries.get(path) })
  const policyImports = { '@/config/sensitiveFieldFeatures': { sensitiveFieldsEnabled: true }, vue: Vue, '@/config/sensitivePageBindings': { sensitiveFormBindings }, '@/stores/sensitiveField': { useSensitiveFieldStore: () => store }, '@/utils/sensitiveForm': policyUtils, '@/utils/sensitiveFields': paths }
  const policyExports = {}; new Function('require', 'exports', policyCode)(name => policyImports[name], policyExports)
  const fieldsExports = {}; new Function('require', 'exports', fieldsCode)(name => policyImports[name], fieldsExports)
  let detail = { product_id: 'p1', remark: '原', factory_price: '0', min_sale_price: '10', gross_profit_ctrl_rate: '100', sale_prices: [{ sale_price_id: 'sp', customer_type_id: 'ct', sale_price: '12', remark: '旧' }] }
  let detailLoads = 0
  const config = { type: options.type ?? 'productInfo', title: '产品', tabs: [{ fields }], loadDetail: async () => { detailLoads++; if (options.failLoad) throw new Error('详情失败'); return detail }, submitUpdate: async (...args) => { writes.push(args); if (options.write) await options.write(...args) } }
  const route = Vue.reactive({ path: '/common/add', fullPath: '/common/add?type=productInfo&id=p1&mode=edit', query: { type: options.type ?? 'productInfo', id: 'p1', mode: 'edit', ...(options.readonly ? { readonly: '1' } : {}) } })
  const imports = { '@/utils/actionDialog': { confirmAction: (...args) => imports['element-plus'].ElMessageBox.confirm(...args), promptAction: (...args) => imports['element-plus'].ElMessageBox.prompt(...args) },
    vue: Vue, 'vue-router': { useRoute: () => route, useRouter: () => ({ push: async path => routes.push(path), back: () => routes.push('back') }) },
    '@/utils/errorFeedback': { showErrorDialog: message => errors.push(message) }, 'element-plus': { ElMessage: { warning: message => errors.push(message), error: message => errors.push(message), success() {} }, ElMessageBox: { confirm: async () => true } },
    '@element-plus/icons-vue': {}, '@/config/formConfigs': { getSceneConfig: type => type === (options.type ?? 'productInfo') ? config : undefined },
    '@/utils/detailTableInteraction': { focusDetailCell() {}, focusFirstDetailEditor() {} },
    '@/utils/partnerPrepaymentDraft': { formPresetKey: () => '' },
    '@/utils/returnRefundOnly': { isRefundOnlyReturn: () => false, resolveReturnMethod: () => '' },
    '@/utils/otherPaymentRefund': { otherPaymentRefundPreview: () => ({}), otherReceiptRefundPreview: () => ({}), selectOtherPaymentRefund() {} },
    '@/utils/documentAuditReset': { updateDocumentAndResetAudit: async (_type, _id, fn) => fn() },
    '@/utils/organizationForm': { organizationFieldErrors: () => ({}) },
    '@/utils/purchaseReturnDeduction': { isSavedPurchaseReturnItem: () => false, getRequiredPurchaseReturnDeductionQty: () => 0, getPurchaseReturnIdleQty: () => 0 },
    '@/api/modules/product': { getProductMaintenancePolicy: async () => ({ data: {} }) },
    '@/stores/permission': { usePermissionStore: () => ({ hasPerm: () => true }) },
    '@/composables/useSensitiveForm': policyExports, '@/composables/useSensitiveFields': fieldsExports, '@/utils/sensitiveFields': paths,
    '@/composables/useSimpleModeStatus': { useSimpleModeStatus: () => ({ enabled: Vue.ref(false), refresh: async () => {} }) },
    '@/utils/data': {}, '@/utils/regionCity': { regionMode: Vue.ref('division'), setRegionMode() {}, loadCityTree: async () => [] }, '@/api': options.api ?? {},
    '@/composables/useBreakpoint': { useBreakpoint: () => ({ isTabletDown: Vue.ref(false) }) }, '@/composables/useAgentPage': { useAgentPage() {} },
    '@/agent/formPageIdentity': {}, '@/stores/tab': { useTabStore: () => ({ invalidateTab() {}, addTab() {} }) },
  }
  const exports = {}; new Function('require', 'exports', componentCode)(name => name.endsWith('.vue') ? {} : (assert.ok(name in imports, name), imports[name]), exports)
  const component = exports.default; component.render = () => null
  const app = renderer.createApp(component); app.config.warnHandler = () => {}
  const vm = app.mount({}); await tick()
  return { s: vm.$.setupState, vm, store, writes, errors, route, fields, get detailLoads() { return detailLoads }, setDetail: value => { detail = value },
    close() { app.unmount(); for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key] } },
  }
}

test('真实表单替换缺键详情，隐藏价格不恢复默认零、不参与必填或毛利计算', async () => {
  const h = await mount()
  try {
    assert.equal(h.s.formData.factory_price, '0')
    h.setDetail({ product_id: 'p1', remark: '新', sale_prices: [{ sale_price_id: 'sp', customer_type_id: 'ct', remark: '保留' }], restricted_sensitive_fields: [{ field_id: 'price', param_names: ['factory_price', 'min_sale_price', 'sale_prices[].sale_price'] }] })
    await h.s.loadEditData(); await tick()
    assert.equal(Object.hasOwn(h.s.formData, 'factory_price'), false)
    assert.equal(Object.hasOwn(h.s.formData, 'gross_profit_ctrl_rate'), false)
    assert.deepEqual(h.s.getFieldRules(h.fields[1]), [])
    assert.deepEqual(h.s.visibleTableColumns(h.fields[4]).map(col => col.key), ['remark'])
    h.s.handleReset(); await tick(); assert.equal(Object.hasOwn(h.s.formData, 'factory_price'), false)
    assert.equal(h.s.canMutateTable('sale_prices'), false)
    h.s.addDynamicRow('sale_prices', h.fields[4]); assert.equal(h.s.dynamicTableData.sale_prices.length, 1)
    await h.s.handleSubmit()
    assert.equal(h.writes.length, 1); assert.equal(Object.hasOwn(h.writes[0][1], 'factory_price'), false)
    assert.equal(h.writes[0][1].sale_prices[0].sale_price_id, 'sp')
  } finally { h.close() }
})

test('详情失败不回退带价格的列表缓存，也不能保存空白编辑页', async () => {
  const h = await mount({ failLoad: true, cache: { 'editData:productInfo': JSON.stringify({ product_id: 'p1', factory_price: '999' }) } })
  try { assert.equal(h.s.detailLoaded, false); assert.notEqual(h.s.formData.factory_price, '999'); await h.s.handleSubmit(); assert.equal(h.writes.length, 0) } finally { h.close() }
})

test('销售订单只读详情必须请求接口，失败时不能用列表行缓存兜底', async () => {
  const h = await mount({
    type: 'salesOrder',
    readonly: true,
    failLoad: true,
    cache: { 'editData:salesOrder': JSON.stringify({ sales_order_id: 'p1', remark: '列表缓存' }) },
  })
  try {
    assert.equal(h.detailLoads, 1)
    assert.equal(h.s.detailLoaded, false)
    assert.notEqual(h.s.formData.remark, '列表缓存')
  } finally { h.close() }
})

test('切换其他表单路由不改变本标签的业务类型和主键，离开后不提交', async () => {
  const h = await mount()
  try {
    h.route.query = { type: 'supplier', id: 'other', mode: 'edit' }; h.route.fullPath = '/common/add?type=supplier&id=other'; await tick()
    assert.equal(h.s.config.type, 'productInfo'); assert.equal(h.s.editId, 'p1')
    await h.s.handleSubmit(); assert.equal(h.writes.length, 0)
  } finally { h.close() }
})

test('保存防重复覆盖校验等待期；部分保存失败后禁止用旧快照重试', async () => {
  let release; const wait = new Promise(resolve => { release = resolve })
  const h = await mount({ write: async () => { throw Object.assign(new Error('关联删除失败'), { partialSave: true }) } })
  try {
    h.s.formRefs[0] = { validate: () => wait, clearValidate() {} }
    const first = h.s.handleSubmit(); await tick()
    await h.s.handleSubmit(); assert.equal(h.writes.length, 0)
    release(); await first; assert.equal(h.writes.length, 1); assert.equal(h.s.needsReload, true)
    await h.s.handleSubmit(); assert.equal(h.writes.length, 1)
  } finally { h.close() }
})

test('采购预填尊重本次详情删除提示或失败，不回退旧选择列表价格', async () => {
  const h = await mount({ type: 'purchaseOrder', api: { getProductDetail: async () => ({ data: { suppliers: [{ supplier_id: 's1' }], restricted_sensitive_fields: [{ field_id: 'preset', param_names: ['suppliers[].preset_purchase_price'] }] } }) } })
  try {
    h.s.formData.supplier_id = 's1'
    assert.equal(await h.s.resolvePresetPurchasePrice({ product_id: 'p1', preset_purchase_price: '999' }), '')
  } finally { h.close() }
})

test('采购预填异步返回不覆盖等待期间手动输入的单价', async () => {
  let release
  const response = new Promise(resolve => { release = resolve })
  const h = await mount({ type: 'purchaseOrder', api: { getProductDetail: () => response } })
  try {
    h.s.formData.supplier_id = 's1'
    const row = { product_id: 'p1', purchase_price: '' }
    const pending = h.s.applyPresetPurchasePrice(row, { product_id: 'p1' }); await tick()
    row.purchase_price = '25'
    release({ data: { suppliers: [{ supplier_id: 's1', preset_purchase_price: '8', avg_cost_price: '7' }] } }); await pending
    assert.equal(row.purchase_price, '25'); assert.equal(Object.hasOwn(row, '_preset_price'), false)
    assert.equal(row._supplier_avg_cost_price, '7')
  } finally { h.close() }
})

test('产品编辑重置恢复已加载快照和关联明细，不能重置成挂载前的空白默认值', async () => {
  const h = await mount()
  try {
    h.s.formRefs[0] = { resetFields() { h.s.formData.factory_price = 0; h.s.formData.remark = '' }, clearValidate() {} }
    h.s.formData.remark = '草稿'; h.s.dynamicTableData.sale_prices.splice(0)
    h.s.handleReset(); await tick()
    assert.equal(h.s.formData.remark, '原')
    assert.equal(h.s.formData.factory_price, '0')
    assert.equal(h.s.dynamicTableData.sale_prices.length, 1)
  } finally { h.close() }
})


test('采购价格匹配供应商，均价零值保留且不使用产品顶层价格', async () => {
  const h = await mount({ type: 'purchaseOrder', api: { getProductDetail: async () => ({ data: {
    avg_cost_price: '999', supplier_preset_purchase_price: '888', suppliers: [
      { supplier_id: 'other', avg_cost_price: '77', preset_purchase_price: '66' },
      { supplier_id: 's1', avg_cost_price: '0', preset_purchase_price: '12.50' },
    ],
  } }) } })
  try {
    h.s.formData.supplier_id = 's1'
    const row = { product_id: 'p1', purchase_price: '' }
    await h.s.applyPresetPurchasePrice(row, row)
    assert.equal(row._supplier_avg_cost_price, '0')
    assert.equal(row.purchase_price, '12.50')
    assert.equal(row._preset_price, '12.50')
    h.s.formData.supplier_id = 'missing'
    await h.s.applyPresetPurchasePrice(row, row, false)
    assert.equal(row._supplier_avg_cost_price, '')
    assert.equal(row.purchase_price, '12.50')
  } finally { h.close() }
})

test('采购预设价受限时仍可展示均价，null 预设价保持空白', async () => {
  const h = await mount({ type: 'purchaseOrder', api: { getProductDetail: async () => ({ data: {
    suppliers: [{ supplier_id: 's1', avg_cost_price: '0', preset_purchase_price: null }],
    restricted_sensitive_fields: [{ field_id: 'preset', param_names: ['suppliers[].preset_purchase_price'] }],
  } }) } })
  try {
    h.s.formData.supplier_id = 's1'
    const row = { product_id: 'p1', purchase_price: '' }
    await h.s.applyPresetPurchasePrice(row, row)
    assert.equal(row._supplier_avg_cost_price, '0')
    assert.equal(row.purchase_price, '')
  } finally { h.close() }
})

test('编辑采购订单刷新供应商均价，保留已保存采购单价', async () => {
  const h = await mount({ type: 'purchaseOrder', api: { getProductDetail: async () => ({ data: {
    suppliers: [{ supplier_id: 's1', avg_cost_price: '7', preset_purchase_price: '8' }],
  } }) } })
  try {
    h.setDetail({ supplier_id: 's1', items: [{ product_id: 'p1', purchase_price: '25', last_purchase_price: '99' }] })
    await h.s.loadEditData()
    assert.equal(h.s.dynamicTableData.items[0]._supplier_avg_cost_price, '7')
    assert.equal(h.s.dynamicTableData.items[0].purchase_price, '25')
    assert.equal(Object.hasOwn(h.s.dynamicTableData.items[0], '_preset_price'), false)
  } finally { h.close() }
})

test('组合明细按行供应商匹配价格，平均价受限不影响单价预填', async () => {
  const h = await mount({ type: 'purchaseOrder', api: { getProductDetail: async () => ({ data: {
    suppliers: [{ supplier_id: 's1', avg_cost_price: '7', preset_purchase_price: '8' }, { supplier_id: 's2', avg_cost_price: '17', preset_purchase_price: '18' }],
    restricted_sensitive_fields: [{ field_id: 'average', param_names: ['suppliers[].avg_cost_price'] }],
  } }) } })
  try {
    h.s.formData.supplier_id = 's1'
    h.s.combinedExpandCtx = { fieldKey: 'items' }
    await h.s.onCombinedExpandConfirm([{ product_id: 'p2', _supplier_id: 's2', purchase_price: '999', _preset_price: '999' }])
    const row = h.s.dynamicTableData.items[0]
    assert.equal(row.purchase_price, '18')
    assert.equal(row._supplier_avg_cost_price, '')
  } finally { h.close() }
})


test('共用明细保存前指出具体错误行，零数量拦截但赠品零单价允许', async () => {
  const h = await mount({ type: 'purchaseOrder' })
  try {
    h.s.config.tabs[0].fields.find(field => field.key === 'items').columns = [{ key: 'qty', label: '数量', required: true }, { key: 'purchase_price', label: '单价', required: true }]
    h.s.dynamicTableData.items = [{ qty: 1, purchase_price: 0 }, { qty: 0, purchase_price: 12 }]
    assert.equal(await h.s.validateDetailInputs(), false)
    assert.ok(h.errors.some(text => text.includes('第 2 行') && text.includes('数量必须大于0')))
    h.s.dynamicTableData.items[1].qty = 2
    assert.equal(await h.s.validateDetailInputs(), true)
  } finally { h.close() }
})

test('销售订单只读详情重新激活必须重拉接口并展示最新数据', async () => {
  const h = await mount({ type: 'salesOrder', readonly: true })
  try {
    assert.equal(h.detailLoads, 1)
    for (const hook of h.vm.$.a || []) await hook() // 首次激活不重复加载
    assert.equal(h.detailLoads, 1)
    for (const hook of h.vm.$.da || []) await hook()
    h.setDetail({ sales_order_id: 'p1', remark: '接口最新数据', sale_prices: [{ sale_price_id: 'sp', remark: '新明细' }] })
    for (const hook of h.vm.$.a || []) await hook()
    await tick()
    assert.equal(h.detailLoads, 2)
    assert.equal(h.s.formData.remark, '接口最新数据')
    assert.equal(h.s.dynamicTableData.sale_prices[0].remark, '新明细')
  } finally { h.close() }
})

test('销售订单编辑页重新激活保留未保存的草稿', async () => {
  const h = await mount({ type: 'salesOrder' })
  try {
    for (const hook of h.vm.$.a || []) await hook()
    h.s.formData.remark = '未保存草稿'
    for (const hook of h.vm.$.da || []) await hook()
    for (const hook of h.vm.$.a || []) await hook()
    await tick()
    assert.equal(h.detailLoads, 1)
    assert.equal(h.s.formData.remark, '未保存草稿')
  } finally { h.close() }
})

for (const type of ['purchaseOrder', 'purchaseInbound', 'purchaseReturn', 'salesReturn', 'paymentOrder', 'monthlyPaymentOrder', 'collectionReceipt', 'monthlyReceiptOrder', 'prepaymentOrder', 'precollectionOrder', 'otherReceipt', 'otherPayment', 'role', 'admin']) {
  test(`${type} 只读详情重新进入时请求最新数据，首次不重复请求`, async () => {
    const h = await mount({ type, readonly: true })
    try {
      assert.equal(h.detailLoads, 1)
      for (const hook of h.vm.$.a || []) await hook()
      assert.equal(h.detailLoads, 1)
      for (const hook of h.vm.$.da || []) await hook()
      h.setDetail({ remark: '最新详情', sale_prices: [{ remark: '新明细' }] })
      for (const hook of h.vm.$.a || []) await hook()
      await tick()
      assert.equal(h.detailLoads, 2)
      assert.equal(h.s.formData.remark, '最新详情')
    } finally { h.close() }
  })
  test(`${type} 详情失败禁止回退列表行及保存`, async () => {
    const h = await mount({ type, failLoad: true, cache: { [`editData:${type}`]: JSON.stringify({ remark: '列表旧数据' }) } })
    try {
      assert.equal(h.detailLoads, 1)
      assert.equal(h.s.detailLoaded, false)
      assert.notEqual(h.s.formData.remark, '列表旧数据')
      await h.s.handleSubmit()
      assert.equal(h.writes.length, 0)
    } finally { h.close() }
  })
}

test('编辑页主动删空全部明细后切换标签，不重新加载并覆盖未保存删除', async () => {
  const h = await mount({ type: 'salesReturn' })
  try {
    for (const hook of h.vm.$.a || []) await hook()
    h.s.dynamicTableData.sale_prices.splice(0)
    h.s.formData.remark = '待保存的删除'
    for (const hook of h.vm.$.da || []) await hook()
    for (const hook of h.vm.$.a || []) await hook()
    await tick()
    assert.equal(h.detailLoads, 1)
    assert.equal(h.s.dynamicTableData.sale_prices.length, 0)
    assert.equal(h.s.formData.remark, '待保存的删除')
  } finally { h.close() }
})

test('缓存表单停用时移除文档点击监听，重新进入后恢复且保留草稿', async () => {
  const h = await mount({ type: 'salesOrder' })
  try {
    document.closest = () => null
    for (const hook of h.vm.$.a || []) await hook()
    h.s.formData.remark = '未保存草稿'
    h.s.suffixDropdownVisible.test = true
    document.dispatchEvent(new Event('click'))
    assert.equal(h.s.suffixDropdownVisible.test, false)
    for (const hook of h.vm.$.da || []) await hook()
    h.s.suffixDropdownVisible.test = true
    document.dispatchEvent(new Event('click'))
    assert.equal(h.s.suffixDropdownVisible.test, true)
    for (const hook of h.vm.$.a || []) await hook()
    document.dispatchEvent(new Event('click'))
    assert.equal(h.s.suffixDropdownVisible.test, false)
    assert.equal(h.s.formData.remark, '未保存草稿')
  } finally { h.close() }
})
