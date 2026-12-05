import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { parse } from '@vue/compiler-sfc'
import validator from 'async-validator'
import { buildErrorDialogContent } from './errorDialogModel.ts'
const Schema = validator.default || validator
function bind(file, name, deps = {}) {
 const raw = readFileSync(new URL(file, import.meta.url), 'utf8')
 const source = file.endsWith('.vue') ? parse(raw).descriptor.scriptSetup.content : raw
 const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
 const fn = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name)
 const code = ts.transpileModule(fn.getText(ast).replace('export ', ''), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
 return new Function(...Object.keys(deps), `${code}; return ${name}`)(...Object.values(deps))
}
const file = '../views/production/native/nativeBillForm.ts'
const validQuantity = bind(file, 'validQuantity')
const draftError = bind(file, 'draftError', { validQuantity, normalizeNativeLengthUnit: x => ['m','dm','cm','mm'].includes(x) ? x : undefined })
const draftPayload = bind(file, 'draftPayload')
const line = { key: 'line1', productId: 'P1', sourceItemId: 'S1', qty: '2', length: '', lengthApplicable: true, lengthUnit: 'mm', xjxc: 0, remark: '' }
test('领料单空备注和长度仍存在于序列化后的提交数据中', () => {
 const row = JSON.parse(JSON.stringify(draftPayload([line], false, true)))[0]
 assert.equal(row.remark, '')
 assert.equal(row.length, '')
 assert.equal(row.xjxc, 0)
 assert.equal(draftError([line], false), '')
})
test('领料和退料必填缺失、非法数量在提交前被拦截', () => {
 assert.match(draftError([], false), /至少一条/)
 for (const qty of ['', ' ', '0', '-1', 'abc']) assert.match(draftError([{ ...line, qty }], false), /数量/)
 assert.match(draftError([{ ...line, productId: '' }], false), /产品/)
 assert.match(draftError([{ ...line, sourceItemId: '' }], true), /来源/)
 assert.match(draftError([{ ...line, length: 'abc' }], false), /长度/)
})
test('FormData保留空字符串可按接口启用，其他接口保持原行为', () => {
 const toMultipart = bind('./request.ts', 'toMultipart')
 assert.equal(toMultipart({ visit_plan: '' }).has('visit_plan'), false)
 const form = toMultipart({ visit_plan: '', remark: '', status: 0 }, { preserveEmptyStrings: true })
 assert.equal(form.has('visit_plan'), true)
 assert.equal(form.get('visit_plan'), '')
 assert.equal(form.get('status'), '0')
})
test('拜访任务星号字段配置了真实必填规则，空白计划也无法通过校验', async () => {
 const source = readFileSync(new URL('../config/formConfigs.ts', import.meta.url), 'utf8')
 const block = source.slice(source.indexOf('submitCreate: (data) => createVisitTask'), source.indexOf("key: 'visit_plan'", source.indexOf('submitCreate: (data) => createVisitTask')) + 260)
 for (const key of ['contact_name','contact_phone','visit_address','task_type','salesman_user_id','visit_time','visit_plan']) {
   assert.match(block, new RegExp(`key: '${key}'[^\n]+required: true`))
 }
 const schema = new Schema({ visit_plan: [{ required: true }, { type: 'string', whitespace: true }] })
 for (const value of ['', '   ', undefined]) await assert.rejects(schema.validate({ visit_plan: value }))
 await schema.validate({ visit_plan: '拜访计划' })
})
test('发送仓库失败提示保留单据编号和具体中文原因', () => {
 const content = buildErrorDialogContent('发送仓库失败', { details: ['SCLL202612030001：仓库可用库存不足 2 件'] })
 assert.deepEqual(content.details, ['SCLL202612030001：仓库可用库存不足 2 件'])
})


test('真实领料单保存入口：缺必填时不调用接口，合法数据携带空备注', async () => {
 for (const [date, rows, allowed] of [['', [line], false], ['2026-12-03', [], false], ['2026-12-03', [{ ...line, qty: '' }], false], ['2026-12-03', [{ ...line, productId: '' }], false], ['2026-12-03', [line], true]]) {
  const calls = []
  const deps = {
   busy: { value: false }, error: { value: '' }, billDate: { value: date }, drafts: { value: rows },
   isReturn: false, source: { value: null }, currentPreview: { value: null }, remark: { value: '' },
   docKey: 'production-picking', draftError, draftPayload, saving: { value: false },
   request: { id: () => 'request1', clear() {} },
   createNativeBill: async (doc, payload) => { calls.push(payload); return { data: { bill_id: 'B1' }, message: '成功' } },
   isReplayed: () => false, ElMessage: { success() {} }, reset() {},
   router: { push: async () => {} }, path: '/picking', nativeError: () => ({ message: '失败' }),
   previewResult: { value: null },
  }
  await bind('../views/production/native/ProductionNativeBillCreate.vue', 'save', deps)()
  assert.equal(calls.length, allowed ? 1 : 0)
  if (allowed) {
   assert.equal(calls[0].remark, '')
   assert.equal(calls[0].items[0].length, '')
   assert.equal('source_picking_id' in calls[0], false)
  } else assert.ok(deps.error.value)
 }
})
