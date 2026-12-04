import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { effectivePageSize } from '../../api/utils/fetchAllPages.ts'
import { resolveReturnMethod } from '../../utils/returnRefundOnly.ts'
import { getPurchaseReturnDeductionStatus } from '../../utils/purchaseReturnDeduction.ts'

const vue = readFileSync(new URL('./PurchaseGenericList.vue', import.meta.url), 'utf8')
const script = vue.split('<script setup lang="ts">')[1].split('</script>')[0]
const ast = ts.createSourceFile('PurchaseGenericList.ts', script, ts.ScriptTarget.Latest, true)
const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'handleRowCommand')
assert.ok(fn, '未找到 handleRowCommand')
const code = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText

function harness(detail, available = async () => ({ data: { items: [], total: 0, page_size: 100 } })) {
  const values = new Map()
  const routes = []
  const calls = [], errors = [], warnings = []
  const deps = {
    scene: { value: { idField: 'purchase_return_id', addType: 'purchaseReturn' } },
    showErrorDialog: message => errors.push(message),
    resolveReturnMethod, effectivePageSize,
    getAvailableOrderItems: async params => { calls.push(params); return available(params) },
    confirmAction: async () => {},
    getPurchaseReturnDetail: async () => ({ data: detail }),
    sessionStorage: {
      setItem: (key, value) => values.set(key, value),
      getItem: key => values.get(key),
    },
    router: { push: route => routes.push(route) },
    ElMessage: { success() {}, warning: message => warnings.push(message) },
    loadData: () => {},
  }
  const handler = new Function(...Object.keys(deps), `${code}; return handleRowCommand`)(...Object.values(deps))
  return { handler, values, routes, calls, errors, warnings }
}

test('采购退货重置创建将标准退货方式枚举预填为中文', async () => {
  const h = harness({
    return_no: 'RT202612020001',
    supplier_id: 'supplier-1',
    supplier_name: '供应商甲',
    payment_method: 'RETURN_AND_REFUND',
    return_address: '退货地址',
    items: [],
  })
  await h.handler('recreate', {
    purchase_return_id: 'pr-1',
    return_no: 'RT202612020001',
    audit_status: 2,
    is_recreated: 0,
  })
  const preset = JSON.parse(h.values.get('presetData:purchaseReturn'))
  assert.equal(preset.payment_method, '退货退款')
  assert.deepEqual(h.routes, [{ path: '/common/add', query: { type: 'purchaseReturn', recreate: '1' } }])
})

test('采购退货重置创建优先使用后端中文展示值', async () => {
  const h = harness({
    return_no: 'RT202612020002',
    supplier_id: 'supplier-1',
    supplier_name: '供应商甲',
    payment_method: 'RETURN_ONLY',
    payment_method_display: '仅退货',
    return_address: '退货地址',
    items: [],
  })
  await h.handler('recreate', {
    purchase_return_id: 'pr-2',
    return_no: 'RT202612020002',
    audit_status: 3,
    is_recreated: 0,
  })
  const preset = JSON.parse(h.values.get('presetData:purchaseReturn'))
  assert.equal(preset.payment_method, '仅退货')
})

const source = (items, overrides = {}) => ({ supplier_id: 's1', payment_method: 'RETURN_AND_REFUND', return_no: 'old-return', items, ...overrides })
const row = (id, overrides = {}) => ({ purchase_return_item_id: 'old-'+id, purchase_order_item_id: id, product_id: 'same-product', product_name: id, return_qty: '7', return_price: '12.50', remark: '原备注', ...overrides })
const candidate = (id, overrides = {}) => ({ purchase_order_item_id: id, product_id: 'same-product', remaining: '10', received_available: '2', pending_receipt_qty: '6', exception_qty: '0', ...overrides })
const recreate = h => h.handler('recreate', { purchase_return_id: 'pr1', audit_status: 2, is_recreated: 0 })
const preset = h => JSON.parse(h.values.get('presetData:purchaseReturn'))

test('重置创建请求当前可退字段，保持原退价、退量和备注，按新行计算冲减', async () => {
  const h = harness(source([row('a')]), async () => ({ data: { total: 1, page_size: 100, items: [{ order_no: 'PO1', children: [candidate('a', { return_qty: '999', return_price: '999' })] }] } }))
  await recreate(h)
  assert.deepEqual(h.calls, [{ supplier_id: 's1', return_method: 'RETURN_AND_REFUND', page: 1, page_size: 100 }])
  const item = preset(h).items[0]
  assert.equal(item.return_qty, '7'); assert.equal(item.return_price, '12.50'); assert.equal(item.remark, '原备注')
  assert.equal(item.purchase_return_item_id, undefined)
  assert.equal(item.receipt_item_deductions, undefined)
  assert.equal(item.exception_qty, '0')
  assert.equal(getPurchaseReturnDeductionStatus(item), '待补冲减')
})

test('按后端实际页大小继续翻页，精确匹配采购明细ID，匹配齐后停止', async () => {
  const h = harness(source([row('target')]), async ({ page }) => ({ data: { total: 3, page_size: 1, items: [{ children: [candidate(page === 1 ? 'same-product-other-order' : 'target', { received_available: '5' })] }] } }))
  await recreate(h)
  assert.deepEqual(h.calls.map(c => [c.page, c.page_size]), [[1, 100], [2, 1]])
  assert.equal(preset(h).items[0].received_available, '5')
})

test('仅退款传标准方式并保留数量0，补齐父级退款额度和明细额度', async () => {
  const h = harness(source([row('a', { return_qty: 0 })], { payment_method: '仅退款' }), async () => ({ data: { total: 1, page_size: 100, items: [{ remaining_refundable_total: '88', remaining_refundable_balance: '0', remaining_refundable_prepayment: '88', remaining_refundable_gift: '0', use_prepayment_amount: '100', use_gift_amount: '0', children: [candidate('a', { remaining_refund_only_amount: '50', received_available: '0', pending_receipt_qty: '0' })] }] } }))
  await recreate(h)
  assert.equal(h.calls[0].return_method, 'REFUND_ONLY')
  assert.equal(preset(h).items[0].return_qty, 0)
  assert.equal(preset(h).items[0].remaining_refundable_total, '88')
  assert.equal(preset(h).items[0].remaining_refund_only_amount, '50')
  assert.equal(preset(h).items[0].remaining_refundable_balance, '0')
  assert.equal(getPurchaseReturnDeductionStatus(preset(h).items[0]), '无需冲减')
})

test('未匹配的原明细保留并提示，不伪造额度或沿用旧冲减量', async () => {
  const h = harness(source([row('missing', { remaining: '999', deducted_receipt_qty: '7' })]))
  await recreate(h)
  assert.equal(preset(h).items.length, 1)
  assert.equal(preset(h).items[0].remaining, undefined)
  assert.equal(getPurchaseReturnDeductionStatus(preset(h).items[0]), '状态待确认')
  assert.equal(h.warnings.length, 1)
})

test('可退查询失败时不写预填、不跳转，明确提示失败', async () => {
  const h = harness(source([row('a')]), async () => { throw new Error('断网') })
  await recreate(h)
  assert.equal(h.routes.length, 0); assert.equal(h.values.size, 0); assert.equal(h.errors.length, 1)
})

test('无采购记录重置创建不请求可退采购明细', async () => {
  const h = harness(source([row(undefined)], { has_purchase_record: 0 }))
  await recreate(h)
  assert.equal(h.calls.length, 0)
  assert.equal(preset(h).items.length, 1)
})

test('当前额度减少时保持原退货数量，并按最新额度提示超退', async () => {
  const h = harness(source([row('a')]), async () => ({ data: { total: 1, page_size: 100, items: [{ children: [candidate('a', { remaining: '3', received_available: '0', pending_receipt_qty: '0', exception_qty: '0' })] }] } }))
  await recreate(h)
  assert.equal(preset(h).items[0].return_qty, '7')
  assert.equal(getPurchaseReturnDeductionStatus(preset(h).items[0]), '超过可退数量')
})
