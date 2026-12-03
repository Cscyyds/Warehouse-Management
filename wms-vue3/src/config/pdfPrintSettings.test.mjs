import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { parse } from '@vue/compiler-sfc'
import { computed, effectScope, nextTick, reactive, ref, watch } from 'vue'

const root = new URL('../', import.meta.url)
const cache = new Map()
function load(file) {
  if (cache.has(file)) return cache.get(file)
  const exports = {}
  cache.set(file, exports)
  const source = readFileSync(new URL(file, root), 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  new Function('exports', 'require', js)(exports, specifier => {
    if (specifier.startsWith('@/')) return load(specifier.slice(2) + '.ts')
    throw new Error(specifier)
  })
  return exports
}
const catalogues = load('config/pdfExportOptions.ts')
const logic = load('utils/pdfPrintSettings.ts')
const snapshots = load('utils/pdfExport.ts')
const previews = load('utils/pdfPreview.ts')
const { PDF_CATALOGUES, defaultShownFields, alwaysShownKeys } = catalogues
const { PDF_PRINT_SETTING_KINDS, resolvePdfPrintSetting, validatePdfShownFields, samePdfShownFields } = logic
const system = kind => ({ doc_kind: kind, shown_fields: null, revision: 0, catalogue_version: 1, source: 'system', updated_by_name: '', updated_at: null })
const company = (kind, fields, revision = 1) => ({ ...system(kind), source: 'company', shown_fields: fields, revision })
const primaryField = kind => {
  const cat = PDF_CATALOGUES[kind]
  const pool = [...cat.itemFields, ...cat.orderFields]
  const pick = pool.find(field => !field.alwaysShow && field.key !== 'order.expected_arrival_date' && field.key !== 'items.length_text')
  return pick.key
}
const secondaryField = kind => {
  const cat = PDF_CATALOGUES[kind]
  const first = primaryField(kind)
  const pool = [...cat.itemFields, ...cat.orderFields]
  const pick = pool.find(field => !field.alwaysShow && field.key !== first)
  return pick.key
}
const minimal = kind => [...alwaysShownKeys(PDF_CATALOGUES[kind]), primaryField(kind)]

test('十一类订单与财务单据均纳入统一打印设置，未设置公司默认时严格沿用内置默认', () => {
  assert.deepEqual([...PDF_PRINT_SETTING_KINDS].sort(), Object.keys(PDF_CATALOGUES).sort())
  assert.equal(PDF_PRINT_SETTING_KINDS.length, 11)
  for (const kind of PDF_PRINT_SETTING_KINDS) {
    assert.deepEqual(resolvePdfPrintSetting(PDF_CATALOGUES[kind], system(kind)), defaultShownFields(PDF_CATALOGUES[kind]))
  }
})

test('公司默认按对应类型独立解析（含三类订单与八类财务），读取结果不共享可修改的数组', () => {
  for (const kind of PDF_PRINT_SETTING_KINDS) {
    const setting = company(kind, minimal(kind))
    const shown = resolvePdfPrintSetting(PDF_CATALOGUES[kind], setting)
    assert.deepEqual(shown, minimal(kind))
    const extra = secondaryField(kind)
    shown.push(extra)
    assert.equal(setting.shown_fields.includes(extra), false)
  }
})

test('错误配置不能回退全部显示，禁止空正文、固定项缺失、未知字段和类型串用', () => {
  const catalogue = PDF_CATALOGUES.purchase
  for (const setting of [null, system('sales'), { ...system('purchase'), source: 'wrong' },
    { ...system('purchase'), catalogue_version: 2 }, company('purchase', []), company('purchase', null),
    company('purchase', alwaysShownKeys(catalogue)), company('purchase', ['items.qty']),
    company('purchase', [...minimal('purchase'), 'items.discount_price']),
    company('purchase', minimal('purchase'), -1)]) {
    assert.throws(() => resolvePdfPrintSetting(catalogue, setting))
  }
  assert.throws(() => validatePdfShownFields(catalogue, [...alwaysShownKeys(catalogue), 'items.length_text']))
})

test('勾选比较忽略顺序，恢复系统默认只生成独立草稿', () => {
  const saved = minimal('sales')
  const draft = defaultShownFields(PDF_CATALOGUES.sales)
  assert.equal(samePdfShownFields(saved, [...saved].reverse()), true)
  assert.equal(samePdfShownFields(saved, draft), false)
  assert.deepEqual(saved, minimal('sales'))
})

function component(file, dependencies, names) {
  const source = parse(readFileSync(new URL(file, root), 'utf8')).descriptor.scriptSetup.content
  const ast = ts.createSourceFile('component.ts', source, ts.ScriptTarget.Latest, true)
  const body = ast.statements.filter(node => !ts.isImportDeclaration(node)).map(node => node.getText(ast)).join('\n')
  const js = ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
  return new Function(...Object.keys(dependencies), js + '\nreturn { ' + names.join(', ') + ' }')(...Object.values(dependencies))
}
function wrapper(fetch, storage = { getItem: () => 'session-a' }, kind = 'purchase') {
  const scope = effectScope()
  const props = reactive({ modelValue: true, kind, billId: 'p1', billNo: 'PO1' })
  const state = scope.run(() => component('components/PdfExportDialog.vue', {
    ref, computed, watch, onBeforeUnmount: () => {}, onDeactivated: () => {}, defineProps: () => props, defineEmits: () => () => {}, defineExpose: () => {},
    getPdfCatalogue: catalogues.getPdfCatalogue, shownToHidden: catalogues.shownToHidden,
    getEffectivePdfPrintSetting: fetch, resolvePdfPrintSetting, validatePdfShownFields,
    buildPdfExportSnapshot: snapshots.buildPdfExportSnapshot,
    localStorage: storage, showErrorDialog: () => {},
  }, ['initialShownFields', 'defaultsLoading', 'defaultsError', 'ready']))
  return { ...state, props, stop: () => scope.stop() }
}

test('公司默认读取完成前不初始化编辑区或首次预览，失败后保持禁止下载', async () => {
  let resolve
  const state = wrapper(() => new Promise(done => { resolve = done }))
  assert.equal(state.initialShownFields.value, null)
  assert.equal(state.defaultsLoading.value, true)
  assert.equal(state.ready.value, false)
  resolve({ data: company('purchase', minimal('purchase')) })
  await nextTick(); await nextTick()
  assert.deepEqual(state.initialShownFields.value, minimal('purchase'))
  assert.equal(state.ready.value, true)
  state.stop()

  const failed = wrapper(async () => { throw new Error('读取失败') })
  await nextTick(); await nextTick()
  assert.equal(failed.initialShownFields.value, null)
  assert.equal(failed.ready.value, false)
  assert.equal(failed.defaultsError.value, '读取失败')
  failed.stop()
})

test('财务类单据与订单单据统一读取公司默认配置，再初始化共享编辑区', async () => {
  const requested = []
  const state = wrapper(async kind => {
    requested.push(kind)
    return { data: company(kind, minimal(kind)) }
  }, undefined, 'collectionReceipt')
  await nextTick(); await nextTick()
  assert.deepEqual(requested, ['collectionReceipt'])
  assert.equal(state.ready.value, true)
  assert.deepEqual(state.initialShownFields.value, minimal('collectionReceipt'))
  state.stop()
})

test('切换账号后迟到的公司默认配置不会进入预览', async () => {
  let token = 'session-a', resolve
  const state = wrapper(() => new Promise(done => { resolve = done }), { getItem: () => token })
  token = 'session-b'
  resolve({ data: company('purchase', minimal('purchase')) })
  await nextTick(); await nextTick()
  assert.equal(state.initialShownFields.value, null)
  assert.equal(state.ready.value, false)
  assert.match(state.defaultsError.value, /会话已变化/)
  state.stop()
})

test('关闭后迟到的默认配置不会初始化预览，再次打开读取新公司方案', async () => {
  let resolve
  let requests = 0
  const state = wrapper(() => { requests++; return new Promise(done => { resolve = done }) })
  state.props.modelValue = false
  await nextTick()
  resolve({ data: company('purchase', minimal('purchase')) })
  await nextTick(); await nextTick()
  assert.equal(state.initialShownFields.value, null)
  state.props.modelValue = true
  await nextTick()
  resolve({ data: company('purchase', defaultShownFields(PDF_CATALOGUES.purchase), 2) })
  await nextTick(); await nextTick()
  assert.equal(requests, 2)
  assert.deepEqual(state.initialShownFields.value, defaultShownFields(PDF_CATALOGUES.purchase))
  state.stop()
})

function editor(kind, configurationMode = false, dependencies = {}) {
  const scope = effectScope()
  const requests = []
  const fields = minimal(kind)
  const props = reactive({ modelValue: true, kind, billId: 'bill1', billNo: 'NO1', initialShownFields: fields,
    configurationMode, previewFetcher: async () => new Blob() })
  const state = scope.run(() => component('components/PdfExportEditor.vue', {
    ...catalogues, ...snapshots, ...previews,
    ref, computed, watch, onActivated: () => {}, onDeactivated: () => {}, onBeforeUnmount: () => {},
    defineProps: () => props, defineEmits: () => () => {}, defineExpose: () => {},
    createPdfPreviewController: () => ({ request: request => requests.push(request), dispose: () => {}, retry: () => {} }),
    ...dependencies,
  }, ['shownFields', 'toggleField', 'resetAll', 'convertPreviewUrl', 'teardownPreview']))
  return { ...state, props, requests, stop: () => scope.stop() }
}

test('共享编辑区十一类首次预览直接使用公司字段，临时改勾不改写默认值', async () => {
  for (const kind of PDF_PRINT_SETTING_KINDS) {
    const state = editor(kind)
    const extra = secondaryField(kind)
    assert.deepEqual(state.requests[0].hideFields, catalogues.shownToHidden(PDF_CATALOGUES[kind], minimal(kind)))
    state.toggleField(extra, true)
    await nextTick()
    assert.ok(state.shownFields.value.includes(extra))
    assert.equal(state.props.initialShownFields.includes(extra), false)
    state.resetAll()
    assert.deepEqual(state.shownFields.value, minimal(kind))
    state.stop()
  }
})

test('离开预览后异步完成的旧 PDF 转换被丢弃，不能覆盖新的单据', async () => {
  let resolve
  const state = editor('purchase', false, {
    fetchWithSafeErrors: () => new Promise(done => { resolve = done }),
    blobToPdfDataUrl: async () => 'data:application/pdf;base64,old',
  })
  const conversion = state.convertPreviewUrl('blob:old')
  state.teardownPreview()
  resolve({ blob: async () => new Blob() })
  assert.equal(await conversion, '')
  state.stop()
})

test('设置页更换预览标识不丢失未保存的勾选，打印弹窗换单仍按默认初始化', async () => {
  for (const mode of [true, false]) {
    const state = editor('purchase', mode)
    state.toggleField('items.qty', true)
    state.props.billId = 'bill2'
    await nextTick()
    assert.equal(state.shownFields.value.includes('items.qty'), mode)
    assert.equal(state.requests.at(-1).billId, 'bill2')
    state.stop()
  }
})

test('设置页使用本地仿真模板预览，不读取真实业务单据，且保留共享编辑区与权限登记', () => {
  const page = readFileSync(new URL('views/system/PdfPrintSettings.vue', root), 'utf8')
  const dialog = readFileSync(new URL('components/PdfExportDialog.vue', root), 'utf8')
  assert.match(page, /<PdfExportEditor/)
  assert.match(dialog, /<PdfExportEditor/)
  assert.match(page, /expected_revision: settings\[kind\]!.revision/)
  assert.match(page, /previewPdfPrintSettingTemplate/)
  assert.doesNotMatch(page, /pdfPreviewSamples|PdfSampleSelectDialog|printPurchaseOrderPdf|printSalesOrderPdf|printCollectionReceiptPdf/)
  assert.match(readFileSync(new URL('layout/MainLayout.vue', root), 'utf8'), /\/system\/pdf-print-settings/)
  assert.match(readFileSync(new URL('config/menuPermissionMap.ts', root), 'utf8'), /'打印模板': 'menu_employee'/)
  assert.match(page, /onBeforeRouteLeave/)
})

test('模板预览接口携带 doc_kind 与隐藏选项走仿真预览端点', async () => {
  const source = readFileSync(new URL('api/modules/pdfPrintSettings.ts', root), 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports = {}, calls = []
  new Function('exports', 'require', js)(exports, name => {
    if (name === '@/utils/request') return { get: () => {}, post: () => {} }
    if (name === '@/api/modules/documentPdf') return {
      requestDocumentPdf: (path, idParam, id, options) => {
        calls.push({ path, idParam, id, options })
        return Promise.resolve(new Blob(['%PDF']))
      },
    }
    throw new Error(name)
  })
  for (const kind of PDF_PRINT_SETTING_KINDS) {
    await exports.previewPdfPrintSettingTemplate(kind, { hide_fields: ['order.remark'], hide_sections: [], page_orientation: 'portrait' })
  }
  assert.equal(calls.length, 11)
  for (const [index, kind] of PDF_PRINT_SETTING_KINDS.entries()) {
    assert.deepEqual(calls[index], {
      path: '/api/v1/tenant-pdf-print-settings/preview',
      idParam: 'doc_kind',
      id: kind,
      options: { hide_fields: ['order.remark'], hide_sections: [], page_orientation: 'portrait' },
    })
  }
})
