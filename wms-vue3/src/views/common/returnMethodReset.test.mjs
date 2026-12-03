import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { resolveReturnMethod } from '../../utils/returnRefundOnly.ts'

const vue = readFileSync(new URL('./AddTemplate.vue', import.meta.url), 'utf8')
const script = vue.split('<script setup lang="ts">')[1].split('</script>')[0]
const ast = ts.createSourceFile('AddTemplate.ts', script, ts.ScriptTarget.Latest, true)
const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'resetReturnDetailsOnMethodChange')
assert.ok(fn, '未找到退货方式变更处理函数')
const code = ts.transpileModule(fn.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText

function harness(type, options = {}) {
  const warnings = []
  const dynamicTableData = { items: options.items || [{ product_name: '旧明细' }] }
  const formData = { items: dynamicTableData.items }
  const deductionDialogRow = { value: { product_name: '旧明细' } }
  const deductionDialogVisible = { value: true }
  const tableDialogCtx = { value: { fieldKey: 'items' } }
  const tableDialogVisible = { pendingReturn: true, salesReturnItem: true }
  const salesReturnHadLoadedItems = { value: true }
  const deps = {
    isEdit: { value: options.isEdit || false },
    isReadonly: { value: options.isReadonly || false },
    loading: { value: options.loading || false },
    submitting: { value: options.submitting || false },
    config: { value: { type } },
    dynamicTableData,
    formData,
    resolveReturnMethod,
    deductionDialogRow,
    deductionDialogVisible,
    tableDialogCtx,
    tableDialogVisible,
    salesReturnHadLoadedItems,
    ElMessage: { warning: message => warnings.push(message) },
  }
  const reset = new Function(...Object.keys(deps), `${code}; return resetReturnDetailsOnMethodChange`)(...Object.values(deps))
  return { reset, warnings, dynamicTableData, formData, deductionDialogRow, deductionDialogVisible, tableDialogCtx, tableDialogVisible, salesReturnHadLoadedItems }
}

test('采购退货方式变更后清空明细、冲减状态和弹窗上下文', () => {
  const h = harness('purchaseReturn')
  h.reset('退货退款', '仅退款')
  assert.deepEqual(h.dynamicTableData.items, [])
  assert.equal(h.formData.items, h.dynamicTableData.items)
  assert.equal(h.deductionDialogRow.value, null)
  assert.equal(h.deductionDialogVisible.value, false)
  assert.equal(h.tableDialogCtx.value, null)
  assert.equal(h.tableDialogVisible.pendingReturn, false)
  assert.equal(h.tableDialogVisible.salesReturnItem, false)
  assert.equal(h.salesReturnHadLoadedItems.value, false)
  assert.deepEqual(h.warnings, ['退货方式已变更，退货明细已清空，请重新选择'])
})

test('销售退货方式变更后同样清空旧明细', () => {
  const h = harness('salesReturn')
  h.reset('仅退货', '退货退款')
  assert.deepEqual(h.dynamicTableData.items, [])
  assert.equal(h.warnings.length, 1)
})

test('相同退货方式、空明细或非退货页面不触发重置', () => {
  const same = harness('purchaseReturn')
  same.reset('退货退款', 'RETURN_AND_REFUND')
  assert.equal(same.dynamicTableData.items.length, 1)
  assert.deepEqual(same.warnings, [])

  const empty = harness('salesReturn', { items: [] })
  empty.reset('退货退款', '仅退款')
  assert.deepEqual(empty.warnings, [])

  const other = harness('salesOrder')
  other.reset('A', 'B')
  assert.equal(other.dynamicTableData.items.length, 1)
})

test('编辑、只读、加载或提交期间不重置明细', () => {
  for (const options of [{ isEdit: true }, { isReadonly: true }, { loading: true }, { submitting: true }]) {
    const h = harness('purchaseReturn', options)
    h.reset('退货退款', '仅退款')
    assert.equal(h.dynamicTableData.items.length, 1)
    assert.deepEqual(h.warnings, [])
  }
})

test('AddTemplate 同步监听采购/销售退货方式变化', () => {
  assert.match(script, /watch\(\s*\(\) => config\.value\?\.type === 'purchaseReturn' \? formData\.payment_method : formData\.return_method,\s*resetReturnDetailsOnMethodChange,\s*\{ flush: 'sync' \}/)
})
