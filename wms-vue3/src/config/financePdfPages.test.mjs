import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc'
import { baseParse } from '@vue/compiler-dom'
import ts from 'typescript'

const cases = [
  ['CollectionReceipt', 'collectionReceipt', 'receipt_id', 'receipt_no', 'collection-receipts'],
  ['MonthlyReceiptOrder', 'monthlyReceipt', 'monthly_receipt_id', 'receipt_no', 'monthly-receipt-orders'],
  ['PrecollectionOrder', 'precollection', 'precollection_order_id', 'precollection_no', 'precollection-orders'],
  ['OtherReceipt', 'otherReceipt', 'other_receipt_id', 'receipt_no', 'other-receipts'],
  ['PaymentOrder', 'paymentOrder', 'payment_order_id', 'payment_no', 'payment-orders'],
  ['MonthlyPaymentOrder', 'monthlyPayment', 'monthly_payment_id', 'payment_no', 'monthly-payment-orders'],
  ['PrepaymentOrder', 'prepayment', 'prepayment_order_id', 'prepayment_no', 'prepayment-orders'],
  ['OtherPayment', 'otherPayment', 'other_payment_id', 'payment_no', 'other-payments'],
]
function descendants(node, predicate, output = []) {
  if (predicate(node)) output.push(node)
  for (const child of node.children ?? []) descendants(child, predicate, output)
  return output
}
for (const [file, kind, id, number, path] of cases) {
  test(file + ' compiles and binds the correct row, permission and shared dialog', () => {
    const source = readFileSync(new URL(`../views/finance/${file}.vue`, import.meta.url), 'utf8')
    const { descriptor, errors } = parse(source)
    assert.deepEqual(errors, [])
    const script = compileScript(descriptor, { id: file })
    const template = compileTemplate({ source: descriptor.template.content, filename: file + '.vue', id: file,
      compilerOptions: { bindingMetadata: script.bindings } })
    assert.deepEqual(template.errors, [])
    const ast = baseParse(descriptor.template.content)
    const buttons = descendants(ast, node => node.type === 1 && node.tag === 'el-button')
    const button = buttons.find(node => node.children.some(child => child.type === 2 && child.content.trim() === '打印'))
    assert.ok(button)
    const permission = button.props.find(prop => prop.type === 7 && prop.name === 'perm')
    assert.equal(permission.exp.content, `'GET /api/v1/tenant-finance/${path}/print/pdf'`)
    const click = button.props.find(prop => prop.type === 7 && prop.name === 'on' && prop.arg?.content === 'click').exp.content
    const calls = []
    const callback = ts.transpileModule(click, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
    new Function('openPdf', 'row', callback)((...args) => calls.push(args), { [id]: 'ROW-ID', [number]: 'ROW-NUMBER' })
    assert.deepEqual(calls, [['ROW-ID', 'ROW-NUMBER']])
    const dialogs = descendants(ast, node => node.type === 1 && node.tag === 'PdfExportDialog')
    assert.equal(dialogs.length, 1)
    assert.equal(dialogs[0].props.find(prop => prop.type === 6 && prop.name === 'kind').value.content, kind)
    assert.match(descriptor.scriptSetup.content, new RegExp(`useFinancePdfExport\\('${kind}'\\)`))
  })
}
