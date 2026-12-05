import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { isRefundOnlyReturn } from '../utils/returnRefundOnly.ts'

function scriptSource(path) {
  const vue = readFileSync(new URL(path, import.meta.url), 'utf8')
  return vue.split('<script setup lang="ts">')[1].split('</script>')[0]
}

function compileFunction(source, name, dependencies) {
  const ast = ts.createSourceFile(`${name}.ts`, source, ts.ScriptTarget.Latest, true)
  let fn
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) fn = node
    ts.forEachChild(node, visit)
  }
  visit(ast)
  assert.ok(fn, `未找到函数 ${name}`)
  const js = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  return new Function(...Object.keys(dependencies), `${js}; return ${name}`)(...Object.values(dependencies))
}

const purchaseSource = scriptSource('../views/purchase/PurchaseGenericList.vue')

test('采购退货混合选择包含仅退款时整批拒绝，不调用仓库接口', async () => {
  let sent = false
  let message = ''
  const handler = compileFunction(purchaseSource, 'handleBatchSendReturnWarehouse', {
    selectedRows: { value: [{ purchase_return_id: 'normal', payment_method: 'RETURN_ONLY' }, { purchase_return_id: 'refund', payment_method: '仅退款', return_no: 'R1' }] },
    scene: { value: { idField: 'purchase_return_id' } }, isRefundOnlyReturn,
    showErrorDialog: text => { message = text }, confirmAction: async () => {}, updatePurchaseReturnWarehouseStatus: async () => { sent = true }, ElMessage: { success() {} }, loadData: () => {},
  })
  await handler()
  assert.equal(sent, false)
  assert.match(message, /仅退款退货单禁止发送仓库：R1/)
})

test('采购退货全部为普通退货时正常发送', async () => {
  let ids
  const handler = compileFunction(purchaseSource, 'handleBatchSendReturnWarehouse', {
    selectedRows: { value: [{ purchase_return_id: 'normal', payment_method: 'RETURN_ONLY', return_no: 'R2', warehouse_status: 0, audit_status: 1 }] },
    scene: { value: { idField: 'purchase_return_id' } }, isRefundOnlyReturn,
    showErrorDialog: () => assert.fail('不应被拦截'), confirmAction: async () => {}, updatePurchaseReturnWarehouseStatus: async value => { ids = value }, ElMessage: { success() {} }, loadData: () => {},
  })
  await handler()
  assert.deepEqual(ids, ['normal'])
})

const salesSource = scriptSource('../views/sales/SalesReturn.vue')

test('销售退货单条与批量发送均拦截仅退款，且不调用仓库接口', async () => {
  let confirmed = false
  let sent = false
  const messages = []
  const deps = {
    selectedRows: { value: [{ sales_return_id: 'normal', return_no: 'S1', return_method: 'RETURN_ONLY' }, { sales_return_id: 'refund', return_no: 'S2', return_method: 'REFUND_ONLY' }] },
    ElMessage: { warning: text => messages.push(text) },
    confirmAction: async () => { confirmed = true },
    sendSalesReturnToWarehouseV2: async () => { sent = true },
  }
  await compileFunction(salesSource, 'handleSendWarehouse', deps)({ sales_return_id: 'refund', return_no: 'S2', return_method: 'REFUND_ONLY' })
  await compileFunction(salesSource, 'handleBatchSendWarehouse', deps)()
  assert.equal(confirmed, false)
  assert.equal(sent, false)
  assert.match(messages[0], /仅退款退货单禁止发送仓库/)
  assert.match(messages[1], /仅退款退货单禁止发送仓库：S2/)
})

test('销售普通退货仍正常发送仓库', async () => {
  let ids = []
  const deps = {
    selectedRows: { value: [{ sales_return_id: 'normal', return_no: 'S1', return_method: 'RETURN_ONLY' }] },
    ElMessage: { warning: () => assert.fail('不应被拦截') },
    confirmAction: async () => {},
    sendSalesReturnToWarehouseV2: async value => { ids = value },
  }
  await compileFunction(salesSource, 'handleBatchSendWarehouse', deps)()
  assert.deepEqual(ids, ['normal'])
})
