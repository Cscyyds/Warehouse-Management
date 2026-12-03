import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildErrorDialogContent, errorDialogCopyText } from './errorDialogModel.ts'
import { normalizeApiError } from './apiError.ts'

test('接口data原因在窗口明细中展示，直接传错误体和拦截器传文案均有效', () => {
  const raw = { success: false, message: '变更采购状态失败', data: '订单已是已采购状态，无需重复变更' }
  for (const input of [raw, normalizeApiError(raw).message]) {
    const content = buildErrorDialogContent(input)
    assert.equal(content.reason, raw.message)
    assert.deepEqual(content.details, [raw.data])
  }
  const content = buildErrorDialogContent({ success: false, message: '更新失败', data: 'Traceback (most recent call last):\nPRIVATE_STACK' })
  assert.equal(content.title, '服务异常')
  assert.equal(content.reason, '服务暂时不可用（状态码 500），请稍后重试')
  assert.deepEqual(content.details, [])
})

test('dialog and clipboard use only approved error values, with at most five details', () => {
  const content = buildErrorDialogContent({
    message: '保存失败', blockedFields: ['采购价格'],
    validationErrors: Array.from({ length: 8 }, (_, i) => `原因${i + 1}`),
    stack: 'SECRET_STACK', config: { headers: { Authorization: 'SECRET_TOKEN' } },
    response: { data: { private: 'SECRET_DATA' } },
  })
  assert.equal(content.details.length, 5)
  assert.deepEqual(content.fields, ['采购价格'])
  const copied = errorDialogCopyText(content)
  assert.match(copied, /采购价格/)
  assert.doesNotMatch(copied, /SECRET|原因6|原因7|原因8/)
})

test('plain text and structured validation errors remain readable without object serialization', () => {
  const content = buildErrorDialogContent('<img src=x onerror=alert(1)>\n下一行')
  assert.equal(content.reason, '请检查以下错误信息')
  assert.deepEqual(content.details, ['下一行'])
  const validation = buildErrorDialogContent([{ loc: ['body', 'quantity'], msg: '数量不能为空', input: 'SECRET' }])
  assert.deepEqual(validation.details, ['数量不能为空'])
  assert.doesNotMatch(errorDialogCopyText(validation), /SECRET/)
  assert.equal(buildErrorDialogContent({ config: 'SECRET' }).reason, '操作未完成，请稍后重试')
})

test('单位长度阻断可展示并复制超过默认五条的 blockers 明细', () => {
  const details = Array.from({ length: 20 }, (_, index) => `【采购入库单】CGRK${index + 1}｜产品 P001｜长度原文 2.5`)
  const content = buildErrorDialogContent('仍有未完成单据使用该计量单位解释长度', { details, detailLimit: 25 })
  assert.equal(content.reason, '仍有未完成单据使用该计量单位解释长度')
  assert.equal(content.details.length, 20)
  assert.match(errorDialogCopyText(content), /CGRK20/)
})

test('服务器 Traceback 只展示和复制状态码，不保留诊断明细或字段', () => {
  const expected = { title: '服务异常', reason: '服务暂时不可用（状态码 500），请稍后重试', fields: [], details: [] }
  const traceback = 'Traceback (most recent call last):\n  File "private/server.py", line 12\nDatabaseError: PRIVATE_DATA'
  assert.deepEqual(buildErrorDialogContent(traceback), expected)
  const content = buildErrorDialogContent('请求失败', { statusCode: 500, details: [traceback], fields: ['PRIVATE_FIELD'] })
  assert.deepEqual(content, expected)
  assert.equal(errorDialogCopyText(content), '服务异常\n服务暂时不可用（状态码 500），请稍后重试')
  assert.deepEqual(buildErrorDialogContent('请求失败', { details: [traceback] }), expected)
  assert.deepEqual(buildErrorDialogContent('Internal Server Error'), expected)
})

test('使用实际服务器状态码，普通业务错误仍保留原有原因和字段', () => {
  assert.equal(buildErrorDialogContent({ message: '网关错误', response: { status: 503 } }).reason, '服务暂时不可用（状态码 503），请稍后重试')
  const content = buildErrorDialogContent('无权修改', { statusCode: 403, fields: ['采购价格'] })
  assert.equal(content.title, '操作失败')
  assert.equal(content.reason, '无权修改')
  assert.deepEqual(content.fields, ['采购价格'])
})


test('统一清理接口 message/data 和直接传入的技术前缀', () => {
  const raw = { message: 'Validation error, 新增采购订单主单失败，参数校验失败', data: [
    { loc: ['body', 'use_prepayment_amount'], msg: 'Value error, 使用预存款金额必须为非负数字' },
    { loc: ['body', 'weight'], msg: 'Value error, 重量不能超过 10.5 kg，数量至少 2 件' },
  ] }
  for (const input of [raw, normalizeApiError(raw).message]) {
    const content = buildErrorDialogContent(input)
    assert.equal(content.reason, '新增采购订单主单失败，参数校验失败')
    assert.deepEqual(content.details, ['使用预存款金额必须为非负数字', '重量不能超过 10.5 kg，数量至少 2 件'])
  }
  assert.deepEqual(buildErrorDialogContent('保存失败', { details: ['body.items[0].sku: Value error, 产品 SKU ABC-123 库存不足 3 件', 'Invalid input'] }).details,
    ['产品 SKU ABC-123 库存不足 3 件'])
  assert.equal(buildErrorDialogContent('Invalid input').reason, '操作未完成，请稍后重试')
})
