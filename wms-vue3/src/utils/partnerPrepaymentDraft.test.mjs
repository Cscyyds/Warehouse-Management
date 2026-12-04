import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { parse } from '@vue/compiler-sfc'
import { formPresetKey, preparePartnerPrepaymentDraft } from './partnerPrepaymentDraft.ts'
const source = readFileSync(new URL('../views/common/AddTemplate.vue', import.meta.url), 'utf8')
const ast = ts.createSourceFile('page.ts', parse(source).descriptor.scriptSetup.content, ts.ScriptTarget.Latest, true)
const fn = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'applyPresetData')
const code = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText

test('supplier/customer links carry independent drafts consumed into actual dynamic tables once', async () => {
 const old = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
 const values = new Map()
 Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: k => values.get(k), setItem: (k,v) => values.set(k,v), removeItem: k => values.delete(k) } })
 try {
  for (const kind of ['supplier', 'customer']) {
   const partner = { [`${kind}_id`]: `${kind}-1`, [`${kind}_name`]: '单位甲', prepayment_amount: '9000' }
   const target = preparePartnerPrepaymentDraft(kind, partner)
   const other = preparePartnerPrepaymentDraft(kind, { [`${kind}_id`]: `${kind}-2`, [`${kind}_name`]: '单位乙' })
   assert.notEqual(target.query.presetId, other.query.presetId)
   assert.equal(target.path, '/common/add')
   const type = kind === 'supplier' ? 'prepaymentOrder' : 'precollectionOrder'
   assert.equal(target.query.type, type)
   const formData = {}, dynamicTableData = {}
   const deps = { formPresetKey, formQuery: target.query, config: { value: { type, tabs: [{ fields: [{ key: 'items', type: 'dynamic-table' }] }] } },
    safeParseJson: JSON.parse, clearTreePickState: () => {}, formData, dynamicTableData, refreshDerivedFields: async () => {}, batchMeta: { value: null } }
   const consume = new Function(...Object.keys(deps), `${code}; return applyPresetData`)(...Object.values(deps))
   assert.equal(await consume(), true)
   assert.equal(dynamicTableData.items[0][`${kind}_id`], `${kind}-1`)
   assert.equal(dynamicTableData.items[0][`${kind}_name`], '单位甲')
   assert.equal(dynamicTableData.items[0].prepayment_amount, '')
   assert.equal(formData.items, dynamicTableData.items)
   dynamicTableData.items[0].prepayment_amount = '123'
   assert.equal(await consume(), false)
   assert.equal(formData.items[0].prepayment_amount, '123')
   assert.ok(values.has(formPresetKey(type, other.query.presetId)))
  }
  assert.equal(preparePartnerPrepaymentDraft('supplier', {}), null)
  assert.equal(formPresetKey('salesOrder'), 'presetData:salesOrder')
 } finally { if (old) Object.defineProperty(globalThis, 'sessionStorage', old); else delete globalThis.sessionStorage }
})

test('entry buttons require matching create permissions and new supplier title keeps its permission mapping', () => {
 for (const [path, endpoint] of [['../views/purchase/supplier/SupplierPrepayment.vue', 'prepayment-orders/create'], ['../views/customer/CustomerFinancePrepay.vue', 'precollection-orders/create']]) {
  const text = readFileSync(new URL(path, import.meta.url), 'utf8')
  assert.ok(text.includes(endpoint))
  assert.ok(text.includes('preparePartnerPrepaymentDraft'))
 }
 for (const path of ['../config/menuPermissionMap.ts', '../config/pagePermissionMap.ts']) {
  assert.ok(readFileSync(new URL(path, import.meta.url), 'utf8').includes("'供应商预存款':"))
 }
})
