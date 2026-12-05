import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
const source = parse(readFileSync(new URL('./ProductCombinedDetail.vue', import.meta.url), 'utf8')).descriptor.scriptSetup.content
const ast = ts.createSourceFile('page.ts', source, ts.ScriptTarget.Latest, true)
const fn = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'validateRows')
const code = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
const validate = new Function('canEditUnitPrice', 'originalMap', `${code}; return validateRows`)({ value: true }, new Map())
test('new and edited component prices below minimum are allowed', () => {
  for (const __isNew of [true, false]) for (const unit_price of ['0', '1', '10']) {
    assert.doesNotThrow(() => validate([{ num: 1, unit_price, min_sale_price: '10', __isNew }]))
  }
})
test('required numeric nonnegative prices and positive integer quantities remain enforced', () => {
  for (const unit_price of ['', '-1', 'abc']) assert.throws(() => validate([{ num: 1, unit_price, __isNew: true }]))
  for (const num of [0, -1, 1.5]) assert.throws(() => validate([{ num, unit_price: '1', __isNew: true }]))
})
