/** Execute the actual SFC setups with real Vue refs/watchers, without copying their state machines. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import * as Vue from 'vue'
import ts from 'typescript'

const root = new URL('../', import.meta.url)
const cache = new Map()
function load(url) {
  if (cache.has(url.href)) return cache.get(url.href)
  const output = {}
  cache.set(url.href, output)
  const code = ts.transpileModule(readFileSync(url, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
  new Function('exports', 'require', code)(output, spec => {
    if (spec.startsWith('@/')) return load(new URL(spec.slice(2) + '.ts', root))
    throw new Error(spec)
  })
  return output
}
const catalogues = load(new URL('config/pdfExportOptions.ts', root))
const snapshots = load(new URL('utils/pdfExport.ts', root))
const previews = load(new URL('utils/pdfPreview.ts', root))
const printSettings = load(new URL('utils/pdfPrintSettings.ts', root))

function compileSfcSetup(file, exportsList) {
  const setup = parse(readFileSync(new URL(file, root), 'utf8')).descriptor.scriptSetup.content
  const ast = ts.createSourceFile(file, setup, ts.ScriptTarget.Latest, true)
  const body = ast.statements.filter(statement => !ts.isImportDeclaration(statement)).map(statement => statement.getFullText(ast)).join('\n')
  return ts.transpileModule(body + `\nreturn { ${exportsList.join(', ')} };`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
}

const dialogCode = compileSfcSetup('components/PdfExportDialog.vue', [
  'editorRef', 'initialShownFields', 'ready', 'onConfirm',
])
const editorCode = compileSfcSetup('components/PdfExportEditor.vue', [
  'pageOrientation', 'preview', 'previewLayers', 'previewBusy', 'previewInSync', 'currentParamsKey', 'onLayerLoaded', 'teardownPreview',
])
const flush = async () => { await Vue.nextTick(); await new Promise(resolve => setTimeout(resolve, 12)) }

function mount(fetcher, converter) {
  const props = Vue.reactive({ modelValue: true, kind: 'collectionReceipt', billId: 'ID', billNo: 'NO', previewFetcher: fetcher })
  const events = [], stops = []
  let editorExposed = null
  const watch = (...args) => { const stop = Vue.watch(...args); stops.push(stop); return stop }
  const dialogDependencies = {
    ...catalogues, ...snapshots, ...printSettings,
    ref: Vue.ref, computed: Vue.computed, watch,
    onBeforeUnmount() {}, onDeactivated() {},
    defineProps: () => props,
    defineEmits: () => (name, value) => { events.push([name, value]); if (name === 'update:modelValue') props.modelValue = value },
    defineExpose() {},
    getEffectivePdfPrintSetting: async kind => ({
      data: {
        doc_kind: kind,
        shown_fields: null,
        catalogue_version: 1,
        revision: 0,
        source: 'system',
        updated_by_name: '',
        updated_at: null,
      },
    }),
    showErrorDialog: message => { throw new Error(message) },
    localStorage: { getItem: () => 'session' },
  }
  const dialogState = new Function(...Object.keys(dialogDependencies), dialogCode)(...Object.values(dialogDependencies))
  const editorProps = Vue.reactive({
    get modelValue() { return props.modelValue },
    get kind() { return props.kind },
    get billId() { return props.billId },
    get billNo() { return props.billNo },
    get previewFetcher() { return props.previewFetcher },
    get initialShownFields() { return dialogState.initialShownFields.value ?? undefined },
  })
  const editorDependencies = {
    ...catalogues, ...snapshots, ...previews,
    ref: Vue.ref, computed: Vue.computed, watch,
    onActivated() {}, onDeactivated() {}, onBeforeUnmount() {},
    defineProps: () => editorProps,
    defineEmits: () => () => {},
    defineExpose(exposed) { editorExposed = exposed },
    createPdfPreviewController: options => previews.createPdfPreviewController({ ...options, debounceMs: 0 }),
    fetchWithSafeErrors: async url => ({ blob: async () => new Blob([url]) }),
    blobToPdfDataUrl: converter ?? (async blob => 'data:application/pdf;base64,' + Buffer.from(await blob.text()).toString('base64')),
    setTimeout: callback => setTimeout(callback, 2), clearTimeout,
  }
  const editorState = new Function(...Object.keys(editorDependencies), editorCode)(...Object.values(editorDependencies))
  dialogState.editorRef.value = editorExposed
  return {
    ...editorState,
    onConfirm: dialogState.onConfirm,
    props,
    events,
    cleanup() { stops.forEach(stop => stop()); editorState.teardownPreview() },
  }
}

test('failed new orientation retains the old PDF without falsely marking it current', async () => {
  let fail = false
  const instance = mount(async () => { if (fail) throw new Error('方向渲染失败'); return new Blob(['%PDF']) })
  try {
    await flush()
    const first = instance.previewLayers.value.findIndex(layer => layer.src)
    assert.ok(first >= 0)
    instance.onLayerLoaded(first)
    await flush()
    assert.equal(instance.previewInSync.value, true)
    fail = true
    instance.pageOrientation.value = 'landscape'
    await flush()
    assert.equal(instance.preview.value.error, '方向渲染失败')
    assert.equal(instance.previewBusy.value, false)
    assert.equal(instance.previewInSync.value, false)
    assert.equal(instance.previewLayers.value.filter(layer => layer.src && layer.key === instance.currentParamsKey()).length, 0)
    assert.ok(instance.previewLayers.value.some(layer => layer.visible && layer.src))
  } finally { instance.cleanup() }
})

test('closing during data URL conversion cannot recreate a stale layer', async () => {
  let release
  const instance = mount(async () => new Blob(['%PDF']), () => new Promise(resolve => { release = resolve }))
  try {
    await flush()
    assert.equal(typeof release, 'function')
    instance.props.modelValue = false
    await Vue.nextTick()
    release('data:application/pdf;base64,STALE')
    await flush()
    assert.ok(instance.previewLayers.value.every(layer => !layer.src))
  } finally { instance.cleanup() }
})

test('confirmation captures the selected orientation and subsequent changes cannot mutate it', async () => {
  const instance = mount(async () => new Blob(['%PDF']))
  try {
    await flush()
    instance.pageOrientation.value = 'portrait'
    instance.onConfirm()
    const snapshot = instance.events.find(([name]) => name === 'confirm')[1]
    instance.pageOrientation.value = 'landscape'
    assert.equal(snapshot.pageOrientation, 'portrait')
    assert.ok(Object.isFrozen(snapshot))
  } finally { instance.cleanup() }
})
