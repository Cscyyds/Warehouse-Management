import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const vue = readFileSync(new URL('./PurchaseGenericList.vue', import.meta.url), 'utf8')
const script = vue.split('<script setup lang="ts">')[1].split('</script>')[0]
const ast = ts.createSourceFile('PurchaseGenericList.ts', script, ts.ScriptTarget.Latest, true)
const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'handleRowCommand')
assert.ok(fn, '未找到 handleRowCommand')
const code = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText

function harness(detail) {
  const values = new Map()
  const routes = []
  const deps = {
    scene: { value: { idField: 'purchase_return_id', addType: 'purchaseReturn' } },
    showErrorDialog: message => assert.fail(message),
    confirmAction: async () => {},
    getPurchaseReturnDetail: async () => ({ data: detail }),
    sessionStorage: {
      setItem: (key, value) => values.set(key, value),
      getItem: key => values.get(key),
    },
    router: { push: route => routes.push(route) },
    ElMessage: { success() {} },
    loadData: () => {},
  }
  const handler = new Function(...Object.keys(deps), `${code}; return handleRowCommand`)(...Object.values(deps))
  return { handler, values, routes }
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
