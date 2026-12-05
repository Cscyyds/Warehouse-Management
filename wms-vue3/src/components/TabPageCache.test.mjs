import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import ts from 'typescript'
import * as Vue from 'vue'
const require = createRequire(import.meta.url)
const Router = require('vue-router'), Pinia = require('pinia')
function evaluate(source, imports) {
  const exports = {}
  const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
  new Function('require', 'exports', code)(name => { assert.ok(name in imports, name); return imports[name] }, exports)
  return exports
}
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const Cache = evaluate(read('./TabPageCache.ts'), { vue: Vue }).default
const { useTabStore } = evaluate(read('../stores/tab.ts'), { vue: Vue, pinia: Pinia })
const layout = read('../layout/MainLayout.vue').split('<script setup lang="ts">')[1].split('</script>')[0]
const ast = ts.createSourceFile('layout.ts', layout, ts.ScriptTarget.Latest, true)
const handlers = ts.transpileModule(ast.statements.filter(n => ts.isFunctionDeclaration(n) && ['handleCloseTab', 'handleTabCommand'].includes(n.name?.text)).map(n => n.getText(ast)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
const A = '/common/add?type=salesOrder&id=a&mode=edit', B = '/common/add?type=salesOrder&id=b&mode=edit', C = '/common/add?type=purchaseOrder&id=c&mode=edit'
const node = type => ({ type, children: [], parent: null })
const renderer = Vue.createRenderer({
  createElement: node, createText: node, createComment: node,
  setText(n, text) { n.text = text }, setElementText(n, text) { n.text = text }, patchProp() {},
  parentNode: n => n.parent, nextSibling(n) { const siblings = n.parent?.children || []; return siblings[siblings.indexOf(n) + 1] || null },
  insert(n, parent, anchor) { if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1); const i = anchor ? parent.children.indexOf(anchor) : -1; parent.children.splice(i < 0 ? parent.children.length : i, 0, n); n.parent = parent },
  remove(n) { if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1); n.parent = null },
})
const settle = async () => { for (let i = 0; i < 5; i++) await Vue.nextTick() }
async function harness(t, max = 30) {
  const records = [], live = new Set()
  function page(name) {
    return Vue.defineComponent({ name, setup() {
      const path = Router.useRoute().fullPath
      const record = { path, draft: Vue.ref(''), activations: 0, destroyed: false }
      records.push(record)
      Vue.onMounted(() => live.add(record))
      Vue.onActivated(() => record.activations++)
      Vue.onUnmounted(() => { record.destroyed = true; live.delete(record) })
      return () => Vue.h('div', record.draft.value)
    } })
  }
  const router = Router.createRouter({ history: Router.createMemoryHistory(), routes: [
    { path: '/common/add', component: page('AddTemplate') },
    { path: '/dashboard', component: page('Dashboard') },
  ] })
  const pinia = Pinia.createPinia(), tabs = useTabStore(pinia)
  await router.push(A)
  const stop = Vue.watch(() => router.currentRoute.value.fullPath, path => tabs.addTab(path, path), { immediate: true })
  const app = renderer.createApp({ render: () => Vue.h(Router.RouterView, null, {
    default: ({ Component, route }) => Vue.h(Cache, { page: Component, path: route.fullPath, openPaths: tabs.tabs.map(tab => tab.path), versions: tabs.remountTicks, excludedNames: ['Dashboard'], max }),
  }) })
  app.use(pinia); app.use(router); app.mount(node('root')); await settle()
  const route = { get fullPath() { return router.currentRoute.value.fullPath }, get path() { return router.currentRoute.value.path } }
  const actions = new Function('tabStore', 'route', 'router', handlers+';return { close: handleCloseTab, command: handleTabCommand }')(tabs, route, router)
  t.after(() => { stop(); app.unmount() })
  return { records, live, tabs, router, route, ...actions,
    current: () => records.filter(r => r.path === route.fullPath && !r.destroyed).at(-1),
    go: async path => { await router.push(path); await settle() },
  }
}

test('相同表单组件的两个标签独立保留草稿和激活生命周期，首次只挂载一次', async t => {
  const h = await harness(t), a = h.current(); a.draft.value = '未保存A'
  assert.equal(h.records.length, 1); assert.equal(a.activations, 1)
  await h.go(B); const b = h.current(); b.draft.value = '未保存B'
  await h.go(A); assert.equal(h.current(), a); assert.equal(a.draft.value, '未保存A'); assert.equal(a.activations, 2)
  await h.go(B); assert.equal(h.current(), b); assert.equal(b.draft.value, '未保存B')
})

test('关闭后台标签释放指定实例，不切走当前页、不影响同组件另一标签', async t => {
  const h = await harness(t), a = h.current(); await h.go(B); const b = h.current()
  await h.close(A); await settle()
  assert.equal(a.destroyed, true); assert.equal(b.destroyed, false); assert.equal(h.route.fullPath, B)
  assert.equal(h.live.size, 1); assert.equal(h.tabs.remountTicks[A], undefined)
  await h.go(A); assert.notEqual(h.current(), a); assert.equal(h.current().draft.value, '')
})

test('关闭当前表单先导航再释放，避免关闭途中重新挂载', async t => {
  const h = await harness(t), a = h.current(); await h.go(B); const b = h.current()
  await h.close(B); await settle()
  assert.equal(h.route.fullPath, A); assert.equal(h.current(), a); assert.equal(b.destroyed, true)
  assert.equal(h.records.filter(r => r.path === B).length, 1)
})

test('关闭其他与全部标签立即释放页面，保留当前草稿', async t => {
  const h = await harness(t), a = h.current(); await h.go(B); const b = h.current(); b.draft.value = '保留'
  await h.command('closeOther'); await settle()
  assert.equal(a.destroyed, true); assert.equal(h.current(), b); assert.equal(b.draft.value, '保留')
  await h.command('closeAll'); await settle()
  assert.equal(b.destroyed, true); assert.deepEqual(h.tabs.tabs.map(tab => tab.path), ['/dashboard'])
  assert.deepEqual(Object.keys(h.tabs.remountTicks), [])
})

test('页面守卫阻止离开时不关闭当前标签，也不丢弃草稿', async t => {
  const h = await harness(t), a = h.current(); a.draft.value = '保留草稿'
  h.router.beforeEach(() => false)
  await h.close(A); await settle()
  assert.equal(h.current(), a); assert.equal(a.destroyed, false); assert.equal(a.draft.value, '保留草稿')
  assert.ok(h.tabs.tabs.some(tab => tab.path === A))
  await h.command('closeAll'); await settle(); assert.equal(a.destroyed, false)
})

test('保存作废后台标签会立即卸载旧实例，当前标签保持不动', async t => {
  const h = await harness(t), a = h.current(); await h.go(B); const b = h.current()
  h.tabs.invalidateTab(A); await settle()
  assert.equal(a.destroyed, true); assert.equal(h.current(), b)
  await h.go(A); assert.notEqual(h.current(), a)
})

test('LRU到达上限释放最久未访问的页面，不淘汰刚访问的草稿', async t => {
  const h = await harness(t, 2), a = h.current(); a.draft.value = '保留A'
  await h.go(B); const b = h.current(); await h.go(A); await h.go(C)
  assert.equal(b.destroyed, true); assert.equal(a.destroyed, false); assert.equal(h.live.size, 2)
  await h.go(A); assert.equal(h.current(), a); assert.equal(a.draft.value, '保留A')
})

test('排除缓存的仪表盘离开即卸载，返回时创建新实例', async t => {
  const h = await harness(t)
  await h.go('/dashboard'); const dashboard = h.current(); assert.equal(dashboard.activations, 0)
  await h.go(A); assert.equal(dashboard.destroyed, true)
  await h.go('/dashboard'); assert.notEqual(h.current(), dashboard)
})

test('同一轮关闭后立即重开也不能复用旧草稿', async t => {
  const h = await harness(t), a = h.current(); await h.go(B)
  h.tabs.closeTab(A); h.tabs.addTab(A, '重开'); await settle()
  assert.equal(a.destroyed, true); await h.go(A); assert.notEqual(h.current(), a)
})

test('连续打开并关闭100张单据，页面实例和版本记录不会随历史标签累积', async t => {
  const h = await harness(t); let previous = A
  for (let i = 0; i < 100; i++) {
    const path = `/common/add?type=salesOrder&id=stress-${i}&mode=edit`
    await h.go(path); await h.close(previous); await settle(); previous = path
    assert.equal(h.live.size, 1)
    assert.equal(Object.keys(h.tabs.remountTicks).length, 1)
  }
  assert.equal(h.records.filter(r => r.destroyed).length, 100)
})

test('当前表单保存失效时原地重建一次，支持批量生单推进下一张', async t => {
  const h = await harness(t), a = h.current(); a.draft.value = '已保存草稿'
  h.tabs.invalidateTab(A); await settle()
  assert.equal(a.destroyed, true)
  assert.notEqual(h.current(), a); assert.equal(h.current().draft.value, '')
  assert.equal(h.records.filter(r => r.path === A).length, 2)
  assert.equal(h.current().activations, 1)
})
