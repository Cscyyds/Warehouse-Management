import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

function loadTs(file, imports) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
  const output = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
  const exports = {}
  new Function('require', 'exports', output)(name => { assert.ok(name in imports, name); return imports[name] }, exports)
  return exports
}
const requests = []
const request = {
  get: async (...args) => { requests.push(['GET', ...args]); return { data: {} } },
  post: async (...args) => { requests.push(['POST', ...args]); return { data: { import_task_id: 'accepted' } } },
  toMultipart: values => { const form = new FormData(); for (const [key, value] of Object.entries(values)) form.append(key, value); return form },
}
const api = loadTs('../api/modules/batchImport.ts', { '@/utils/request': request })
const { WAREHOUSE_IMPORTS } = loadTs('./warehouseImports.ts', { '@/api/modules/batchImport': api })
const cases = [
  ['warehouse', '/api/v1/tenant-warehouses/import', 'perm_wms_warehouse_import'],
  ['location', '/api/v1/tenant-locations/import', 'perm_wms_location_import'],
  ['product-position-bind', '/api/v1/tenant-products/positions/import', 'perm_prod_position_import'],
  ['plastic-box-position-bind', '/api/v1/tenant-plastic-boxes/positions/import', 'perm_wms_box_position_import'],
]

for (const [kind, submit, permission] of cases) {
  test(`${kind} 提交仅发送 file 表单，列表和详情沿用正确任务类型与分页`, async () => {
    requests.length = 0
    const file = new File(['excel'], '位置.xlsx')
    const config = { silent: true, signal: new AbortController().signal }
    await WAREHOUSE_IMPORTS[kind].importFn(file, config)
    const [method, url, form, options] = requests[0]
    assert.equal(method, 'POST'); assert.equal(url, submit)
    assert.deepEqual([...form.keys()], ['file']); assert.equal(form.get('file').name, file.name)
    assert.equal(await form.get('file').text(), 'excel'); assert.equal(options, config)
    const params = { status: 'FAILED_VALIDATION', start_time: '2026-11-28T00:00:00', end_time: '2026-11-30T23:59:59', page: 2, page_size: 5 }
    await api.getImportTasks(kind, params, config)
    await api.getImportTaskDetail(kind, 'returned-task-id', 3, 5, config)
    assert.deepEqual(requests[1], ['GET', `/api/v1/import-tasks/${kind}/list`, params, config])
    assert.deepEqual(requests[2], ['GET', `/api/v1/import-tasks/${kind}/detail`, { import_task_id: 'returned-task-id', error_page: 3, error_page_size: 5 }, config])
  })
  test(`${kind} 三接口均映射后端专用聚合码`, () => {
    const source = readFileSync(new URL('./permissionUrlMap.ts', import.meta.url), 'utf8')
    for (const endpoint of [`POST ${submit}`, `GET /api/v1/import-tasks/${kind}/list`, `GET /api/v1/import-tasks/${kind}/detail`]) {
      assert.ok(source.includes(`'${endpoint}': ['${permission}']`), endpoint)
    }
  })
}
