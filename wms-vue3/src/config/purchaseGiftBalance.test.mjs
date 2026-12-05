import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { validateSupplierGiftBalance } from '../utils/purchaseOrderAmounts.ts'

const source = readFileSync(new URL('./formConfigs.ts', import.meta.url), 'utf8')
const ast = ts.createSourceFile('formConfigs.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
const funcs = ['validatePurchaseOrderItems', 'validatePurchaseSupplierGift'].map(name => {
  const node = ast.statements.find(x => ts.isFunctionDeclaration(x) && x.name?.text === name)
  assert.ok(node, name)
  return node.getText(ast)
})
let config
function visit(node) {
  if (ts.isPropertyAssignment(node) && node.name.getText(ast) === 'purchaseOrder' && ts.isObjectLiteralExpression(node.initializer)) config = node.initializer
  ts.forEachChild(node, visit)
}
visit(ast)
assert.ok(config)
const actions = ['submitCreate', 'submitUpdate'].map(name => {
  const prop = config.properties.find(x => ts.isPropertyAssignment(x) && x.name.getText(ast) === name)
  assert.ok(prop, name)
  return `const ${name} = ${prop.initializer.getText(ast)};`
})
const js = ts.transpileModule([...funcs, ...actions].join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText

function harness(balance, { reject = false } = {}) {
  const writes = []
  const ctx = {
    validateSupplierGiftBalance,
    getSupplierDetail: async () => { if (reject) throw new Error('offline'); return { data: { supplier: { gift_amount: balance } } } },
    createPurchaseOrder: async () => writes.push('create'),
    updatePurchaseOrder: async () => writes.push('header'),
    addPurchaseOrderItems: async () => writes.push('add'),
    updatePurchaseOrderItems: async () => writes.push('items'),
    formatDate: x => x,
    isPurchasePrepayment: () => false,
  }
  return { writes, ...new Function('ctx', `with (ctx) { ${js}\nreturn { submitCreate, submitUpdate } }`)(ctx) }
}

const data = gifts => ({ supplier_id: 's', order_date: '2026-11-30', items: gifts.map((gift, i) => ({
  product_id: `p${i}`, qty: 1, purchase_price: 100, line_use_gift_amount: gift,
})) })

test('新建和编辑都在任何写入前按明细合计拦截超过余额', async () => {
  for (const method of ['submitCreate', 'submitUpdate']) {
    const h = harness('98.00')
    const args = method === 'submitCreate' ? [data(['49.00', '50.00'])] : ['po', data(['49.00', '50.00'])]
    await assert.rejects(h[method](...args), /99\.00.*98\.00/)
    assert.deepEqual(h.writes, [])
  }
})

test('合计等于余额允许保存，逐行按分舍入', async () => {
  const h = harness('98.00')
  await h.submitCreate(data(['49.00', '49.00']))
  assert.deepEqual(h.writes, ['create'])
  assert.throws(() => validateSupplierGiftBalance([{ line_use_gift_amount: '0.005' }, { line_use_gift_amount: '0.005' }], '0.01'), /超过/)
})

test('余额缺失或读取失败时阻止使用赠送金额；零赠送允许保存', async () => {
  for (const h of [harness(undefined), harness(null), harness(0, { reject: true })]) {
    await assert.rejects(h.submitCreate(data(['1'])), /无法获取供应商赠送余额/)
    assert.deepEqual(h.writes, [])
  }
  const h = harness(undefined, { reject: true })
  await h.submitCreate(data(['0']))
  assert.deepEqual(h.writes, ['create'])
})
