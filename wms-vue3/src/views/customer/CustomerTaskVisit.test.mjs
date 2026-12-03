import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
const source = readFileSync(new URL('./CustomerTaskVisit.vue', import.meta.url), 'utf8')
const ast = ts.createSourceFile('page.ts', parse(source).descriptor.scriptSetup.content, ts.ScriptTarget.Latest, true)
function bind(name, deps = {}) {
 const fn = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name)
 const code = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
 return new Function(...Object.keys(deps), `${code}; return ${name}`)(...Object.values(deps))
}
const canAudit = bind('canAudit')
const auditDisabledReason = bind('auditDisabledReason', { canAudit })
test('only completed tasks can be audited; unfinished is labeled correctly', () => {
 for (const status of [0, 1, 3, null, undefined, 'unknown']) assert.equal(canAudit({ audit_status: status }), false)
 for (const status of [2, '2']) assert.equal(canAudit({ audit_status: status }), true)
 const label = bind('auditStatusLabel')
 assert.equal(label(0), '未完成')
 assert.match(label(2), /待审核/)
 assert.match(auditDisabledReason({ audit_status: 0 }), /完成拜访/)
})
test('batch audit sends only completed tasks and restores loading', async () => {
 const calls = [], selectionRows = { value: [0, 2, '2', 1, 3].map((status, i) => ({ visit_task_id: String(i), audit_status: status })) }, batchAuditing = { value: false }
 const handle = bind('handleBatchAudit', { canAudit, selectionRows, batchAuditing,
 ElMessage: { warning: x => calls.push(['warning', x]), success: () => {} },
 promptAction: async () => ({ value: '通过' }), auditVisitTask: async data => calls.push(data), loadData: () => {} })
 await handle()
 assert.deepEqual(calls[0].visit_task_ids, ['1', '2'])
 assert.equal(calls[0].audit_status, 1)
 assert.equal(batchAuditing.value, false)
 selectionRows.value = [{ audit_status: 0 }]
 await handle()
 assert.equal(calls[1][0], 'warning')
})
test('single audit blocks unfinished tasks before prompt and API', async () => {
 const calls = []
 const handle = bind('handleAudit', { canAudit, auditDisabledReason, ElMessage: { warning: () => calls.push('warning') }, promptAction: () => { throw Error('unexpected prompt') } })
 await handle({ audit_status: 0 }, 1)
 assert.deepEqual(calls, ['warning'])
})
