import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'

function handler(file, name, context) {
  const text = parse(readFileSync(new URL(file, import.meta.url), 'utf8')).descriptor.scriptSetup.content
  const ast = ts.createSourceFile('component.ts', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const fn = ast.statements.find(x => ts.isFunctionDeclaration(x) && x.name?.text === name)
  assert.ok(fn, name)
  const js = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  return new Function('context', `with (context) { ${js}\nreturn ${name} }`)(context)
}

const bill = (id, allowed = true) => ({ bill_id: id, bill_no: `NO-${id}`, version: 4, allowed })

test('批量选择校验整批状态与数量，不悄悄跳过无效单据', async () => {
  const errors = []
  const ctx = { selectedRows: { value: [bill('1'), bill('2', false)] }, batchTargets: { value: [] }, batchAction: { value: null },
    showErrorDialog: (text, options) => errors.push([text, ...(options?.details || [])].join(' ')),
    nativeActionBlocker: row => row.allowed ? undefined : '当前状态不允许审核',
    BATCH_BILL_ACTION_LABELS: { approve: '审核', unaudit: '反审核' },
    canRunBillAction: (_action, row) => row.allowed }
  const select = handler('./ProductionNativeBillList.vue', 'selectBatchAction', ctx)
  await select('approve')
  assert.match(errors[0], /NO-2/)
  assert.equal(ctx.batchTargets.value.length, 0)
  ctx.selectedRows.value = Array.from({ length: 101 }, (_, i) => bill(String(i)))
  await select('unaudit')
  assert.match(errors[1], /100/)
  ctx.selectedRows.value = [bill('1'), bill('2')]
  await select('unaudit')
  assert.equal(ctx.batchAction.value, 'unaudit')
  assert.equal(ctx.batchTargets.value.length, 2)
})

test('批量审核与反审核分别提交单据版本，失败时不显示成功', async () => {
  for (const action of ['approve', 'unaudit']) {
    const calls = [], events = [], messages = []
    const ctx = {
      props: { action, docKey: 'production-picking', bills: [bill('1'), bill('2')] },
      saving: { value: false }, error: { value: '' },
      request: { id: () => 'request-1', clear: () => {} },
      auditNativeBills: async (...args) => { calls.push(['audit', ...args]); return { data: {}, message: '成功' } },
      unauditNativeBills: async (...args) => { calls.push(['unaudit', ...args]); return { data: {}, message: '成功' } },
      sendNativeBills: async () => assert.fail('审核流程不应发送仓库'),
      isReplayed: () => false, ElMessage: { success: text => messages.push(text) }, emit: name => events.push(name),
      nativeError: () => ({ message: '冲突', code: 'VERSION_CONFLICT' }),
    }
    const submit = handler('./components/BatchBillActionDialog.vue', 'submit', ctx)
    await submit()
    assert.equal(calls[0][0], action === 'approve' ? 'audit' : 'unaudit')
    assert.deepEqual(calls[0][2].items, [{ bill_id: '1', expected_version: 4 }, { bill_id: '2', expected_version: 4 }])
    if (action === 'approve') assert.equal(calls[0][2].action, 'PASS')
    assert.deepEqual(events, ['done'])
    assert.deepEqual(messages, ['成功'])
    events.length = messages.length = 0
    ctx.auditNativeBills = ctx.unauditNativeBills = async () => { throw new Error('冲突') }
    await submit()
    assert.deepEqual(events, ['stale'])
    assert.deepEqual(messages, [])
  }
})
