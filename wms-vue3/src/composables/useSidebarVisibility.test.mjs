import { test } from 'node:test'
import assert from 'node:assert/strict'
import { effectScope, nextTick, ref } from 'vue'
import { useSidebarVisibility } from './useSidebarVisibility.ts'

function mockGlobal(t, key, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, key)
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, key, previous)
    else delete globalThis[key]
  })
}

function setup(t, initial = {}, tablet = false) {
  const values = new Map(Object.entries(initial))
  mockGlobal(t, 'localStorage', {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  })
  mockGlobal(t, 'window', { matchMedia: () => ({ matches: true }) })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const scope = effectScope(), mobile = ref(false), tabletDown = ref(tablet)
  const sidebar = scope.run(() => useSidebarVisibility(mobile, tabletDown))
  t.after(() => scope.stop())
  return { sidebar, values, mobile, scope }
}

test('手动模式保留原折叠偏好，悬停不改变手动显隐', t => {
  const { sidebar: s, values } = setup(t, { sidebar_collapsed: '1' })
  assert.equal(s.isAuto.value, false)
  s.onPointerEnter({ pointerType: 'mouse' })
  assert.equal(s.collapsed.value, true)
  s.toggle()
  assert.equal(s.collapsed.value, false)
  assert.equal(values.get('sidebar_collapsed'), '0')
  s.onPointerLeave({ pointerType: 'mouse' })
  t.mock.timers.tick(1000)
  assert.equal(s.collapsed.value, false)
})

test('自动模式刷新默认隐藏，移出延迟300ms，快速移回取消隐藏', t => {
  const { sidebar: s, values } = setup(t, { sidebar_mode: 'auto', sidebar_collapsed: '1' })
  assert.equal(s.collapsed.value, true)
  s.onPointerEnter({ pointerType: 'mouse' })
  assert.equal(s.collapsed.value, false)
  s.onPointerLeave({ pointerType: 'mouse' })
  t.mock.timers.tick(299)
  assert.equal(s.collapsed.value, false)
  s.onPointerEnter({ pointerType: 'mouse' })
  t.mock.timers.tick(1000)
  assert.equal(s.collapsed.value, false)
  s.onPointerLeave({ pointerType: 'mouse' })
  t.mock.timers.tick(300)
  assert.equal(s.collapsed.value, true)
  assert.equal(values.get('sidebar_collapsed'), '1')
})

test('模式切换记忆选择，恢复手动状态，旧隐藏计时器不影响新模式', t => {
  const { sidebar: s, values } = setup(t)
  s.onPointerEnter({ pointerType: 'mouse' })
  s.setMode('auto')
  assert.equal(values.get('sidebar_mode'), 'auto')
  s.onPointerLeave({ pointerType: 'mouse' })
  s.setMode('manual')
  t.mock.timers.tick(1000)
  assert.equal(s.collapsed.value, false)
  assert.equal(values.get('sidebar_mode'), 'manual')
})

test('快速掠过感应区、尚未进入滑出的面板时仍会自动收起', t => {
  const { sidebar: s } = setup(t, { sidebar_mode: 'auto' })
  s.onTriggerPointerEnter({ pointerType: 'mouse' })
  assert.equal(s.collapsed.value, false)
  t.mock.timers.tick(300)
  assert.equal(s.collapsed.value, true)
  s.onTriggerPointerEnter({ pointerType: 'mouse' })
  s.onPointerEnter({ pointerType: 'mouse' })
  t.mock.timers.tick(500)
  assert.equal(s.collapsed.value, false)
})

test('顶部分类临时展开不落盘，自动模式给出移入时间后仍能隐藏', t => {
  const { sidebar: s, values } = setup(t, { sidebar_collapsed: '1' })
  s.expandForSession()
  assert.equal(s.collapsed.value, false)
  assert.equal(values.get('sidebar_collapsed'), '1')
  s.setMode('auto')
  s.hide()
  s.expandForSession()
  t.mock.timers.tick(1199)
  assert.equal(s.collapsed.value, false)
  t.mock.timers.tick(1)
  assert.equal(s.collapsed.value, true)
  s.expandForSession()
  s.onPointerEnter({ pointerType: 'mouse' })
  t.mock.timers.tick(1500)
  assert.equal(s.collapsed.value, false)
})

test('触屏通过点击展开，兼容合成pointerleave，并可点击内容收起', t => {
  const { sidebar: s } = setup(t, { sidebar_mode: 'auto' })
  s.toggle()
  s.onPointerEnter({ pointerType: 'touch' })
  s.onPointerLeave({ pointerType: 'touch' })
  t.mock.timers.tick(1000)
  assert.equal(s.collapsed.value, false)
  s.onOutsidePointerDown({ pointerType: 'touch', target: { closest: () => ({}) } })
  assert.equal(s.collapsed.value, false)
  s.onOutsidePointerDown({ pointerType: 'touch', target: { closest: () => null } })
  assert.equal(s.collapsed.value, true)
})

test('键盘操作菜单时不自动隐藏，焦点离开后隐藏', t => {
  const { sidebar: s } = setup(t, { sidebar_mode: 'auto' })
  mockGlobal(t, 'Node', class {})
  s.onFocusIn({ target: { matches: () => true } })
  s.onPointerLeave({ pointerType: 'mouse' })
  t.mock.timers.tick(1000)
  assert.equal(s.collapsed.value, false)
  s.onFocusOut({ relatedTarget: null })
  t.mock.timers.tick(300)
  assert.equal(s.collapsed.value, true)
})

test('小屏自动折叠不覆盖手动偏好，销毁时取消待执行计时器', async t => {
  const { sidebar: s, mobile, values, scope } = setup(t, { sidebar_collapsed: '0' })
  mobile.value = true
  await nextTick()
  assert.equal(s.collapsed.value, true)
  assert.equal(values.get('sidebar_collapsed'), '0')
  s.setMode('auto')
  scope.stop()
  t.mock.timers.tick(1000)
  assert.equal(s.collapsed.value, false)
})

test('未设置过的平板默认折叠；本地存储不可用时仍可切换模式', t => {
  const { sidebar: s } = setup(t, {}, true)
  assert.equal(s.collapsed.value, true)
  t.mock.method(globalThis.localStorage, 'setItem', () => { throw new Error('unavailable') })
  s.toggle()
  s.setMode('auto')
  assert.equal(s.isAuto.value, true)
})
