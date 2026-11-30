import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

function parse(path) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  return ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)
}
function compile(source, names, values) {
  const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  return new Function(...names, code)(...values)
}

test('position edit preserves cleared, changed, and omitted remarks in the request', async () => {
  const api = parse('../api/modules/position.ts')
  const fn = name => api.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(api).replace('export ', '')
  let request
  const updatePost = compile(`${fn('toFormData')}\n${fn('updatePost')}\nreturn updatePost`, ['post'], [(url, data) => { request = { url, data } }])

  const forms = parse('./formConfigs.ts')
  let config
  function walk(node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(forms) === 'position') config = node.initializer
    ts.forEachChild(node, walk)
  }
  walk(forms)
  const update = config.properties.find(node => node.name?.getText(forms) === 'submitUpdate').initializer.getText(forms)
  const submit = compile(`return (${update})`, ['updatePost'], [updatePost])

  for (const [value, expected] of [['', ''], ['new remark', 'new remark'], [undefined, null]]) {
    await submit('post-1', { post_name: 'test', post_category: 'OTHER', sort_no: 1, status: 1, remark: value })
    assert.equal(request.url, '/api/v1/tenant-posts/update')
    assert.equal(request.data.get('remark'), expected)
  }
})
