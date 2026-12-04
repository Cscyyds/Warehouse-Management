import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { parse, compileScript } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as Vue from 'vue'

const renderer = Vue.createRenderer({ createElement: () => ({}), createText: () => ({}), createComment: () => ({}), insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {}, parentNode: () => null, nextSibling: () => null })
const code = ts.transpileModule(compileScript(parse(readFileSync(new URL('./ListTemplate.vue', import.meta.url), 'utf8')).descriptor, { id: 'list-resources' }).content, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
const tick = async () => { for (let i = 0; i < 4; i++) await Vue.nextTick() }

test('缓存列表停用时释放观察器、Sortable和拖拽监听，恢复时重新绑定且不重置布局', async () => {
  const saved = ['document', 'localStorage', 'MutationObserver', 'ResizeObserver'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)])
  const observers = new Set(), sortables = new Set(), listeners = new Map()
  const storage = new Map()
  class Observer { observe() { observers.add(this) } disconnect() { observers.delete(this) } }
  globalThis.MutationObserver = Observer; globalThis.ResizeObserver = Observer
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }
  globalThis.document = { body: { style: {} },
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn) },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn) },
  }
  const imports = { vue: Vue, '@element-plus/icons-vue': {}, xlsx: {},
    sortablejs: { default: { create() { const sortable = { destroy: () => sortables.delete(sortable) }; sortables.add(sortable); return sortable } } },
    '@/utils/tableColumnResizeEnhancer': { TABLE_RESIZE_HOT_ZONE: 10 }, '@/utils/date': {}, '@/utils/data': { global_opt_width: 300 },
    '@/composables/useBreakpoint': { useBreakpoint: () => ({ isTabletDown: Vue.ref(false), isCompact: Vue.ref(false) }) },
    '@/stores/permission': { usePermissionStore: () => ({ hasUrlPerm: () => true }) },
  }
  let app
  try {
    const exports = {}; new Function('require', 'exports', code)(name => name.endsWith('.vue') ? {} : (assert.ok(name in imports, name), imports[name]), exports)
    const component = exports.default; component.render = () => null
    app = renderer.createApp(component, { title: '列表', page: 3, pageSize: 20, total: 100 }); app.config.warnHandler = () => {}
    const vm = app.mount({}); await tick(); const s = vm.$.setupState
    for (const hook of vm.$.a || []) await hook()
    s.contentPanelRef = { clientWidth: 1200, querySelector: () => ({ children: [{}] }) }
    s.startTableObservers()
    assert.equal(observers.size, 2); assert.equal(sortables.size, 1)
    s.treePaneWidth = 260; s.startResize({ clientX: 10 })
    assert.equal(listeners.get('mousemove').size, 1)
    for (const hook of vm.$.da || []) await hook()
    assert.equal(observers.size, 0); assert.equal(sortables.size, 0)
    assert.equal(listeners.get('mousemove').size, 0); assert.equal(listeners.get('mouseup').size, 0)
    assert.equal(document.body.style.cursor, '')
    await s.rebuildTableAndSortable(); assert.equal(sortables.size, 0)
    for (const hook of vm.$.a || []) await hook()
    await tick()
    assert.equal(observers.size, 2); assert.equal(sortables.size, 1); assert.equal(s.treePaneWidth, 260)
    app.unmount(); app = undefined
    assert.equal(observers.size, 0); assert.equal(sortables.size, 0)
  } finally {
    app?.unmount()
    for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key] }
  }
})
