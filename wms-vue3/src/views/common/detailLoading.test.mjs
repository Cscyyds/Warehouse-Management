import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { parse, compileScript } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as Vue from 'vue'
import { useCachedListPage } from '../../composables/useCachedListPage.ts'

const tick = async () => { for (let i = 0; i < 8; i++) { await Promise.resolve(); await Vue.nextTick() } }
const renderer = Vue.createRenderer({ createElement: () => ({}), createText: () => ({}), createComment: () => ({}), insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null })
function deferred() { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
const driver = (overrides = {}) => ({ driver_id: 'd1', driver_type: 'EXTERNAL_INDIVIDUAL', driver_name: '最新司机', driver_phone: '123', status: 'ACTIVE', remark: '详情备注', ...overrides })
const subject = (id, overrides = {}) => ({ subject_id: id, name: `详情${id}`, parent_id: '0', remark: '详情备注', ...overrides })

async function mountPage(file, options = {}) {
  const saved = ['localStorage', 'sessionStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)])
  const cache = new Map(Object.entries(options.cache ?? {}))
  globalThis.localStorage = { getItem: () => 'session' }
  globalThis.sessionStorage = { getItem: key => cache.get(key) ?? null, removeItem: key => cache.delete(key) }
  const errors = [], writes = [], requests = []
  const route = Vue.reactive({ query: { mode: 'edit', id: 'd1', ...options.query } })
  const api = {
    getDriverDetail: async id => { requests.push(id); return options.request ? options.request(id) : { data: driver() } },
    getAccountSubjectDetail: async id => { requests.push(id); return options.request ? options.request(id) : { data: subject(id) } },
    getConsolidationSpotDetail: async id => { requests.push(id); return { data: { spot_id: id, remark: `请求${requests.length}` } } },
    getAccountSubjectTreeAll: async () => ({ data: { items: [] } }),
    createDriver: async data => writes.push(data), updateDriver: async data => writes.push(data),
    createAccountSubject: async data => writes.push(data), updateAccountSubject: async (...args) => writes.push(args),
  }
  const imports = {
    vue: Vue, 'vue-router': { useRoute: () => route, useRouter: () => ({ push() {}, back() {} }) },
    'element-plus': { ElMessage: { success() {}, warning() {} } }, '@element-plus/icons-vue': {},
    '@/api': api, '@/utils/request': { get: async () => ({ data: { user: [] } }) },
    '@/utils/errorFeedback': { showErrorDialog: message => errors.push(message) }, '@/utils/searchEnter': {},
    '@/utils/date': {}, '@/utils/data': {}, '@/composables/useTableSkeleton': { useTableSkeleton: () => ({ initialLoading: Vue.ref(false), skeletonRows: Vue.ref([]) }) },
    '@/composables/useCachedListPage': { useCachedListPage },
  }
  const descriptor = parse(readFileSync(new URL(file, import.meta.url), 'utf8')).descriptor
  const code = ts.transpileModule(compileScript(descriptor, { id: 'detail-loading' }).content, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
  const exports = {}
  new Function('require', 'exports', code)(name => name.endsWith('.vue') ? {} : (assert.ok(name in imports, name), imports[name]), exports)
  const component = exports.default; component.render = () => null
  const app = renderer.createApp(component); app.config.warnHandler = () => {}
  const vm = app.mount({}); await tick()
  return { s: vm.$.setupState, errors, writes, requests, route,
    activate: async () => { for (const hook of vm.$.a || []) await hook(); await tick() },
    deactivate: async () => { for (const hook of vm.$.da || []) await hook(); await tick() },
    close() { app.unmount(); for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key] } },
  }
}

test('司机首次进入按路由ID获取详情，忽略列表缓存，重置再次请求', async () => {
  const h = await mountPage('../delivery/DriverAdd.vue', { cache: { 'editData:driver': JSON.stringify(driver({ driver_name: '旧缓存' })) } })
  try {
    assert.deepEqual(h.requests, ['d1'])
    assert.equal(h.s.formData.driver_name, '最新司机')
    assert.equal(h.s.detailLoaded, true)
    h.s.handleReset(); await tick()
    assert.deepEqual(h.requests, ['d1', 'd1'])
  } finally { h.close() }
})

test('司机详情加载中及失败后不可提交，失败不使用列表缓存', async () => {
  const pending = deferred()
  const h = await mountPage('../delivery/DriverAdd.vue', { request: () => pending.promise, cache: { 'editData:driver': JSON.stringify(driver()) } })
  try {
    assert.equal(h.s.loading, true)
    await h.s.handleSubmit(); assert.equal(h.writes.length, 0)
    pending.reject(new Error('断网')); await tick()
    assert.equal(h.s.detailLoaded, false)
    assert.equal(h.s.formData.driver_name, '')
    assert.equal(h.errors.length, 1)
    await h.s.handleSubmit(); assert.equal(h.writes.length, 0)
  } finally { h.close() }
})

test('司机无列表缓存的直链编辑也可加载；切换标签保留草稿', async () => {
  const h = await mountPage('../delivery/DriverAdd.vue')
  try {
    await h.activate()
    h.s.formData.remark = '未保存草稿'
    await h.deactivate(); await h.activate()
    assert.deepEqual(h.requests, ['d1'])
    assert.equal(h.s.formData.remark, '未保存草稿')
  } finally { h.close() }
})

test('司机离开期间迟到详情不回填，返回后可重新加载', async () => {
  const pending = deferred(); let count = 0
  const h = await mountPage('../delivery/DriverAdd.vue', { request: () => ++count === 1 ? pending.promise : { data: driver() } })
  try {
    await h.activate(); await h.deactivate()
    pending.resolve({ data: driver({ driver_name: '迟到响应' }) }); await tick()
    assert.equal(h.s.formData.driver_name, '')
    assert.equal(h.s.detailLoaded, false)
    await h.activate()
    assert.deepEqual(h.requests, ['d1', 'd1'])
    assert.equal(h.s.formData.driver_name, '最新司机')
  } finally { h.close() }
})

test('司机详情返回其他ID时不允许回填和保存', async () => {
  const h = await mountPage('../delivery/DriverAdd.vue', { request: () => ({ data: driver({ driver_id: 'other' }) }) })
  try {
    assert.equal(h.s.detailLoaded, false)
    await h.s.handleSubmit(); assert.equal(h.writes.length, 0)
  } finally { h.close() }
})

test('司机新增不请求详情且正常创建', async () => {
  const h = await mountPage('../delivery/DriverAdd.vue', { query: { mode: undefined, id: undefined } })
  try {
    assert.equal(h.requests.length, 0)
    h.s.formData.driver_name = '新增'
    await h.s.handleSubmit(); assert.equal(h.writes.length, 1)
  } finally { h.close() }
})

test('科目编辑按ID请求详情，回填最新名称、父级和备注，每次打开重拉', async () => {
  const h = await mountPage('../finance/AccountSubject.vue')
  try {
    const row = { subject_id: 's1', name: '旧名称', parent_id: 'old', remark: '旧备注' }
    await h.s.handleEdit(row)
    assert.deepEqual(h.requests, ['s1'])
    assert.equal(h.s.formData.name, '详情s1')
    assert.equal(h.s.formData.parent_id, '')
    assert.equal(h.s.formData.remark, '详情备注')
    assert.equal(h.s.detailLoaded, true)
    assert.equal(row.name, '旧名称')
    await h.s.handleEdit(row)
    assert.deepEqual(h.requests, ['s1', 's1'])
  } finally { h.close() }
})

test('科目详情加载中或失败后禁止提交，不回填列表旧值', async () => {
  const pending = deferred()
  const h = await mountPage('../finance/AccountSubject.vue', { request: () => pending.promise })
  try {
    const loading = h.s.handleEdit({ subject_id: 's1', name: '列表旧值' })
    assert.equal(h.s.detailLoading, true)
    await h.s.handleSubmit(); assert.equal(h.writes.length, 0)
    pending.reject(new Error('断网')); await loading
    assert.equal(h.s.formData.name, '')
    assert.equal(h.s.detailLoaded, false)
    assert.equal(h.errors.length, 1)
    await h.s.handleSubmit(); assert.equal(h.writes.length, 0)
  } finally { h.close() }
})

test('科目切换对象后忽略旧响应，也不由旧请求提前解除加载状态', async () => {
  const a = deferred(), b = deferred()
  const h = await mountPage('../finance/AccountSubject.vue', { request: id => id === 'a' ? a.promise : b.promise })
  try {
    const first = h.s.handleEdit({ subject_id: 'a' })
    const second = h.s.handleEdit({ subject_id: 'b' })
    a.resolve({ data: subject('a') }); await first
    assert.equal(h.s.formData.name, '')
    assert.equal(h.s.detailLoading, true)
    b.resolve({ data: subject('b', { parent_id: 'parent' }) }); await second
    assert.equal(h.s.formData.name, '详情b')
    assert.equal(h.s.formData.parent_id, 'parent')
    assert.equal(h.s.detailLoading, false)
  } finally { h.close() }
})

test('科目关闭或切换新增后忽略迟到响应', async () => {
  const pending = deferred()
  const h = await mountPage('../finance/AccountSubject.vue', { request: () => pending.promise })
  try {
    const loading = h.s.handleEdit({ subject_id: 's1' })
    h.s.dialogVisible = false
    h.s.resetForm()
    h.s.handleAdd(); h.s.formData.name = '新草稿'
    pending.resolve({ data: subject('s1') }); await loading
    assert.equal(h.s.dialogMode, 'add')
    assert.equal(h.s.formData.name, '新草稿')
    await h.s.handleSubmit(); assert.equal(h.writes.length, 1)
  } finally { h.close() }
})

test('科目详情返回其他ID时禁止保存', async () => {
  const h = await mountPage('../finance/AccountSubject.vue', { request: () => ({ data: subject('other') }) })
  try {
    await h.s.handleEdit({ subject_id: 's1' })
    assert.equal(h.s.detailLoaded, false)
    await h.s.handleSubmit(); assert.equal(h.writes.length, 0)
  } finally { h.close() }
})

test('集散位只读详情首次请求一次，重新进入时再次请求', async () => {
  const h = await mountPage('../warehouse/WarehouseConsolidationSpotDetail.vue', { query: { id: 'spot1' } })
  try {
    assert.deepEqual(h.requests, ['spot1'])
    await h.activate(); assert.equal(h.requests.length, 1)
    await h.deactivate(); await h.activate()
    assert.deepEqual(h.requests, ['spot1', 'spot1'])
    assert.equal(h.s.detail.remark, '请求2')
  } finally { h.close() }
})

test('司机校验等待期间离开页面，不提交迟到的保存请求', async () => {
  const validation = deferred()
  const h = await mountPage('../delivery/DriverAdd.vue')
  try {
    h.s.formRef = { validate: () => validation.promise }
    const saving = h.s.handleSubmit()
    await h.deactivate()
    validation.resolve(); await saving
    assert.equal(h.writes.length, 0)
  } finally { h.close() }
})

test('科目校验等待期间切换编辑对象，不将旧保存动作提交到新科目', async () => {
  const validation = deferred()
  const h = await mountPage('../finance/AccountSubject.vue')
  try {
    await h.s.handleEdit({ subject_id: 'a' })
    h.s.formRef = { validate: () => validation.promise, clearValidate() {} }
    const saving = h.s.handleSubmit()
    await h.s.handleEdit({ subject_id: 'b' })
    validation.resolve(); await saving
    assert.equal(h.writes.length, 0)
  } finally { h.close() }
})
