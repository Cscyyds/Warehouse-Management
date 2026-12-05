import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse, compileScript } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as Vue from 'vue'
import * as amounts from '../utils/documentFinalAmounts.ts'

const descriptor = parse(readFileSync(new URL('./DocumentFinalAmountColumn.vue', import.meta.url), 'utf8')).descriptor
const code = ts.transpileModule(compileScript(descriptor, { id: 'final-amount-test' }).content,
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
const tick = async () => { await Promise.resolve(); await Vue.nextTick(); await Promise.resolve(); await Vue.nextTick() }
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done }); return { promise, resolve } }
function header(id = 'order-1') {
  return { sales_order_id: id, return_method: 'REFUND_ONLY', return_amount: '36.00', refund_gift_amount: '5.00', refund_prepayment_amount: '9.00',
    items: [{ sales_order_item_id: 'item-1', amount: '50.00', return_tax_amount: '0.00', return_gift_amount: '5.00', return_qty: 0 }] }
}
function source(id = 'order-1') {
  return { sales_order_id: id, total_sales_amount: '100.00', total_tax_amount: '0.00', rounding_amount: '0.00', use_gift_amount: '10.00', use_prepayment_amount: '18.00',
    items: [{ sales_order_item_id: 'item-1', line_receivable_amount: '100.00', line_use_gift_amount: '10.00' }] }
}
async function mount(data, request) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => 'session-1' } })
  const imports = { vue: Vue, '@/api': { getSalesOrderDetailV2: request, getPurchaseOrderDetail: request }, '@/utils/documentFinalAmounts': amounts }
  const exports = {}
  new Function('require', 'exports', code)(name => imports[name], exports)
  const component = exports.default; component.render = () => null
  const renderer = Vue.createRenderer({
    createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
    setText() {}, setElementText() {}, parentNode: () => null, nextSibling: () => null,
    insert() {}, remove() {}, patchProp() {},
  })
  const current = Vue.shallowRef(data)
  const app = renderer.createApp({ render: () => Vue.h(component, { scene: 'salesReturn', header: current.value }) })
  app.mount({}); await tick()
  const instance = app._instance.subTree.component
  return { state: instance.setupState, current, instance,
    close() { app.unmount(); if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else delete globalThis.localStorage },
  }
}

test('退货详情只补读一次原单，并以局部错误展示代替全局错误弹窗', async () => {
  const calls = []
  const h = await mount(header(), async (...args) => { calls.push(args); throw new Error('denied') })
  try {
    assert.deepEqual(calls, [['order-1', { silent: true }]])
    assert.equal(h.state.result.total, null)
    assert.match(h.state.explanation, /读取失败/)
  } finally { h.close() }
})

test('不涉及应退预存款时不查询原单，也不写回退货数据', async () => {
  const data = header(); data.refund_prepayment_amount = '0.00'; data.return_amount = '45.00'
  const before = JSON.stringify(data)
  const h = await mount(data, async () => { assert.fail('不应查询原单') })
  try {
    assert.equal(h.state.result.total, '45.00')
    assert.equal(JSON.stringify(data), before)
  } finally { h.close() }
})

test('重新加载另一张详情时忽略先前迟到的原单响应', async () => {
  const first = deferred(), second = deferred()
  const h = await mount(header(), id => id === 'order-1' ? first.promise : second.promise)
  try {
    h.current.value = header('order-2'); await tick()
    first.resolve({ data: source() }); await tick()
    assert.equal(h.state.result.total, null)
    second.resolve({ data: source('order-2') }); await tick()
    assert.equal(h.state.result.total, '36.00')
    assert.match(h.state.explanation, /本列合计 36.00/)
  } finally { h.close() }
})

test('关闭详情后不会接收迟到的原单金额', async () => {
  const pending = deferred()
  const h = await mount(header(), () => pending.promise)
  h.close()
  pending.resolve({ data: source() }); await tick()
  assert.equal(h.state.source, undefined)
})
