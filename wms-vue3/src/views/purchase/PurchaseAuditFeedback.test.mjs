import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'

test('采购订单审核失败只显示请求层的详细错误，并恢复提交状态', async () => {
  const source = readFileSync(new URL('./PurchaseGenericList.vue', import.meta.url), 'utf8')
  const script = parse(source).descriptor.scriptSetup.content
  const ast = ts.createSourceFile('purchase.ts', script, ts.ScriptTarget.Latest, true)
  const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'handleAuditPreviewConfirm')
  assert.ok(fn)
  const code = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const dialogs = []
  const state = { ids: ['order-1'], submitting: false, visible: true }
  const context = {
    auditPreviewDialog: state,
    auditPurchaseOrder: async () => {
      dialogs.push('供应商授信额度不足') // 请求层展示后端错误详情
      throw new Error('供应商授信额度不足')
    },
    showErrorDialog: message => dialogs.push(message),
    ElMessage: { success: () => assert.fail('失败时不应提示成功') },
    loadData: () => assert.fail('失败时不应刷新列表'),
  }
  const confirm = new Function('context', `with (context) { ${code}; return handleAuditPreviewConfirm }`)(context)
  await confirm()
  assert.deepEqual(dialogs, ['供应商授信额度不足'])
  assert.equal(state.submitting, false)
  assert.equal(state.visible, true)
})
