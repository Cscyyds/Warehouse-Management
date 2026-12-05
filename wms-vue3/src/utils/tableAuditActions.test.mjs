import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { parse } from '@vue/compiler-sfc'
import { parse as parseTemplate } from '@vue/compiler-dom'
import ts from 'typescript'
import * as vue from 'vue'
import { ElButton, ElDropdown } from 'element-plus'

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
const compile = source => ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText
function functions(file, names) {
  const source = read(file)
  const script = file.endsWith('.vue') ? parse(source).descriptor.scriptSetup.content : source
  const ast = ts.createSourceFile(file, script, ts.ScriptTarget.Latest, true)
  return compile(names.map(name => {
    const fn = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name)
    assert.ok(fn, `missing ${file}:${name}`)
    return fn.getText(ast).replace(/^export /, '')
  }).join('\n'))
}
function bind(code, names, context) {
  return new Function('context', `with (context) { ${code}; return { ${names.join(',')} } }`)(context)
}

const purchaseNames = ['getVisibleRowActions', 'handleRowCommand', 'handleBatchAudit', 'handleAuditPreviewConfirm']
const purchaseCode = functions('views/purchase/PurchaseGenericList.vue', purchaseNames)
function purchaseHarness(type = 'order', { allowed = true, writable = true } = {}) {
  const calls = [], errors = []
  const context = {
    props: { type },
    canWrite: { value: writable },
    scene: { value: {
      idField: type === 'order' ? 'purchase_order_id' : 'purchase_return_id',
      showAudit: type === 'order' || type === 'return',
      permEndpoints: { audit: 'audit-perm', unaudit: 'unaudit-perm' }, rowActions: [],
    } },
    permissionStore: { hasUrlPerm: () => allowed },
    selectedRows: { value: [{ purchase_order_id: 'selected-other', is_audited: 1 }] },
    auditPreviewDialog: { visible: false, loading: false, submitting: false },
    aggregateAuditPreview: () => ({}),
    confirmAction: async () => {},
    showErrorDialog: message => errors.push(message),
    ElMessage: { success: message => calls.push(['success', message]) },
    loadData: () => calls.push(['refresh']),
  }
  for (const name of ['previewPurchaseOrderAudit', 'auditPurchaseOrder', 'unauditPurchaseOrder', 'auditPurchaseReturn', 'unauditPurchaseReturn']) {
    context[name] = async (...args) => { calls.push([name, ...args]); return { data: { items: [] } } }
  }
  return { ...bind(purchaseCode, purchaseNames, context), context, calls, errors }
}

test('采购行菜单按真实状态、权限及租户模式提供审核入口，未知状态不默认待审核', () => {
  for (const type of ['order', 'return']) {
    const field = type === 'order' ? 'is_audited' : 'audit_status'
    const h = purchaseHarness(type)
    assert.deepEqual(h.getVisibleRowActions({ [field]: '0' }).map(a => a.command), ['audit'])
    assert.deepEqual(h.getVisibleRowActions({ [field]: '1' }).map(a => a.command), ['unaudit'])
    for (const value of [undefined, null, '', 9]) {
      assert.deepEqual(h.getVisibleRowActions({ [field]: value }), [])
    }
    assert.deepEqual(purchaseHarness(type, { allowed: false }).getVisibleRowActions({ [field]: 0 }), [])
    assert.deepEqual(purchaseHarness(type, { writable: false }).getVisibleRowActions({ [field]: 1 }), [])
  }
  assert.deepEqual(purchaseHarness('inbound').getVisibleRowActions({}), [])
})

test('采购订单单行审核只预检当前行，确认后只审核该行，保留顶部勾选', async () => {
  const h = purchaseHarness()
  await h.handleRowCommand('audit', { purchase_order_id: 'clicked', is_audited: 0 })
  assert.deepEqual(h.calls, [['previewPurchaseOrderAudit', ['clicked']]])
  assert.equal(h.context.auditPreviewDialog.visible, true)
  await h.handleAuditPreviewConfirm()
  assert.deepEqual(h.calls[1], ['auditPurchaseOrder', ['clicked'], 1])
  assert.equal(h.context.selectedRows.value[0].purchase_order_id, 'selected-other')
})

test('采购订单单行反审核使用独立接口，不处理其他勾选行', async () => {
  const h = purchaseHarness()
  await h.handleRowCommand('unaudit', { purchase_order_id: 'clicked', is_audited: '1' })
  assert.deepEqual(h.calls[0], ['unauditPurchaseOrder', ['clicked']])
  assert.deepEqual(h.calls.at(-1), ['refresh'])
  assert.equal(h.context.selectedRows.value.length, 1)
})

test('采购退货单行审核与反审核分别调用对应接口', async () => {
  const h = purchaseHarness('return')
  await h.handleRowCommand('audit', { purchase_return_id: 'return-1', audit_status: 0 })
  assert.deepEqual(h.calls[0], ['auditPurchaseReturn', ['return-1'], 1])
  h.calls.length = 0
  await h.handleRowCommand('unaudit', { purchase_return_id: 'return-2', audit_status: 1 })
  assert.deepEqual(h.calls[0], ['unauditPurchaseReturn', ['return-2']])
})

test('采购行操作拒绝失效状态和无权限入口，批量入口仍使用全部勾选行', async () => {
  const denied = purchaseHarness('order', { allowed: false })
  await denied.handleRowCommand('audit', { purchase_order_id: 'clicked', is_audited: 0 })
  assert.deepEqual(denied.calls, [])
  const h = purchaseHarness()
  await h.handleRowCommand('audit', { purchase_order_id: 'clicked', is_audited: 1 })
  assert.deepEqual(h.calls, [])
  h.context.selectedRows.value.push({ purchase_order_id: 'selected-2', is_audited: 1 })
  await h.handleBatchAudit('未审核')
  assert.deepEqual(h.calls[0], ['unauditPurchaseOrder', ['selected-other', 'selected-2']])
})

const reconNames = ['canAudit', 'handleAudit']
const reconCode = functions('views/purchase/PurchaseReconciliation.vue', reconNames)
function reconHarness({ cancel = false, fail = false } = {}) {
  const calls = []
  const context = {
    auditBusy: { value: false },
    confirmAction: async () => { if (cancel) throw new Error('cancel') },
    auditPurchaseReconciliation: async (...args) => { calls.push(['audit', ...args]); if (fail) throw new Error('rejected') },
    unauditPurchaseReconciliation: async (...args) => { calls.push(['unaudit', ...args]); if (fail) throw new Error('rejected') },
    ElMessage: { success: () => calls.push(['success']) },
    loadData: async () => calls.push(['refresh']),
  }
  return { ...bind(reconCode, reconNames, context), context, calls }
}
const reconciliation = audit_status => ({ reconciliation_id: 'rc-1', reconciliation_no: 'RC1', audit_status })

test('采购对账只允许待审核→审核、已审核→反审核、反审核/失败→重置', async () => {
  const h = reconHarness()
  for (const [source, target, expected] of [[0, 1, true], ['1', 2, true], [2, 0, true], [3, 0, true], [1, 1, false], [2, 1, false], [undefined, 1, false], [null, 1, false], ['', 1, false], [9, 2, false]]) {
    assert.equal(h.canAudit(reconciliation(source), target), expected)
  }
  await h.handleAudit(reconciliation(2), 1)
  assert.deepEqual(h.calls, [])
})

test('采购对账审核、反审核和重置成功后刷新，反审核走独立接口', async () => {
  for (const [source, target, request] of [[0, 1, ['audit', 'rc-1', 1]], [1, 2, ['unaudit', 'rc-1']], [3, 0, ['audit', 'rc-1', 0]]]) {
    const h = reconHarness()
    await h.handleAudit(reconciliation(source), target)
    assert.deepEqual(h.calls, [request, ['success'], ['refresh']])
    assert.equal(h.context.auditBusy.value, false)
  }
})

test('采购对账取消、后端失败均不提示成功和刷新，并释放忙碌状态', async () => {
  for (const options of [{ cancel: true }, { fail: true }]) {
    const h = reconHarness(options)
    await h.handleAudit(reconciliation(1), 2)
    assert.equal(h.calls.some(c => c[0] === 'success' || c[0] === 'refresh'), false)
    assert.equal(h.context.auditBusy.value, false)
  }
})

test('采购对账等待确认期间阻止重复提交', async () => {
  const h = reconHarness()
  let confirm
  h.context.confirmAction = () => new Promise(resolve => { confirm = resolve })
  const first = h.handleAudit(reconciliation(0), 1)
  await h.handleAudit(reconciliation(0), 1)
  assert.deepEqual(h.calls, [])
  confirm()
  await first
  assert.equal(h.calls.filter(c => c[0] === 'audit').length, 1)
})

test('采购对账 API 按后端契约提交表单，反审核不发送 audit_status=2', async () => {
  const names = ['auditPurchaseReconciliation', 'unauditPurchaseReconciliation']
  const calls = []
  const api = bind(functions('api/modules/purchase.ts', names), names, {
    post: async (url, body) => calls.push([url, Object.fromEntries(body)]),
    toFormData: data => new URLSearchParams(data),
  })
  await api.auditPurchaseReconciliation('rc-1', 1)
  await api.unauditPurchaseReconciliation('rc-1')
  await api.auditPurchaseReconciliation('rc-1', 0)
  assert.deepEqual(calls, [
    ['/api/v1/tenant-reconciliation/audit', { reconciliation_id: 'rc-1', audit_status: '1' }],
    ['/api/v1/tenant-reconciliation/unaudit', { reconciliation_id: 'rc-1' }],
    ['/api/v1/tenant-reconciliation/audit', { reconciliation_id: 'rc-1', audit_status: '0' }],
  ])
})

test('审核项即使不足三项仍进入省略菜单，权限、禁用及回调保持生效', () => {
  const require = createRequire(import.meta.url)
  const permission = {}
  let nodes = [], clicked = 0
  const exports = {}
  new Function('require', 'exports', compile(read('components/TableRowActions.ts')))(name => {
    if (name === 'vue') return { ...vue, useSlots: () => ({ default: () => nodes }) }
    if (name === '@/directives/perm') return { vPerm: permission, isActionAllowed: v => v !== 'denied' }
    return require(name)
  }, exports)
  const audit = vue.h(ElButton, { 'data-wms-overflow': 'true', disabled: true, onClick: () => clicked++ }, () => '审核')
  nodes = [vue.h(ElButton, {}, () => '详情'), audit]
  const render = exports.default.setup()
  const tree = render()
  assert.equal(tree.children.length, 2)
  assert.equal(tree.children[0].type, ElButton)
  const dropdown = tree.children[1]
  assert.equal(dropdown.type.name, ElDropdown.name)
  const menuItem = dropdown.children.dropdown().children.default()[0]
  assert.equal(menuItem.props.disabled, true)
  menuItem.props.onClick({ target: { closest: () => null } })
  assert.equal(clicked, 0)
  const action = menuItem.children.default()
  assert.equal(action.props.disabled, true)
  nodes = [vue.h(ElButton, { 'data-wms-overflow': true, onClick: () => clicked++ }, () => '审核')]
  const enabled = render().children[0].children.dropdown().children.default()[0]
  enabled.props.onClick({ target: { closest: () => null } })
  assert.equal(clicked, 1)
  audit.dirs = [{ dir: permission, value: 'denied' }]
  nodes = [audit]
  assert.equal(render().children.length, 0)
})

test('所有已确认业务页面的审核相关行操作都进入省略菜单，顶部入口保持原位', () => {
  const files = [
    'sales/SalesOrder.vue', 'sales/CustomerOrder.vue', 'sales/SalesReturn.vue',
    'sales/Reconciliation.vue', 'sales/AfterSales.vue', 'customer/CustomerTaskVisit.vue',
    'purchase/PurchaseReconciliation.vue',
  ]
  for (const file of files) {
    const template = parse(read(`views/${file}`)).descriptor.template.content
    let count = 0
    function visit(node, inActions = false) {
      const inside = inActions || node.tag === 'TableRowActions'
      if (inside && node.tag === 'el-button' && node.children?.some(c => c.type === 2 && /^(审核|反审核|审核失败|驳回|重置)$/.test(c.content.trim()))) {
        count++
        assert.ok(node.props.some(p => p.type === 6 && p.name === 'data-wms-overflow' && p.value?.content === 'true'), file)
      }
      for (const child of node.children || []) visit(child, inside)
    }
    visit(parseTemplate(template))
    assert.ok(count > 0, file)
  }
  const native = parseTemplate(parse(read('views/production/native/ProductionNativeBillList.vue')).descriptor.template.content)
  let binding
  function find(node) {
    if (node.tag === 'el-button') binding ||= node.props.find(p => p.type === 7 && p.arg?.content === 'data-wms-overflow')
    for (const child of node.children || []) find(child)
  }
  find(native)
  assert.ok(binding)
  const inMenu = new Function('action', `return ${binding.exp.content}`)
  for (const key of ['approve', 'reject', 'unaudit']) assert.equal(inMenu({ key }), true)
  assert.equal(inMenu({ key: 'send' }), undefined)
})
