import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeSalesReturnProductStatus } from './salesReturnProductStatus.ts'

test('销售退货产品状态：标准值/旧枚举/历史脏值统一映射为中文', () => {
  assert.equal(normalizeSalesReturnProductStatus('INTACT'), '完好')
  assert.equal(normalizeSalesReturnProductStatus('GOOD'), '完好')
  assert.equal(normalizeSalesReturnProductStatus('MINOR_DAMAGE'), '轻微损坏')
  assert.equal(normalizeSalesReturnProductStatus('MAJOR_DAMAGE'), '严重损坏')
  assert.equal(normalizeSalesReturnProductStatus('SCRAPPED'), '报废')
  assert.equal(normalizeSalesReturnProductStatus('intact'), '完好')
  assert.equal(normalizeSalesReturnProductStatus('完好'), '完好')
  assert.equal(normalizeSalesReturnProductStatus('', '轻微损坏'), '轻微损坏')
  assert.equal(normalizeSalesReturnProductStatus('<coroutine object get_enum_standard_value at 0x7f3e35adfa00>'), '完好')
  assert.equal(normalizeSalesReturnProductStatus('UNKNOWN_CODE', '未知状态'), '完好')
})
