import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { parse } from '@vue/compiler-sfc'
const source = readFileSync(new URL('./CustomerTaskVisitAdd.vue', import.meta.url), 'utf8')
const ast = ts.createSourceFile('page.ts', parse(source).descriptor.scriptSetup.content, ts.ScriptTarget.Latest, true)
const fn = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'handleSubmit')
const code = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
function setup(validate, fail = false) {
  const calls = [], submitting = { value: false }, formData = { visit_plan: 'draft' }
  const deps = { formRef: { value: { validate } }, submitting, formData, imageFileList: { value: [] },
    createVisitTask: async data => { calls.push('save'); if (fail) throw Error('failed') },
    router: { push: () => calls.push('route') }, showErrorDialog: () => calls.push('error') }
  return { submit: new Function(...Object.keys(deps), `${code}; return handleSubmit`)(...Object.values(deps)), calls, submitting, formData }
}
test('invalid form stays on page and preserves draft without submitting', async () => {
  for (const validate of [async () => { throw { customer_id: [{ message: 'required' }] } }, async () => false]) {
    const ctx = setup(validate)
    await assert.doesNotReject(ctx.submit())
    assert.deepEqual(ctx.calls, [])
    assert.equal(ctx.submitting.value, false)
    assert.equal(ctx.formData.visit_plan, 'draft')
  }
})
test('valid form saves; API errors show feedback and reset loading', async () => {
  for (const fail of [false, true]) {
    const ctx = setup(async () => true, fail)
    await ctx.submit()
    assert.deepEqual(ctx.calls, ['save', fail ? 'error' : 'route'])
    assert.equal(ctx.submitting.value, false)
  }
})
