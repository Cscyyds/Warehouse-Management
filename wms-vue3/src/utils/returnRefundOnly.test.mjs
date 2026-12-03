import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { isRefundOnlyReturn, normalizeReturnMethod, validateRefundOnlyReturnItems } from './returnRefundOnly.ts'

test('退货方式支持中文与标准枚举', () => {
  assert.equal(normalizeReturnMethod('仅退款'), 'REFUND_ONLY')
  assert.equal(normalizeReturnMethod('REFUND_ONLY'), 'REFUND_ONLY')
  assert.equal(isRefundOnlyReturn('仅退款'), true)
  assert.equal(isRefundOnlyReturn('仅退货'), false)
})

const row = {
  product_name: '测试产品',
  return_qty: 0,
  return_price: '25.00',
  remaining_refund_only_amount: '25.00',
  remaining_refundable_total: '30.00',
  purchase_order_id: 'po1',
  sales_order_id: 'so1',
}

test('仅退款明细数量0、行额度与订单额度校验通过', () => {
  assert.doesNotThrow(() => validateRefundOnlyReturnItems([row], { orderIdKey: 'purchase_order_id' }))
  assert.doesNotThrow(() => validateRefundOnlyReturnItems([row], { orderIdKey: 'sales_order_id' }))
})

test('非0数量、空金额、超行额度、超订单额度均拦截', () => {
  assert.throws(() => validateRefundOnlyReturnItems([{ ...row, return_qty: 1 }], { orderIdKey: 'purchase_order_id' }), /数量必须为 0/)
  assert.throws(() => validateRefundOnlyReturnItems([{ ...row, return_price: '0' }], { orderIdKey: 'purchase_order_id' }), /有效的退款金额/)
  assert.throws(() => validateRefundOnlyReturnItems([{ ...row, return_price: '25.01' }], { orderIdKey: 'purchase_order_id' }), /本行可退款金额/)
  assert.throws(() => validateRefundOnlyReturnItems([{ ...row, return_price: '20' }, { ...row, return_price: '11' }], { orderIdKey: 'purchase_order_id' }), /超过可退总额/)
})

test('编辑已有明细只校验数量0与金额正数，不依赖详情未返回的额度', () => {
  const edit = { product_name: '测试产品', return_qty: 0, return_price: '25.00' }
  assert.doesNotThrow(() => validateRefundOnlyReturnItems([edit], { orderIdKey: 'purchase_order_id', checkCaps: false }))
})

test('新增退款字段使用中文展示名，仅退款模式显示退款金额', () => {
  const purchase = readFileSync(new URL('../views/purchase/PendingReturnSelectDialog.vue', import.meta.url), 'utf8')
  const sales = readFileSync(new URL('../views/sales/SalesReturnItemSelectDialog.vue', import.meta.url), 'utf8')
  const purchaseFinance = readFileSync(new URL('../views/finance/PurchaseReturnSelectDialog.vue', import.meta.url), 'utf8')
  const salesFinance = readFileSync(new URL('../views/sales/SalesReturnSelectDialog.vue', import.meta.url), 'utf8')
  assert.ok(purchase.includes('prop="remaining_refund_only_amount" label="可退款金额"'))
  assert.ok(sales.includes('prop="remaining_refund_only_amount" label="可退款金额"'))
  assert.ok(purchase.includes(":label=\"isRefundOnly ? '退款金额' : '退货单价'\""))
  assert.ok(sales.includes(":label=\"isRefundOnly ? '退款金额' : '退货单价'\""))
  assert.ok(purchaseFinance.includes('prop="return_method_display" label="退货方式"'))
  assert.ok(salesFinance.includes('prop="return_method_display" label="退货方式"'))
})

const source = readFileSync(new URL('../config/formConfigs.ts', import.meta.url), 'utf8')
const ast = ts.createSourceFile('formConfigs.ts', source, ts.ScriptTarget.Latest, true)
const scenes = {}
function visit(node) {
  if (ts.isPropertyAssignment(node) && ['purchaseReturn', 'salesReturn'].includes(node.name.getText(ast))) scenes[node.name.getText(ast)] = node.initializer
  ts.forEachChild(node, visit)
}
visit(ast)
function evaluate(sceneName, name, dependencies) {
  const scene = scenes[sceneName]
  const node = scene.properties.find(p => p.name?.getText(ast) === name)
  const js = ts.transpileModule(`return (${node.initializer.getText(ast)})`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  return new Function(...Object.keys(dependencies), js)(...Object.values(dependencies))
}

test('采购仅退款创建传标准方式并保留数量0', async () => {
  let payload
  const submit = evaluate('purchaseReturn', 'submitCreate', {
    normalizeReturnMethod, validateRefundOnlyReturnItems,
    getPurchaseReturnDeductionStatus: () => '无需冲减', hasSufficientPurchaseReturnDeduction: () => true,
    createPurchaseReturn: async data => { payload = data },
  })
  await submit({ supplier_id: 'sp', payment_method: '仅退款', return_address: '地址', items: [{ ...row, purchase_order_item_id: 'poi', remaining: '0', received_available: '0', pending_receipt_qty: '0', exception_qty: '0' }] })
  assert.equal(payload.payment_method, 'REFUND_ONLY')
  assert.equal(JSON.parse(payload.items)[0].return_qty, 0)
})

test('销售仅退款创建传标准方式并保留数量0', async () => {
  let payload
  const submit = evaluate('salesReturn', 'submitCreate', {
    normalizeReturnMethod, validateRefundOnlyReturnItems, formatDate: v => v,
    createSalesReturnV2: async data => { payload = data },
  })
  await submit({ customer_id: 'cu', return_method: '仅退款', items: [{ ...row, sales_order_item_id: 'soi' }] })
  assert.equal(payload.return_method, 'REFUND_ONLY')
  assert.equal(JSON.parse(payload.items)[0].return_qty, '0')
})

test('采购与销售仅退款均拒绝无来源明细', async () => {
  const purchase = evaluate('purchaseReturn', 'submitCreate', {
    normalizeReturnMethod, validateRefundOnlyReturnItems,
    getPurchaseReturnDeductionStatus: () => '无需冲减', hasSufficientPurchaseReturnDeduction: () => true,
    createPurchaseReturn: async () => {},
  })
  await assert.rejects(() => purchase({ supplier_id: 'sp', payment_method: '仅退款', return_address: '地址', items: [{ product_id: 'p', return_qty: 0, return_price: 1 }] }), /关联采购明细/)
  const sales = evaluate('salesReturn', 'submitCreate', {
    normalizeReturnMethod, validateRefundOnlyReturnItems, formatDate: v => v,
    createSalesReturnV2: async () => {},
  })
  await assert.rejects(() => sales({ customer_id: 'cu', return_method: '仅退款', items: [{ product_id: 'p', return_qty: 0, return_price: 1 }] }), /关联销售明细/)
})
