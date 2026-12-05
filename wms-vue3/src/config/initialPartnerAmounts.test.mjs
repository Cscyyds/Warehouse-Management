import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import validator from 'async-validator'
const Schema = validator.default || validator
const source = readFileSync(new URL('./formConfigs.ts', import.meta.url), 'utf8')
const ast = ts.createSourceFile('formConfigs.ts', source, ts.ScriptTarget.Latest, true)
const fields = []
function visit(node) {
  if (ts.isObjectLiteralExpression(node)) {
    const props = Object.fromEntries(node.properties.filter(ts.isPropertyAssignment).map(p => [p.name.getText(ast), p.initializer.getText(ast)]))
    if (["'credit_amount'", "'gift_amount'"].includes(props.key) && props.type === "'number'" && props.disabledInEdit === 'true') {
      const code = ts.transpileModule(`const field = ${node.getText(ast)}`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
      fields.push(new Function(`${code}; return field`)())
    }
  }
  ts.forEachChild(node, visit)
}
visit(ast)
test('客户和供应商新增初始金额均可填写，编辑禁用，校验非负金额', async () => {
  assert.equal(fields.length, 4)
  for (const field of fields) {
    assert.notEqual(field.disabled, true)
    assert.equal(field.precision, 2)
    assert.equal(field.defaultValue, 0)
    const schema = new Schema({ amount: field.rules })
    await schema.validate({ amount: 0 })
    await schema.validate({ amount: 123.45 })
    await assert.rejects(schema.validate({ amount: -1 }))
    await assert.rejects(schema.validate({ amount: 'abc' }))
  }
})
