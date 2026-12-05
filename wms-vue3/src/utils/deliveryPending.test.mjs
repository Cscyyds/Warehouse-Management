import test from 'node:test'
import assert from 'node:assert/strict'
import { deliveryPendingKey, readDeliveryPending, deliveryResultUnknown } from './deliveryPending.ts'

test('未决请求按租户、员工和任务隔离', () => {
  const keys=[deliveryPendingKey('a','u','t'),deliveryPendingKey('b','u','t'),deliveryPendingKey('a','v','t'),deliveryPendingKey('a','u','x')]
  assert.equal(new Set(keys).size,4)
  assert.throws(()=>deliveryPendingKey('','u','t'))
})
test('刷新恢复保留原请求号、版本及参数，拒绝串任务记录', () => {
  const data={delivery_task_id:'t',request_id:'r',expected_version:2,action:'DEPART',reason:'test'}
  const storage={getItem:()=>JSON.stringify(data)}
  assert.deepEqual(readDeliveryPending(storage,'key','t'),data)
  assert.throws(()=>readDeliveryPending(storage,'key','other'))
})
test('超时断网和5xx属于结果未知；已知4xx不能当成成功', () => {
  for(const status of [undefined,408,500,502,503,504]) assert.equal(deliveryResultUnknown(status?{response:{status}}:{}),true)
  for(const status of [400,401,403,404,409,422]) assert.equal(deliveryResultUnknown({response:{status}}),false)
})
test('空存储无未决请求，损坏记录不静默丢弃', () => {
  assert.equal(readDeliveryPending({getItem:()=>null},'key','t'),undefined)
  assert.throws(()=>readDeliveryPending({getItem:()=>'{broken'},'key','t'))
})
