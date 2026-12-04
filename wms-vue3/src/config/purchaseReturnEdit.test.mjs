import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { getPurchaseReturnDeductionStatus, hasSufficientPurchaseReturnDeduction } from '../utils/purchaseReturnDeduction.ts'
import { normalizeReturnMethod, validateRefundOnlyReturnItems } from '../utils/returnRefundOnly.ts'

const source = readFileSync(new URL('./formConfigs.ts', import.meta.url), 'utf8')
const ast = ts.createSourceFile('formConfigs.ts', source, ts.ScriptTarget.Latest, true)
let scene
function visit(node) {
  if (ts.isPropertyAssignment(node) && node.name.getText(ast) === 'purchaseReturn') scene = node.initializer
  ts.forEachChild(node, visit)
}
visit(ast)
function evaluate(name, dependencies) {
  const node = scene.properties.find(p => p.name?.getText(ast) === name)
  const js = ts.transpileModule(`return (${node.initializer.getText(ast)})`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  return new Function(...Object.keys(dependencies), js)(...Object.values(dependencies))
}
function harness(error) {
  const calls = []
  const submit = evaluate('submitUpdate', {
    getPurchaseReturnDeductionStatus, hasSufficientPurchaseReturnDeduction,
    normalizeReturnMethod, validateRefundOnlyReturnItems,
    updatePurchaseReturn: async (...args) => calls.push(['main', ...args]),
    addPurchaseReturnItems: async (...args) => calls.push(['add', ...args]),
    updatePurchaseReturnItems: async (...args) => { calls.push(['items', ...args]); if (error) throw error },
  })
  const create = evaluate('submitCreate', {
    getPurchaseReturnDeductionStatus, hasSufficientPurchaseReturnDeduction,
    normalizeReturnMethod, validateRefundOnlyReturnItems,
    createPurchaseReturn: async (...args) => calls.push(['create', ...args]),
  })
  return { submit, create, calls }
}
const saved = { purchase_return_item_id: 'rti', purchase_order_item_id: 'poi', return_qty: '10', return_price: '2', deducted_receipt_qty: '4' }

for (const remaining of [undefined, '', '0', '2']) {
  test(`已有明细保存不以余量${JSON.stringify(remaining)}阻断更新`, async () => {
    const { submit, calls } = harness()
    await submit('ret', { items: [{ ...saved, remaining }], remark: '修改备注' })
    assert.deepEqual(calls.map(c => c[0]), ['main', 'items'])
    assert.equal(calls[1][2][0].return_qty, '10')
    assert.equal(calls[1][2][0].purchase_return_item_id, 'rti')
  })
}
test('详情回填计划总量，仓库已操作后原样保存不会缩减计划', async () => {
  const load = evaluate('loadDetail', { getPurchaseReturnDetail: async () => ({ data: { items: [{ ...saved, return_qty: '6', planned_return_qty: '10', actual_return_qty: '4' }] } }) })
  const data = await load('ret')
  assert.equal(data.items[0].return_qty, '10')
  const { submit, calls } = harness()
  await submit('ret', data)
  assert.equal(calls[1][2][0].return_qty, '10')
})
test('旧详情未提供计划量时保留原数量，零计划量也不回退', async () => {
  const load = evaluate('loadDetail', { getPurchaseReturnDetail: async () => ({ data: { items: [saved, { ...saved, planned_return_qty: '0' }] } }) })
  const data = await load('ret')
  assert.deepEqual(data.items.map(it => it.return_qty), ['10', '0'])
})
test('数量修改交由后台校验，接口拒绝仍向上抛出', async () => {
  const error = new Error('需补充待入库冲减')
  const { submit, calls } = harness(error)
  await assert.rejects(submit('ret', { items: [{ ...saved, remaining: '', return_qty: '11' }] }), e => e === error)
  assert.equal(calls[1][2][0].return_qty, '11')
})
test('新增行仍须补足冲减，失败前不发任何写请求', async () => {
  const { submit, calls } = harness()
  const row = { purchase_order_item_id: 'poi', product_name: '测试产品', remaining: '100', received_available: '20', pending_receipt_qty: '80', exception_qty: '0', return_qty: '30' }
  await assert.rejects(submit('ret', { items: [row] }), /冲减数量尚未补足/)
  assert.deepEqual(calls, [])
})
test('新增行超过可退余量时直接拦截，不能用冲减补足，失败前不发任何写请求', async () => {
  const { submit, create, calls } = harness()
  const data = {
    supplier_id: 'supplier',
    payment_method: '仅退货',
    return_address: '测试地址',
    items: [{ purchase_order_item_id: 'poi', product_name: '测试产品', remaining: '100', return_qty: '110', receipt_item_deductions: [{ purchase_receipt_item_id: 'ri', deduction_qty: 10 }] }],
  }
  await assert.rejects(submit('ret', data), /超过可退余量/)
  await assert.rejects(create(data), /超过可退余量/)
  assert.deepEqual(calls, [])
})
