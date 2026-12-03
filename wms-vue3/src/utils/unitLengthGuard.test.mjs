import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractUnitLengthGuard, formatUnitLengthGuard } from './unitLengthGuard.ts'

const detail = {
  error_code: 'UNIT_LENGTH_REFERENCE_IN_FLIGHT',
  message: '仍有未完成单据使用原辅助计量单位解释长度，本次迁移未执行',
  operation: 'PRODUCT_ASSIST_UNIT_MIGRATE',
  blockers: {
    total: 2,
    truncated: false,
    items: [{
      source_type: 'DOCUMENT',
      document_name: '采购入库单',
      document_no: 'CGRK202612030001',
      line_no: 2,
      product_code: 'P001',
      product_name: '产品A',
      raw_length: '2.5',
      warehouse_status: 1,
      warehouse_status_name: '已发送仓库',
    }],
  },
  next_action: '请先完成或关闭下列单据的仓库作业，或将相关明细的长度原文改为带单位后重试。',
}

test('从 FastAPI detail 和 WMS data 包装中提取单位长度阻断错误', () => {
  assert.equal(extractUnitLengthGuard({ detail }), detail)
  assert.equal(extractUnitLengthGuard({ data: detail }), detail)
  assert.equal(extractUnitLengthGuard({ detail: { data: detail } }), detail)
})

test('从异步任务 error_message 的 Python repr 中提取阻断明细', () => {
  const message = `批量更新失败，落库阶段发生异常，已回滚全部数据。异常原因：409: ${JSON.stringify(detail).replace(/"/g, "'").replace(/true/g, 'True').replace(/false/g, 'False').replace(/null/g, 'None')}`
  const parsed = extractUnitLengthGuard(message)
  assert.equal(parsed?.error_code, 'UNIT_LENGTH_REFERENCE_IN_FLIGHT')
  assert.equal(parsed?.blockers?.items?.[0]?.document_no, 'CGRK202612030001')
})

test('阻断明细格式化为中文业务信息，不暴露字段参数名', () => {
  const formatted = formatUnitLengthGuard(detail)
  assert.equal(formatted.message, detail.message)
  assert.ok(formatted.details.some(line => line.includes('共 2 条在途单据引用')))
  assert.ok(formatted.details.some(line => line.includes('【采购入库单】CGRK202612030001 第2行')))
  assert.ok(formatted.details.some(line => line.includes('产品 P001 产品A')))
  assert.ok(formatted.details.some(line => line.includes('长度原文 2.5')))
  assert.ok(formatted.details.some(line => line.includes('状态 已发送仓库')))
  assert.ok(formatted.details.includes(detail.next_action))
  assert.doesNotMatch(formatted.details.join('\n'), /document_no|raw_length|warehouse_status_name/)
})

test('普通错误和无法解析的字符串不会被误判为单位长度阻断', () => {
  assert.equal(extractUnitLengthGuard({ message: '普通错误' }), null)
  assert.equal(extractUnitLengthGuard("409: {'error_code': 'OTHER'}"), null)
  assert.equal(extractUnitLengthGuard("409: {'error_code': 'UNIT_LENGTH_REFERENCE_IN_FLIGHT'"), null)
})
