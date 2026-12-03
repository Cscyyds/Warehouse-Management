export function formPresetKey(type: string, presetId?: unknown): string {
  return typeof presetId === 'string' && /^[a-zA-Z0-9-]+$/.test(presetId)
    ? `presetData:${type}:${presetId}`
    : `presetData:${type}`
}

/** 每次从余额表新增均打开独立草稿，仅继承往来单位身份。 */
export function preparePartnerPrepaymentDraft(kind: 'supplier' | 'customer', row: Record<string, any>) {
  const id = String(row[`${kind}_id`] ?? '').trim()
  if (!id) return null
  const type = kind === 'supplier' ? 'prepaymentOrder' : 'precollectionOrder'
  const presetId = crypto.randomUUID()
  const item = {
    [`${kind}_id`]: id,
    [`${kind}_name`]: row[`${kind}_name`] || '',
    prepayment_amount: '', gift_amount: '0', remark: '',
  }
  sessionStorage.setItem(formPresetKey(type, presetId), JSON.stringify({ items: [item] }))
  return { path: '/common/add', query: { type, presetId } }
}
