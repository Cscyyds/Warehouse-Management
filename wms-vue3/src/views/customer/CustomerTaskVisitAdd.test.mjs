import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
const source = parse(readFileSync(new URL('./CustomerTaskVisitAdd.vue', import.meta.url), 'utf8')).descriptor.scriptSetup.content
const ast = ts.createSourceFile('CustomerTaskVisitAdd.ts', source, ts.ScriptTarget.Latest, true)
function bind(name, deps) {
 const fn = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name)
 const code = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
 return new Function(...Object.keys(deps), `${code}; return ${name}`)(...Object.values(deps))
}
function harness({ fail = false, valid = true } = {}) {
 const events = []
 const formData = { customer_id: 'C1', customer_name: '客户一', contact_name: '联系人', contact_phone: '123', visit_address: '地址', task_type: '电话回访', salesman_user_id: 'U1', salesman_user_name: '员工一', visit_time: '2026-12-03', visit_plan: '计划一', remark: '备注一' }
 const deps = {
  formData, formRef: { value: { validate: async () => valid, resetFields() {}, clearValidate() {} } },
  submitting: { value: false }, imageFileList: { value: [{ raw: { name: '现场图片' } }] },
  customerDialogVisible: { value: true }, employeeDialogVisible: { value: true },
  createVisitTask: async data => { events.push(['create', structuredClone(data)]); if (fail) throw Error('失败') },
  router: { push: async path => { events.push(['navigate', path]) } },
  tabStore: { invalidateTab: path => events.push(['invalidate', path]) },
  formFullPath: '/customer/task/visit/add',
  showErrorDialog: message => events.push(['error', message]),
 }
 deps.handleReset = bind('handleReset', deps)
 return { ...deps, events, submit: bind('handleSubmit', deps) }
}
test('保存成功后缓存中的新增表单和图片清空，再次进入不继承已提交内容', async () => {
 const h = harness()
 await h.submit()
 for (const [key, value] of Object.entries(h.formData)) assert.equal(value, key === 'task_type' ? '上门拜访' : '', key)
 assert.deepEqual(h.imageFileList.value, [])
 assert.equal(h.events[0][1].visit_plan, '计划一')
 assert.deepEqual(h.events.slice(1), [['navigate', '/customer/task/visit'], ['invalidate', '/customer/task/visit/add']])
 assert.equal(h.submitting.value, false)
})
test('保存失败保留字段和图片，不跳转或作废缓存', async () => {
 const h = harness({ fail: true })
 await h.submit()
 assert.equal(h.formData.visit_plan, '计划一')
 assert.equal(h.imageFileList.value.length, 1)
 assert.equal(h.events.some(e => ['navigate', 'invalidate'].includes(e[0])), false)
 assert.equal(h.submitting.value, false)
})
test('必填校验未通过不提交、不清空草稿', async () => {
 const h = harness({ valid: false })
 await h.submit()
 assert.deepEqual(h.events, [])
 assert.equal(h.formData.visit_plan, '计划一')
})
