import { test } from 'node:test'
import assert from 'node:assert/strict'
import { organizationChanges, organizationForm, organizationFieldErrors } from './organizationForm.ts'
import { selfExternalCodeChange } from './selfProfile.ts'

const original = {
  org_code: 'org_test', org_name: '仓库', org_type: 'DEPARTMENT', parent_id: 'parent',
  org_full_name: '仓储部', leader_name: '张三', contact_address: '地址', email: 'a@example.com',
  post_code: '100000', remark: '原备注', status: 1, sort_no: 10,
}

test('仅修改备注，保留其余已加载资料，未知字段不进入请求', () => {
  assert.deepEqual(organizationChanges('org_test', { ...original, remark: ' 新备注 ', company_id: 'bad' }, original),
    { org_id: 'org_test', remark: '新备注' })
})

test('六个可清空资料传空串，序列化保留空值并省略 undefined/null', () => {
  for (const field of ['org_full_name', 'leader_name', 'contact_address', 'email', 'post_code', 'remark']) {
    const changes = organizationChanges('org_test', { ...original, [field]: '   ' }, original)
    const form = organizationForm({ ...changes, omitted: undefined, absent: null })
    assert.equal(form.get(field), '')
    assert.equal(form.has('omitted'), false)
    assert.equal(form.has('absent'), false)
    assert.equal(form.size, 2)
  }
})

test('停用与排序为零保留，清空上级明确提交0', () => {
  const changes = organizationChanges('org_test', { ...original, status: 0, sort_no: 0, parent_id: '' }, original)
  assert.deepEqual(changes, { org_id: 'org_test', parent_id: '0', sort_no: 0, status: 0 })
  assert.equal(organizationForm(changes).get('status'), '0')
  assert.deepEqual(organizationChanges('org_test', { ...original, parent_id: undefined }, original),
    { org_id: 'org_test', parent_id: '0' })
})

test('未加载字段不因表单默认值被覆盖，缺少或串号详情阻止提交', () => {
  const partial = { org_code: 'org_test', remark: 'old' }
  assert.deepEqual(organizationChanges('org_test', { email: '', status: 1, sort_no: 0, remark: 'new' }, partial),
    { org_id: 'org_test', remark: 'new' })
  assert.throws(() => organizationChanges('other', original, original), /详情/)
  assert.throws(() => organizationChanges('org_test', original, {}), /详情/)
})

test('null资料与空控件等价、排序空值不更新、无变化只返回编码', () => {
  assert.deepEqual(organizationChanges('org_test', { ...original, sort_no: null }, original), { org_id: 'org_test' })
  const blank = { ...original, email: null, parent_id: '0' }
  assert.deepEqual(organizationChanges('org_test', { ...blank, email: ' ', parent_id: null }, blank), { org_id: 'org_test' })
})

test('简称、类型、状态不采用资料清空规则', () => {
  for (const field of ['org_name', 'org_type', 'status']) {
    assert.throws(() => organizationChanges('org_test', { ...original, [field]: '' }, original), /不能为空/)
  }
})

test('组织422按loc末项定位，不依赖msg语言，忽略非字段错误', () => {
  assert.deepEqual(organizationFieldErrors({ data: [
    { loc: ['body', 'email'], msg: '邮箱格式不正确' },
    { loc: ['form', 'sort_no'], msg: '排序号必须为整数' },
    { loc: ['body', '__proto__'], msg: 'invalid' },
  ] }), { email: '邮箱格式不正确', sort_no: '排序号必须为整数' })
  assert.deepEqual(organizationFieldErrors({ data: '组织重复' }), {})
})

test('本人员工代号仅在变化时提交，去空格，限制64字符', () => {
  assert.equal(selfExternalCodeChange('  E001 ', 'E001'), undefined)
  assert.equal(selfExternalCodeChange(' E002 ', 'E001'), 'E002')
  assert.equal(selfExternalCodeChange(' ', ''), undefined)
  assert.throws(() => selfExternalCodeChange(' ', 'E001'), /不能为空/)
  assert.throws(() => selfExternalCodeChange('X'.repeat(65), ''), /64/)
})
