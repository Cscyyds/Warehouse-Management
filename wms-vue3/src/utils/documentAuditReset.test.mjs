import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const compile = source => ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText
const helperCode = compile(read('./documentAuditReset.ts'))
const documents = [
  ['purchaseOrder', 'tenant-purchase-orders', 'purchase_order_id', 'is_audited'],
  ['salesOrder', 'tenant-sales-orders', 'sales_order_id', 'audit_status'],
  ['customerOrder', 'tenant-customer-orders', 'customer_order_id', 'audit_status'],
  ['purchaseReconciliation', 'tenant-reconciliation', 'reconciliation_id', 'audit_status'],
  ['salesReconciliation', 'tenant-sales-reconciliation', 'reconciliation_id', 'audit_status'],
]

function harness({ status = 2, failSave, failRead = false, failReset = false } = {}) {
  const events = [], warnings = []
  let state = status
  const request = {
    get: async (url, params, config) => {
      events.push({ method: 'GET', url, params, config })
      if (failRead) throw new Error('详情读取失败')
      return { data: { is_audited: state, audit_status: state, reconciliation_id: 'doc-1' } }
    },
    post: async (url, form, config) => {
      events.push({ method: 'POST', url, fields: Object.fromEntries(form.entries()), config })
      if (failReset) throw new Error('没有审核权限')
      state = 0
      return { data: {} }
    },
    toMultipart(data) {
      const form = new FormData()
      for (const [key, value] of Object.entries(data)) form.append(key, String(value))
      return form
    },
  }
  const helper = {}
  new Function('require', 'exports', helperCode)(name => {
    if (name === '@/utils/request') return request
    assert.equal(name, 'element-plus')
    return { ElMessage: { warning: message => warnings.push(message) } }
  }, helper)
  const save = name => async () => {
    events.push({ method: 'SAVE', name })
    if (name === failSave) throw new Error(`${name} failed`)
    return { data: { audit_status: state, reconciliation_id: 'doc-1' } }
  }
  return { helper, request, events, warnings, save }
}

for (const [type, endpoint, idField, statusField] of documents) {
  test(`${type}: 内容保存完成后读取最新状态，反审核才提交正确重置参数`, async () => {
    const h = harness()
    await h.helper.updateDocumentAndResetAudit(type, 'doc-1', h.save('header'))
    assert.deepEqual(h.events.map(event => event.method), ['SAVE', 'GET', 'POST'])
    assert.equal(h.events[1].url, `/api/v1/${endpoint}/detail`)
    assert.deepEqual(h.events[1].params, { [idField]: 'doc-1' })
    assert.deepEqual(h.events[2], { method: 'POST', url: `/api/v1/${endpoint}/audit`,
      fields: { [idField]: '["doc-1"]', [statusField]: '0' }, config: { silent: true } })
    assert.deepEqual(h.warnings, [])
  })

  test(`${type}: 未审核、已审核、审核失败和未知状态不触发重置`, async () => {
    for (const status of [0, 1, 3, null, '', 'unknown']) {
      const h = harness({ status })
      await h.helper.updateDocumentAndResetAudit(type, 'doc-1', h.save('header'))
      assert.deepEqual(h.events.map(event => event.method), ['SAVE', 'GET'])
    }
  })
}

test('字符串反审核状态受支持；状态读取或重置失败保留保存结果并明确提示部分成功', async () => {
  const stringState = harness({ status: '2' })
  assert.equal(await stringState.helper.resetUnauditedDocumentAfterUpdate('salesOrder', 'doc-1'), true)
  for (const options of [{ failRead: true }, { failReset: true }]) {
    const h = harness(options)
    const saved = { saved: true }
    assert.equal(await h.helper.updateDocumentAndResetAudit('salesOrder', 'doc-1', async () => saved), saved)
    assert.equal(h.warnings.length, 1)
    assert.match(h.warnings[0].message, /内容已保存.*自动转为待审核未完成/)
    assert.equal(h.warnings[0].duration, 0)
    assert.equal(h.warnings[0].showClose, true)
  }
})

function expression(source, predicate) {
  const ast = ts.createSourceFile('source.ts', source, ts.ScriptTarget.Latest, true)
  let found
  function visit(node) {
    if (predicate(node)) found = node
    else ts.forEachChild(node, visit)
  }
  visit(ast)
  assert.ok(found)
  return found
}

function formSave(type, context) {
  const object = expression(read('../config/formConfigs.ts'), node => ts.isPropertyAssignment(node) && node.name.getText() === type)
  const submit = object.initializer.properties.find(node => node.name?.getText() === 'submitUpdate')
  return new Function('context', `with (context) { return ${compile(`(${submit.initializer.getText()})`)} }`)(context)
}

for (const type of ['salesOrder', 'purchaseOrder']) {
  function createSave(h) {
    return formSave(type, {
      ...h.helper,
      validateSalesOrderLineGift: () => {}, validatePurchaseOrderItems: () => {}, validatePurchaseSupplierGift: async () => {},
      formatDate: value => value, isPurchasePrepayment: () => false,
      updateSalesOrderV2: h.save('header'), updatePurchaseOrder: h.save('header'),
      updateSalesOrderItems: h.save('items'), updatePurchaseOrderItems: h.save('items'),
      addSalesOrderItems: h.save('add'), addPurchaseOrderItems: h.save('add'),
    })
  }
  const items = [{ sales_order_item_id: 'item-1', purchase_order_item_id: 'item-1', qty: 2 }, { product_id: 'prod-1', qty: 1 }]

  test(`${type}: 实际表单主单及全部明细完成后才重置，主单单独保存也覆盖`, async () => {
    for (const rows of [items, []]) {
      const h = harness()
      await createSave(h)('doc-1', { sales_order_id: 'doc-1', items: rows })
      const steps = h.events.map(event => event.name || event.method)
      assert.deepEqual(steps, rows.length ? (type === 'salesOrder'
        ? ['header', 'items', 'add', 'GET', 'POST'] : ['header', 'add', 'items', 'GET', 'POST']) : ['header', 'GET', 'POST'])
    }
  })

  test(`${type}: 实际表单任一步失败都不检查和重置状态`, async () => {
    for (const failSave of ['header', 'items', 'add']) {
      const h = harness({ failSave })
      await assert.rejects(createSave(h)('doc-1', { sales_order_id: 'doc-1', items }), /failed/)
      assert.ok(h.events.every(event => event.method === 'SAVE'))
    }
  })
}

function pageSource(path) { return parse(read(path)).descriptor.scriptSetup.content }
function pageAction(source, name, context) {
  const node = expression(source, node => (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) && node.name?.getText() === name)
  const code = ts.isFunctionDeclaration(node) ? node.getText() : `const ${node.getText()}`
  return new Function('context', `with (context) { ${compile(code)}\nreturn ${name} }`)(context)
}

test('客户订货单实际保存：主单及新旧明细全部成功才重置，任一步失败不重置', async () => {
  for (const failSave of [undefined, 'header', 'items', 'add']) {
    const h = harness({ failSave })
    const save = pageAction(pageSource('../views/sales/CustomerOrderCreate.vue'), 'save', {
      ...h.helper, isEdit: true, fromSalesOrder: false, saving: { value: false },
      editor: { id: 'doc-1', customerId: 'customer-1', items: [{ customer_order_item_id: 'i-1', qty: 1 }, { qty: 1 }] },
      ElMessage: { success: () => {}, warning: () => {} }, router: { push: () => {} },
      updateCustomerOrder: h.save('header'), updateCustomerOrderItems: h.save('items'), createCustomerOrderItems: h.save('add'),
    })
    await save()
    assert.equal(h.events.some(event => event.method === 'POST'), !failSave)
    if (!failSave) assert.deepEqual(h.events.map(event => event.name || event.method), ['header', 'items', 'add', 'GET', 'POST'])
  }
})

test('销售订单先进先出单独保存成功后重置，失败保留编辑内容', async () => {
  const source = pageSource('../views/common/AddTemplate.vue')
  for (const failSave of [undefined, 'items']) {
    const h = harness({ failSave })
    const dialog = { value: true }
    const context = {
      ...h.helper, fifoBusy: { value: false }, canOpenFifo: { value: true },
      fifoChanges: { value: [{ row: { sales_order_item_id: 'item-1' }, xjxc: 1 }] },
      fifoOrderId: { value: 'doc-1' }, editId: { value: 'doc-1' }, fifoDialogVisible: dialog,
      localStorage: { getItem: () => 'session' }, formSession: 'session',
      dynamicTableData: { items: [{ sales_order_item_id: 'item-1', xjxc: 0 }] },
      updateSalesOrderItems: h.save('items'), ElMessage: { success: () => {} },
    }
    await pageAction(source, 'saveFifo', context)()
    assert.deepEqual(h.events.map(event => event.name || event.method), failSave ? ['items'] : ['items', 'GET', 'POST'])
    assert.equal(dialog.value, !!failSave)
    assert.equal(context.dynamicTableData.items[0].xjxc, failSave ? 0 : 1)
  }
})

for (const [type, idField] of [['salesOrder', 'sales_order_item_id'], ['purchaseOrder', 'purchase_order_item_id']]) {
  test(`${type}: 独立删除明细成功后重置，删除失败保留原行且不重置`, async () => {
    const source = pageSource('../views/common/AddTemplate.vue')
    for (const failSave of [undefined, 'items']) {
      const h = harness({ failSave })
      const context = {
        ...h.helper, config: { value: { type } }, isEdit: { value: true }, editId: { value: 'doc-1' },
        canMutateTable: () => true, confirmAction: async () => {},
        dynamicTableData: { items: [{ [idField]: 'item-1' }] },
        deleteSalesOrderItem: h.save('items'), deletePurchaseOrderItem: h.save('items'), ElMessage: { success: () => {} },
      }
      await pageAction(source, 'removeDynamicRow', context)('items', 0)
      assert.deepEqual(h.events.map(event => event.name || event.method), failSave ? ['items'] : ['items', 'GET', 'POST'])
      assert.equal(context.dynamicTableData.items.length, failSave ? 1 : 0)
    }
  })
}

for (const [type, path, apiNames] of [
  ['salesReconciliation', '../views/sales/SalesReconciliationDetailDialog.vue', ['addSalesReconciliationOrders', 'addSalesReconciliationReturns', 'removeSalesReconciliationOrders', 'removeSalesReconciliationReturns']],
  ['purchaseReconciliation', '../views/purchase/ReconciliationDetailDialog.vue', ['addReconciliationPurchaseOrders', 'addReconciliationPurchaseReturns', 'removeReconciliationPurchaseOrders', 'removeReconciliationPurchaseReturns']],
]) {
  test(`${type}: 实际增删明细成功后重置并刷新；失败不改变状态；已反审核允许编辑`, async () => {
    const source = pageSource(path)
    const editable = expression(source, node => ts.isVariableDeclaration(node) && node.name?.getText() === 'isEditable').initializer.getText()
    for (const status of [0, 1, 2, 3]) {
      assert.equal(new Function('detail', 'computed', `return ${compile(editable)}`)({ value: { audit_status: status } }, fn => fn()), [0, 2].includes(status))
    }
    for (const action of ['handleAddOrders', 'handleAddReturns', 'handleRemoveOrder', 'handleRemoveReturn']) {
      for (const failSave of [undefined, 'items']) {
        const h = harness({ failSave })
        let refreshes = 0
        const context = { ...h.helper, detail: { value: { reconciliation_id: 'doc-1', audit_status: 2 } }, removing: { value: false },
          loadDetail: async () => { refreshes++; context.detail.value = { reconciliation_id: 'doc-1', audit_status: 0 } },
          ElMessage: { success: () => {} }, emit: () => {}, showErrorDialog: () => {},
          ...Object.fromEntries(apiNames.map(name => [name, h.save('items')])),
        }
        context.acceptDetailUpdate = pageAction(source, 'acceptDetailUpdate', context)
        await pageAction(source, action, context)(action.startsWith('handleAdd') ? [] : 'item-1')
        assert.equal(h.events.some(event => event.method === 'POST'), !failSave)
        assert.equal(refreshes, failSave ? 0 : 1)
      }
    }
  })
}
