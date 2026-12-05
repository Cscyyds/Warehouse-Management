import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolvePackageMovement, formatMergeQuantity, mergeLengthLabel, packageSourceTraces, mergeDateTime } from './mergePackageDetail.ts'

test('无单据放货与入盒显示实际位置/盒编号，不能误报单据缺失', () => {
  const incoming = resolvePackageMovement({ inbound_type: 'LOCATION_PLACE', inbound_no: 'POS-1', inbound_doc_no: null }, null, 'inbound')
  assert.equal(incoming.number, 'POS-1')
  assert.equal(incoming.numberLabel, '位置编号')
  const outgoing = resolvePackageMovement({ outbound_type: 'BOX_PLACE_CONSUME', biz_item_id: 'pbox_1', outbound_no: 'BOX-1', outbound_doc_no: null }, null, 'outbound')
  assert.equal(outgoing.number, 'BOX-1')
  assert.equal(outgoing.numberLabel, '目标塑料盒编号')
})

test('新编号显式 null/空串不复活旧单据编号或列表敏感引用', () => {
  for (const number of [null, '']) {
    const detail = { inbound_type: 'PURCHASE_IN', inbound_biz_item_id: 'i1', inbound_no: number, inbound_doc_no: 'OLD' }
    const trace = resolvePackageMovement(detail, { ...detail, inbound_no: 'LIST' }, 'inbound')
    assert.equal(trace.number, number)
  }
  assert.equal(resolvePackageMovement({ outbound_type: null, biz_item_id: null, outbound_no: null }, { outbound_type: 'SALES_OUT', outbound_doc_no: 'OLD' }, 'outbound'), null)
})

test('旧响应缺新字段仍可读单据号，整组缺失才使用列表', () => {
  assert.equal(resolvePackageMovement({ inbound_type: 'PURCHASE_IN', inbound_doc_no: 'PC-1' }, null, 'inbound').number, 'PC-1')
  assert.equal(resolvePackageMovement({}, { outbound_type: 'SALES_OUT', outbound_doc_no: 'SO-1' }, 'outbound').number, 'SO-1')
  assert.equal(resolvePackageMovement(null, null, 'inbound'), null)
})

test('列表补充往来单位需匹配绑定，明确空值保持权威', () => {
  const detail = { outbound_type: 'SALES_OUT', biz_item_id: 'i1', outbound_no: 'SO-1' }
  const list = { ...detail, outbound_partner_name: '客户甲' }
  assert.equal(resolvePackageMovement(detail, list, 'outbound').partnerName, '客户甲')
  assert.equal(resolvePackageMovement(detail, { ...list, biz_item_id: 'i2' }, 'outbound').partnerName, undefined)
  assert.equal(resolvePackageMovement({ ...detail, outbound_doc_id: 'doc1' }, { ...list, outbound_doc_id: 'doc2' }, 'outbound').partnerName, undefined)
  assert.equal(resolvePackageMovement({ ...detail, outbound_partner_name: null }, list, 'outbound').partnerName, null)
})

test('祖先来源不冒充本包收货，空来源数组保持为空', () => {
  const record = { inbound_type: null, inbound_no: null, inbound_traces: [{ inbound_type: 'PURCHASE_IN', inbound_biz_item_id: 'parent', inbound_doc_no: 'ANCESTOR' }] }
  assert.equal(resolvePackageMovement(record, null, 'inbound'), null)
  assert.equal(packageSourceTraces(record)[0].inbound_doc_no, 'ANCESTOR')
  assert.deepEqual(packageSourceTraces({ inbound_traces: [] }), [])
})

test('历史十进制数量保留精度和尾零，隐藏数量不补零', () => {
  assert.equal(formatMergeQuantity('9999999999999999.1234'), '9999999999999999.1234')
  assert.equal(formatMergeQuantity('0.0000'), '0.0000')
  for (const empty of [undefined, null, '']) assert.equal(formatMergeQuantity(empty), '—')
  assert.equal(formatMergeQuantity(0), '0')
})

test('长度未知、不适用和已知快照分别展示', () => {
  assert.equal(mergeLengthLabel({ length_status: 0, merge_length: 0 }), '长度未知')
  assert.equal(mergeLengthLabel({ length_status: 2 }), '不适用')
  assert.equal(mergeLengthLabel({ length_not_applicable: true }), '不适用')
  assert.equal(mergeLengthLabel({ length_status: 1, merge_length_text: '1.5m' }), '1.5m')
  assert.equal(mergeLengthLabel({ length_status: 1, merge_length: 2.5, merge_length_unit: 'mm' }), '2.5 mm')
  assert.equal(mergeLengthLabel({}), '暂无长度信息')
})

test('历史带时区时间转北京时间，旧快照墙钟保持原值', () => {
  assert.equal(mergeDateTime('2026-11-30T03:37:21Z'), '2026-11-30 11:37:21')
  assert.equal(mergeDateTime('2026-11-30T11:37:21.123456+08:00'), '2026-11-30 11:37:21')
  assert.equal(mergeDateTime('2026-11-30T11:37:21'), '2026-11-30 11:37:21')
})
