/** 组织更新遵循「省略保留、资料传空清空」；只比较详情实际加载过的字段。 */
const textFields = ['org_name', 'org_type', 'parent_id', 'org_full_name', 'leader_name', 'contact_address', 'email', 'post_code', 'remark'] as const
const numericFields = ['sort_no', 'status'] as const
const clearableFields = new Set<string>(['org_full_name', 'leader_name', 'contact_address', 'email', 'post_code', 'remark'])

export function organizationForm(data: Record<string, unknown>): URLSearchParams {
  const form = new URLSearchParams()
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined && value !== null) form.set(key, String(value))
  }
  return form
}

function normalizedValue(key: string, value: unknown): string | number | undefined {
  if (key === 'sort_no' || key === 'status') {
    if (value === undefined || value === null || String(value).trim() === '') return undefined
    return Number(value)
  }
  const text = String(value ?? '').trim()
  if (key === 'parent_id') return text || '0'
  return text
}

export function organizationChanges(orgId: string, draft: Record<string, unknown>, original: Record<string, unknown>): Record<string, string | number> {
  if (!orgId || original.org_code !== orgId) throw new Error('机构详情与当前页面不一致，请重新打开编辑页')
  const changes: Record<string, string | number> = { org_id: orgId }
  for (const key of [...textFields, ...numericFields]) {
    if (!Object.hasOwn(original, key) || !Object.hasOwn(draft, key)) continue
    // el-tree-select 点击清除会写入 undefined；已加载的父级被清除应更新为顶级。
    if (draft[key] === undefined && key !== 'parent_id') continue
    const next = normalizedValue(key, draft[key])
    if (key === 'sort_no' && next === undefined) continue
    if (next === normalizedValue(key, original[key])) continue
    if (next === undefined || (next === '' && !clearableFields.has(key))) throw new Error('机构简称、类型、上级机构和状态不能为空')
    changes[key] = next
  }
  return changes
}

/** 使用 loc 最后一项定位字段，不依赖中文或英文错误文案。 */
export function organizationFieldErrors(body: unknown): Record<string, string> {
  if (!body || typeof body !== 'object' || !('data' in body) || !Array.isArray(body.data)) return {}
  const fields = new Set<string>(['org_id', ...textFields, ...numericFields])
  const errors: Record<string, string> = {}
  for (const error of body.data) {
    if (!error || !Array.isArray(error.loc) || typeof error.msg !== 'string') continue
    const key = String(error.loc.at(-1))
    if (fields.has(key) && !errors[key]) errors[key] = error.msg
  }
  return errors
}
