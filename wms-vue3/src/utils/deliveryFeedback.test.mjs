import test from 'node:test'
import assert from 'node:assert/strict'
import { deliveryCompletionIssue, deliveryFailureMessage } from './deliveryFeedback.ts'

test('空装货明细阻止完成装车并说明下一步', () => {
  assert.match(deliveryCompletionIssue('COMPLETE_LOADING',[]), /尚未添加销售订单.*追加订单/)
})
test('待确认订单给出数量，全部确认后通过前置检查', () => {
  assert.match(deliveryCompletionIssue('COMPLETE_LOADING',[{load_status:'CONFIRMED'},{load_status:'WAIT_CONFIRM'}]), /还有 1 张/)
  assert.equal(deliveryCompletionIssue('COMPLETE_LOADING',[{load_status:'CONFIRMED'}]),'')
  assert.equal(deliveryCompletionIssue('START_LOADING',[]),'')
})
test('读取 WMS data.message 业务原因，而非外层通用失败', () => {
  assert.equal(deliveryFailureMessage({response:{status:409,data:{message:'操作失败',data:{message:'销售订单资料已变化，请重新核对'}}}}),'销售订单资料已变化，请重新核对')
})
test('兼容 FastAPI detail 和 WMS data 字符串', () => {
  for(const data of [{detail:'请先确认装车'},{message:'操作失败',data:'请先确认装车'}]) {
    assert.equal(deliveryFailureMessage({response:{status:409,data}}),'请先确认装车')
  }
})
test('业务错误中的请求号和 UUID 不进入用户提示', () => {
  for(const message of ['请求号已用于其他操作','request_id=internal','19019273-9fd6-4494-b26e-bce61d6b5125']) {
    const result=deliveryFailureMessage({response:{status:409,data:{detail:message}}})
    assert.equal(result,'操作信息已变化，请刷新任务后重新核对。')
  }
})
test('服务异常以业务语言提示，不暴露堆栈或 HTTP 诊断', () => {
  for(const data of [{detail:'Traceback (most recent call last): secret'},{message:'Status code\n503 Service Unavailable'}]) {
    assert.equal(deliveryFailureMessage({response:{status:503,data}}),'服务暂时不可用，请稍后重试。')
  }
})
