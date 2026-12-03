import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mergeProductComboDraft,
  parseProductComboDraft,
} from './productComboDraft.ts'

const draft = {
  version: 1,
  productId: 'root-1',
  owner: 'company:operator:login',
  savedAt: 1,
  rows: [
    { component_id: 'line-1', component_product_id: 'product-1', num: 2, unit_price: '12.50', remark: '修改备注' },
    { component_product_id: 'product-2', component_product_code: 'P002', component_product_name: '新增子产品', num: 1, unit_price: '8.00', remark: '', __isNew: true },
  ],
}

test('草稿按产品和账号隔离，并拒绝无效结构', () => {
  const raw = JSON.stringify(draft)
  assert.deepEqual(parseProductComboDraft(raw, 'root-1', draft.owner), { ...draft, needsReload: false })
  assert.equal(parseProductComboDraft(raw, 'root-2', draft.owner), null)
  assert.equal(parseProductComboDraft(raw, 'root-1', 'other:operator:login'), null)
  assert.equal(parseProductComboDraft('{bad json', 'root-1', draft.owner), null)
  assert.equal(parseProductComboDraft(JSON.stringify({ ...draft, rows: [{}] }), 'root-1', draft.owner), null)
})

test('恢复已有行修改和新增行，同时保留服务端新增行', () => {
  const baseRows = [
    { component_id: 'line-1', component_product_id: 'product-1', num: 1, unit_price: '10.00', remark: '' },
    { component_id: 'line-3', component_product_id: 'product-3', num: 3, unit_price: '4.00', remark: '服务端已有' },
  ]
  const result = mergeProductComboDraft(baseRows, draft, true)
  assert.equal(result.restoredCount, 2)
  assert.deepEqual(result.rows.map(row => row.component_product_id), ['product-1', 'product-3', 'product-2'])
  assert.equal(result.rows[0].num, 2)
  assert.equal(result.rows[0].unit_price, '12.50')
  assert.equal(result.rows[0].remark, '修改备注')
  assert.equal(result.rows[1].remark, '服务端已有')
  assert.equal(result.rows[2].__isNew, true)
})

test('新增行已在服务端存在时不重复恢复', () => {
  const baseRows = [
    { component_id: 'line-2', component_product_id: 'product-2', num: 1, unit_price: '8.00', remark: '' },
  ]
  const result = mergeProductComboDraft(baseRows, draft, true)
  assert.equal(result.rows.length, 1)
  assert.equal(result.restoredCount, 0)
})

test('草稿未包含单价时保留服务端单价，避免只读权限草稿覆盖价格', () => {
  const baseRows = [
    { component_id: 'line-1', component_product_id: 'product-1', num: 1, unit_price: '10.00', remark: '' },
  ]
  const priceLessDraft = {
    ...draft,
    rows: [{ component_id: 'line-1', component_product_id: 'product-1', num: 2, remark: '只改数量' }],
  }
  const result = mergeProductComboDraft(baseRows, priceLessDraft, true)
  assert.equal(result.rows[0].unit_price, '10.00')
  assert.equal(result.rows[0].num, 2)
})

test('无单价权限时不恢复新增行和单价，但保留数量备注修改', () => {
  const baseRows = [
    { component_id: 'line-1', component_product_id: 'product-1', num: 1, unit_price: '10.00', remark: '' },
  ]
  const result = mergeProductComboDraft(baseRows, draft, false)
  assert.equal(result.restoredCount, 1)
  assert.equal(result.rows.length, 1)
  assert.equal(result.rows[0].num, 2)
  assert.equal(result.rows[0].unit_price, '10.00')
  assert.equal(result.rows[0].remark, '修改备注')
})
