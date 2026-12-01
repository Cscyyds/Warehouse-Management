import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
function handler(file, name, context) {
  const source = parse(readFileSync(new URL(file, import.meta.url), 'utf8')).descriptor.scriptSetup.content
  const ast = ts.createSourceFile('component.ts', source, ts.ScriptTarget.Latest, true)
  const fn = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name)
  assert.ok(fn, name)
  const js = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  return new Function('context', `with(context) { ${js}; return ${name} }`)(context)
}
const selector = './components/NativePickingProductSelector.vue'
const detail = './ProductionNativeBillDetail.vue'
const picker = '../../product/ProductSelectDialog.vue'
const product = id => ({ product_id: id, product_code: id, product_name: id, unit_name: '件' })
function selectionContext() {
  const context = { rows: { value: [] }, props: { disabled: false, submit: async () => false },
    newDraft: (id, code, name, unit) => ({ key: id, productId: id, productCode: code, productName: name, unitName: unit, qty: '', remark: '', xjxc: 0 }), ElMessage: { warning: () => {} } }
  context.draftFor = handler(selector, 'draftFor', context)
  context.syncSelection = handler(selector, 'syncSelection', context)
  return context
}
test('选单跨页保留已填数量，取消勾选移除明细，重新勾选不复用已移除数据', () => {
  const c = selectionContext()
  c.syncSelection([product('a')]); c.rows.value[0].qty = '2.5'
  c.syncSelection([product('a'), product('b')])
  assert.equal(c.rows.value[0].qty, '2.5')
  c.syncSelection([product('b')]); assert.equal(c.rows.value.length, 1)
  c.syncSelection([product('b'), product('a')]); assert.equal(c.rows.value[1].qty, '')
})
test('数量、长度和先进先出仅修改已勾选产品，提交中禁止修改', () => {
  const c = selectionContext(); c.syncSelection([product('a')])
  const update = handler(selector, 'updateField', c), fifo = handler(selector, 'updateFifo', c)
  update(product('b'), 'qty', '9'); assert.equal(c.rows.value[0].qty, '')
  update(product('a'), 'qty', '3'); fifo(product('a'), 1)
  assert.equal(c.rows.value[0].qty, '3'); assert.equal(c.rows.value[0].xjxc, 1)
  c.props.disabled = true; update(product('a'), 'qty', '4'); assert.equal(c.rows.value[0].qty, '3')
})
test('保存失败保留草稿，超200行不提交，成功才返回关闭信号', async () => {
  const c = selectionContext(); let submitted = 0
  c.props.submit = async () => { submitted++; return false }
  c.syncSelection([product('a')]); c.rows.value[0].qty = '3'
  const submit = handler(selector, 'submitSelection', c)
  assert.equal(await submit([product('a')]), false); assert.equal(c.rows.value[0].qty, '3')
  assert.equal(await submit(Array.from({ length: 201 }, (_, i) => product(String(i)))), false)
  assert.equal(submitted, 1)
  c.props.submit = async () => true; assert.equal(await submit([product('a')]), true)
})
test('新增领料和缴库直接进入选单，退料仍保留来源单选择', async () => {
  for (const docKey of ['production-picking','finished-goods-stockin','production-return']) {
    const c = { bill: { value: { version: 2, bill_date: '2026-12-01' } }, busy: { value: false }, editor: { value: null },
      pickingProducts: { value: false }, editorVersion: {}, editorError: {}, line: {}, drafts: {}, sources: {}, sourceVersion: {}, previewResult: {}, headerDate: {}, headerRemark: {},
      isPicking: docKey === 'production-picking', docKey, isReturn: docKey === 'production-return', sourceId: { value: undefined } }
    await handler(detail, 'openEditor', c)('add')
    assert.equal(c.pickingProducts.value, docKey !== 'production-return')
  }
})
test('领料选择窗口关闭直接结束，不返回已移除的新增明细窗口', () => {
  let closed = false
  const c = { busy: { value: false }, pickingProducts: { value: true }, isPicking: true, docKey: 'production-picking', drafts: { value: [product('a')] } }
  handler(detail, 'beforeEditorClose', c)(() => { closed = true })
  assert.equal(closed, true)
})
test('产品选择异步保存失败不关闭，成功关闭；普通选择仍发出原有事件', async () => {
  const events = [], selected = [product('a')]
  const c = { confirming: { value: false }, loading: { value: false }, sequence: 1, fields: { refresh: async () => {} },
    props: { modelValue: true, disabled: false, confirmSelection: async () => false }, pageSession: 'test', localStorage: { getItem: () => 'test' },
    multiple: { value: true }, selectedList: { value: selected }, isRowSelectable: () => true, safeProducts: p => p, emit: (...v) => events.push(v),
    handleClose: () => events.push(['close']), ElMessage: { warning: () => {} } }
  const confirm = handler(picker, 'handleConfirm', c)
  await confirm(); assert.deepEqual(events, [])
  c.props.confirmSelection = async () => true; await confirm(); assert.deepEqual(events, [['close']])
  events.length = 0; delete c.props.confirmSelection; await confirm()
  assert.equal(events[0][0], 'confirm-multiple'); assert.equal(events[1][0], 'close')
})
