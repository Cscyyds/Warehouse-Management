import { test } from 'node:test'
import assert from 'node:assert/strict'
import { refundCents, refundMoney, splitRefund, otherPaymentRefundPreview, selectOtherPaymentRefund, otherPaymentEditData, otherReceiptEditData, otherReceiptRefundPreview } from './otherPaymentRefund.ts'
const base = () => ({ payment_type: 'SALES_REFUND', sales_return_id: 'sr', _refund_source_id: 'sr',
  remaining_refundable_balance: '698.00', remaining_refundable_prepayment: '0.00', remaining_refundable_gift: '102.00', remaining_refundable_total: '800.00', actual_payment_amount: '100.00' })
test('按后端最大余数法预览，保持分项和总额及上限', () => {
  assert.deepEqual(splitRefund(10000n, [69800n, 0n, 10200n]), [8725n, 0n, 1275n])
  assert.deepEqual(splitRefund(2n, [1n, 1n, 1n]), [1n, 1n, 0n])
  for (let i = 1n; i <= 300n; i++) {
    const caps = [101n, 99n, 100n], parts = splitRefund(i, caps)
    assert.equal(parts.reduce((a, b) => a + b, 0n), i)
    parts.forEach((v, j) => assert.ok(v >= 0n && v <= caps[j]))
  }
  const result = otherPaymentRefundPreview(base())
  assert.equal(result.total, '800.00')
  assert.equal(result.prepayment, '0.00')
  assert.equal(result.gift, '12.75')
})
test('输入变化重算；空值、超额、超过两位小数不展示旧分项', () => {
  for (const value of ['', '801', '0', '-1', '1.001', 'NaN']) {
    const result = otherPaymentRefundPreview({ ...base(), actual_payment_amount: value })
    assert.equal(result.prepayment, '')
    assert.equal(result.gift, '')
    assert.equal(result.total, '800.00')
    if (value) assert.ok(result.error)
  }
  assert.equal(otherPaymentRefundPreview({ ...base(), actual_payment_amount: '800' }).gift, '102.00')
  assert.equal(otherPaymentRefundPreview({ ...base(), sales_return_id: '' }).total, '')
  assert.equal(otherPaymentRefundPreview({ ...base(), sales_return_id: 'other' }).total, '')
  assert.equal(otherPaymentRefundPreview({ ...base(), remaining_refundable_gift: undefined }).total, '')
})
test('金额大于 JS 安全整数时仍按分精确分摊', () => {
  const value = refundCents('9999999999999999.99')
  assert.equal(refundMoney(value), '9999999999999999.99')
  assert.deepEqual(splitRefund(value, [value, 0n, 0n]), [value, 0n, 0n])
})
test('编辑还原总额并保留原分项，重选同单恢复本单额度，更换单据不恢复', () => {
  const edit = otherPaymentEditData({ ...base(), actual_payment_amount: '87.25', actual_refund_prepayment: '0.00', actual_refund_gift_amount: '12.75' })
  assert.equal(edit.actual_payment_amount, '100.00')
  assert.equal(otherPaymentRefundPreview(edit).gift, '12.75')
  selectOtherPaymentRefund(edit, { sales_return_id: 'sr', remaining_refundable_balance: '610.75', remaining_refundable_prepayment: '0.00', remaining_refundable_gift: '89.25', remaining_refundable_total: '700.00' })
  assert.equal(otherPaymentRefundPreview(edit).total, '800.00')
  selectOtherPaymentRefund(edit, { sales_return_id: 'sr2', remaining_refundable_balance: '0.00', remaining_refundable_prepayment: '100.00', remaining_refundable_gift: '0.00', remaining_refundable_total: '100.00' })
  edit.sales_return_id = 'sr2'
  assert.equal(otherPaymentRefundPreview(edit).prepayment, '100.00')
  assert.equal(otherPaymentRefundPreview(edit).gift, '0.00')
})

import { readFileSync } from 'node:fs'
import ts from 'typescript'
const source = readFileSync(new URL('../config/formConfigs.ts', import.meta.url), 'utf8')
const ast = ts.createSourceFile('formConfigs.ts', source, ts.ScriptTarget.Latest, true)
let scene, receiptScene
function visit(node) {
  if (ts.isPropertyAssignment(node) && node.name.getText(ast) === 'otherPayment') scene = node.initializer
  if (ts.isPropertyAssignment(node) && node.name.getText(ast) === 'otherReceipt') receiptScene = node.initializer
  ts.forEachChild(node, visit)
}
visit(ast)
function evaluate(name, dependencies, selectedScene = scene) {
  const node = selectedScene.properties.find(p => p.name?.getText(ast) === name)
  const js = ts.transpileModule(`return (${node.initializer.getText(ast)})`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  return new Function(...Object.keys(dependencies), js)(...Object.values(dependencies))
}
test('实际表单新增和编辑只发送总额，新增预览拒绝超退，编辑由既有后端校验', async () => {
  let payload
  const deps = { otherPaymentRefundPreview, formatDate: v => v,
    createOtherPayment: async p => { payload = p }, updateOtherPayment: async p => { payload = p } }
  for (const name of ['submitCreate', 'submitUpdate']) {
    const submit = evaluate(name, deps)
    const data = { ...base(), actual_refund_prepayment: '999', actual_refund_gift_amount: '999' }
    if (name === 'submitCreate') await submit(data)
    else await submit('op1', data)
    assert.equal(payload.actual_payment_amount, '100.00')
    assert.equal(Object.hasOwn(payload, 'actual_refund_prepayment'), false)
    assert.equal(Object.hasOwn(payload, 'actual_refund_gift_amount'), false)
    const over = { ...data, actual_payment_amount: '801' }
    if (name === 'submitCreate') await assert.rejects(() => submit(over), /总待退金额/)
  }
})
test('实际详情回填把已存三个分项还原成总额，保留媒体和单号', async () => {
  const load = evaluate('loadDetail', { otherPaymentEditData, normalizeUploadDetailFiles: () => ({ images: ['image'] }),
    getOtherPaymentDetail: async () => ({ data: { ...base(), actual_payment_amount: '87.25', actual_refund_prepayment: '0.00', actual_refund_gift_amount: '12.75', sales_return_no: 'SR-1' } }) })
  const data = await load('op1')
  assert.equal(data.actual_payment_amount, '100.00')
  assert.equal(data.sales_return_id_label, 'SR-1')
  assert.deepEqual(data.images, ['image'])
  assert.equal(otherPaymentRefundPreview(data).gift, '12.75')
})

const receipt = () => ({ receipt_type: 'PURCHASE_REFUND', purchase_return_id: 'pr', actual_receipt_amount: '400',
  _receipt_refund_selection: { id: 'pr', remaining_refundable_balance: '698.00', remaining_refundable_prepayment: '0.00', remaining_refundable_gift: '102.00', remaining_refundable_total: '800.00' } })
test('采购与销售新增预览共用相同算法，覆盖文档比例示例和尾差同余顺序', () => {
  for (const [b, p, g, total, expected] of [
    ['698.00','0.00','102.00','400',['349.00','0.00','51.00']],
    ['1.00','1.00','1.00','1',['0.34','0.33','0.33']],
    ['0.00','1.00','1.00','0.01',['0.00','0.01','0.00']],
  ]) {
    const sum = refundMoney(refundCents(b) + refundCents(p) + refundCents(g))
    const caps = { remaining_refundable_balance: b, remaining_refundable_prepayment: p, remaining_refundable_gift: g, remaining_refundable_total: sum }
    const purchase = { ...receipt(), actual_receipt_amount: total, _receipt_refund_selection: { id: 'pr', ...caps } }
    const sales = { ...base(), ...caps, _refund_snapshot_total: sum, actual_payment_amount: total }
    const result = otherReceiptRefundPreview(purchase)
    assert.deepEqual([result.balance, result.prepayment, result.gift], expected)
    assert.deepEqual(result, otherPaymentRefundPreview(sales))
  }
})
test('采购新增在改总额、清空、更换和缺失额度时重算或清空，不使用旧分项', () => {
  const data = receipt()
  assert.equal(otherReceiptRefundPreview(data).gift, '51.00')
  data.actual_receipt_amount = '800'
  assert.equal(otherReceiptRefundPreview(data).gift, '102.00')
  for (const amount of ['0','-1','800.01','1.001','NaN']) {
    const result = otherReceiptRefundPreview({ ...data, actual_receipt_amount: amount })
    assert.ok(result.error)
    assert.equal(result.gift, '')
    assert.equal(result.balance, '')
  }
  assert.equal(otherReceiptRefundPreview({ ...data, purchase_return_id: '' }).total, '')
  assert.equal(otherReceiptRefundPreview({ ...data, purchase_return_id: 'new' }).total, '')
  for (const key of ['remaining_refundable_balance','remaining_refundable_prepayment','remaining_refundable_gift','remaining_refundable_total']) {
    const selected = { ...data._receipt_refund_selection }
    delete selected[key]
    assert.ok(otherReceiptRefundPreview({ ...data, _receipt_refund_selection: selected }).error)
  }
  assert.ok(otherReceiptRefundPreview({ ...data, _receipt_refund_selection: { ...data._receipt_refund_selection, remaining_refundable_total: '900.00' } }).error)
})
test('采购退款编辑把余额、预存款、赠送还原为总额，非退款类型保持原值', async () => {
  const edit = otherReceiptEditData({ receipt_type: 'PURCHASE_REFUND', actual_receipt_amount: '349.00', actual_refund_prepayment: '0.00', actual_refund_gift_amount: '51.00' })
  assert.equal(edit.actual_receipt_amount, '400.00')
  const normal = { receipt_type: 'SUPPLIER_RECEIPT', actual_receipt_amount: '12.00' }
  assert.equal(otherReceiptEditData(normal), normal)
  const load = evaluate('loadDetail', { otherReceiptEditData, normalizeUploadDetailFiles: () => ({}), paymentMethodLabel: v => v,
    getOtherReceiptDetail: async () => ({ data: { receipt_type: 'PURCHASE_REFUND', actual_receipt_amount: '349.00', actual_refund_prepayment: '0.00', actual_refund_gift_amount: '51.00', purchase_return_no: 'PR-1' } }) }, receiptScene)
  const data = await load('or1')
  assert.equal(data.actual_receipt_amount, '400.00')
  assert.equal(data.purchase_return_id_label, 'PR-1')
})

test('退款银行账户必填仅在未来退余额大于0时显示', () => {
  function requiredMark(selectedScene, fieldKey) {
    const tabs = selectedScene.properties.find(p => p.name?.getText(ast) === 'tabs').initializer
    const fields = tabs.elements[0].properties.find(p => p.name?.getText(ast) === 'fields').initializer
    const field = fields.elements.find(item => ts.isObjectLiteralExpression(item) && item.properties.some(p =>
      p.name?.getText(ast) === 'key' && p.initializer?.getText(ast) === `'${fieldKey}'`))
    const mark = field.properties.find(p => p.name?.getText(ast) === 'requiredMark').initializer
    const js = ts.transpileModule(`return (${mark.getText(ast)})`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
    return new Function(js)()
  }
  const receiptMark = requiredMark(receiptScene, 'bank_account_id')
  assert.equal(receiptMark({ collection_method: '银行转账', _refund_balance_amount: '0.00' }), false)
  assert.equal(receiptMark({ collection_method: '银行转账', _refund_balance_amount: '0' }), false)
  assert.equal(receiptMark({ collection_method: '银行转账', _refund_balance_amount: '0.01' }), true)
  assert.equal(receiptMark({ collection_method: '现金', _refund_balance_amount: '0.01' }), false)
  const paymentMark = requiredMark(scene, 'bank_account_id')
  assert.equal(paymentMark({ payment_method: 'TRANSFER', _refund_balance_amount: '0.00' }), false)
  assert.equal(paymentMark({ payment_method: 'TRANSFER', _refund_balance_amount: '0.01' }), true)
})

test('实际采购退款新增只传总额，预览字段不提交，超额和快照合计异常阻止提交', async () => {
  let payload
  const submit = evaluate('submitCreate', { otherReceiptRefundPreview, formatDate: v => v, createOtherReceipt: async data => { payload = data } }, receiptScene)
  await submit({ ...receipt(), actual_refund_prepayment: '999', actual_refund_gift_amount: '999' })
  assert.equal(payload.actual_receipt_amount, '400')
  for (const key of ['actual_refund_prepayment','actual_refund_gift_amount','_refund_balance_amount','remaining_refundable_total','_receipt_refund_selection']) assert.equal(Object.hasOwn(payload,key),false)
  await assert.rejects(() => submit({ ...receipt(), actual_receipt_amount: '801' }), /总待退金额/)
  const data = receipt()
  data._receipt_refund_selection.remaining_refundable_total = '900.00'
  await assert.rejects(() => submit(data), /合计不一致/)
})

test('真实新增页面选单回填全部四项，改金额重算，清空和切单清除旧结果', () => {
  const vue = readFileSync(new URL('../views/common/AddTemplate.vue', import.meta.url), 'utf8')
  const script = vue.split('<script setup lang="ts">')[1].split('</script>')[0]
  const tree = ts.createSourceFile('AddTemplate.ts', script, ts.ScriptTarget.Latest, true)
  const compile = (code, deps) => new Function(...Object.keys(deps), ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(...Object.values(deps))
  for (const purchase of [true, false]) {
    const formData = purchase ? { receipt_type: 'PURCHASE_REFUND', actual_receipt_amount: '400' } : { payment_type: 'SALES_REFUND', actual_payment_amount: '400' }
    const key = purchase ? 'purchase_return_id' : 'sales_return_id'
    const fn = purchase ? 'onPurchaseReturnConfirm' : 'onSalesReturnConfirm'
    const helper = purchase ? 'otherReceiptRefundPreview' : 'otherPaymentRefundPreview'
    const config = { value: { type: purchase ? 'otherReceipt' : 'otherPayment' } }
    const deps = { config, formData, dialogFieldKey: { value: key }, isEdit: { value: false }, isReadonly: { value: false }, otherReceiptRefundPreview, otherPaymentRefundPreview, selectOtherPaymentRefund }
    const handlerNode = tree.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === fn)
    const select = compile(handlerNode.getText(tree) + '; return ' + fn, deps)
    const watchNode = tree.statements.find(n => ts.isExpressionStatement(n) && n.expression.expression?.getText(tree) === 'watch' && n.expression.arguments[1]?.getText(tree).includes('const preview = ' + helper + '(formData)'))
    const refresh = compile('return (' + watchNode.expression.arguments[1].getText(tree) + ')', deps)
    select({ [key]: 'r1', return_no: 'R1', remaining_refundable_balance: '698.00', remaining_refundable_prepayment: '0.00', remaining_refundable_gift: '102.00', remaining_refundable_total: '800.00' })
    refresh()
    assert.equal(formData._refund_balance_amount, '349.00')
    assert.equal(formData.actual_refund_prepayment, '0.00')
    assert.equal(formData.actual_refund_gift_amount, '51.00')
    assert.equal(formData.remaining_refundable_total, '800.00')
    formData[purchase ? 'actual_receipt_amount' : 'actual_payment_amount'] = '800'
    refresh()
    assert.equal(formData.actual_refund_gift_amount, '102.00')
    formData[key] = ''
    refresh()
    assert.equal(formData._refund_balance_amount, '')
    assert.equal(formData.actual_refund_gift_amount, '')
    assert.equal(formData.remaining_refundable_total, '')
    select({ [key]: 'r2', return_no: 'R2', remaining_refundable_balance: '0.00', remaining_refundable_prepayment: '900.00', remaining_refundable_gift: '0.00', remaining_refundable_total: '900.00' })
    refresh()
    assert.equal(formData._refund_balance_amount, '0.00')
    assert.equal(formData.actual_refund_prepayment, '800.00')
    assert.equal(formData.actual_refund_gift_amount, '0.00')
  }
})
