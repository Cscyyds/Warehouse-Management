import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import ts from 'typescript'
import { parse, compileScript } from '@vue/compiler-sfc'
import { createSSRApp, h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import * as amounts from './pendingDocumentAmount.ts'

const { formatPendingDocumentAmount: format, pendingAmountHint: hint, formatDocumentAmount } = amounts

test('未审核、反审核、审核失败及未知状态不展示后端零值或残留数值', () => {
  for (const status of [0, '0', 2, '2', 3, '3', undefined, null, '', true]) {
    for (const value of [0, '0.00', '123.45', undefined]) {
      assert.equal(format(value, status), '-')
      assert.equal(hint(value, status), '审核通过后生成该金额')
    }
  }
})
test('审核通过后的真实零值与正数正常保留，支持字符串状态', () => {
  for (const status of [1, '1']) {
    for (const value of [0, '0', '0.00']) {
      assert.equal(format(value, status), '0.00')
      assert.equal(hint(value, status), '')
    }
    assert.equal(format('1234.50', status), '1,234.50')
  }
})
test('已审核但未返回字段或非法金额时不伪造零，提示刷新', () => {
  for (const value of [undefined, null, '', ' ', 'bad', Infinity, NaN, false, [], {}]) {
    assert.equal(format(value, 1), '-')
    assert.equal(hint(value, 1), '暂未返回金额，请刷新后重试')
  }
})
test('应退资源金额不受审核状态控制，缺失与零分开显示', () => {
  assert.equal(formatDocumentAmount(undefined), '-')
  assert.equal(formatDocumentAmount(null), '-')
  assert.equal(formatDocumentAmount('0.00'), '0.00')
  assert.equal(formatDocumentAmount('123.45'), '123.45')
})

// 编译并渲染实际单元格组件，验证显示与提示，而非仅验证计算函数。
const require = createRequire(import.meta.url)
const file = new URL('../components/PendingDocumentAmount.vue', import.meta.url)
const { descriptor, errors } = parse(readFileSync(file, 'utf8'))
assert.deepEqual(errors, [])
const compiled = compileScript(descriptor, { id: 'pending-amount-test', inlineTemplate: true })
const js = ts.transpileModule(compiled.content, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
const module = { exports: {} }
new Function('require', 'module', 'exports', js)(name => name === '@/utils/pendingDocumentAmount' ? amounts : require(name), module, module.exports)
const Component = module.exports.default
async function render(value, auditStatus) {
  const app = createSSRApp(Component, { value, auditStatus })
  app.component('ElTooltip', { props: ['content'], setup: (props, { slots }) => () => h('span', { 'data-tip': props.content }, slots.default?.()) })
  app.component('ElIcon', { setup: (_, { slots }) => () => h('i', slots.default?.()) })
  return renderToString(app)
}
test('实际单元格：未审核时展示横杠和审核提示，审核后零金额展示0.00', async () => {
  const pending = await render('0.00', 0)
  assert.match(pending, /审核通过后生成该金额/)
  assert.match(pending, /class="pending-document-amount cell-empty"/)
  assert.match(pending, />- /)
  assert.doesNotMatch(pending, /0\.00/)
  const approved = await render('0.00', '1')
  assert.match(approved, /0\.00/)
  assert.doesNotMatch(approved, /审核通过后/)
})
test('实际单元格：已审核缺字段提示与未审核提示不同', async () => {
  const html = await render(undefined, 1)
  assert.match(html, /暂未返回金额，请刷新后重试/)
  assert.match(html, />- /)
})
