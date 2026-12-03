import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import { computed, ref } from 'vue'
const file = readFileSync(new URL('./ProductSelectDialog.vue', import.meta.url), 'utf8')
const ast = ts.createSourceFile('selector.ts', parse(file).descriptor.scriptSetup.content, ts.ScriptTarget.Latest, true)
const wanted = ['excludedIdSet', 'hiddenIdSet', 'visibleProducts']
const nodes = ast.statements.filter(n => ts.isVariableStatement(n) && n.declarationList.declarations.some(d => wanted.includes(d.name.getText(ast))) || ts.isFunctionDeclaration(n) && n.name?.text === 'isRowSelectable')
const code = ts.transpileModule(nodes.map(n => n.getText(ast)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
function selector(props) {
  return new Function('props', 'rawList', 'computed', `${code}; return { visibleProducts, isRowSelectable }`)(props, ref([{ product_id: 'self' }, { product_id: 'bound' }, { product_id: 'other' }]), computed)
}
test('current combined product is hidden and cannot be returned; bound products remain visible', () => {
  const s = selector({ hiddenIds: ['self'], excludeIds: ['bound'] })
  assert.deepEqual(s.visibleProducts.value.map(row => row.product_id), ['bound', 'other'])
  assert.equal(s.isRowSelectable({ product_id: 'self' }), false)
  assert.equal(s.isRowSelectable({ product_id: 'bound' }), false)
  assert.equal(s.isRowSelectable({ product_id: 'other' }), true)
  const detail = readFileSync(new URL('./ProductCombinedDetail.vue', import.meta.url), 'utf8')
  assert.match(detail, /:hidden-ids="\[productId\]"/)
})
test('other callers without hidden IDs retain all products', () => {
  assert.equal(selector({}).visibleProducts.value.length, 3)
})
