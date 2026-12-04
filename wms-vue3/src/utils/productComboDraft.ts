export interface ProductComboDraftRow {
  component_id?: string
  component_product_id: string
  component_product_code?: string | null
  component_product_name?: string | null
  component_is_combined?: number
  num: number | string
  unit_price?: string
  remark: string
  min_sale_price?: string | null
  __isNew?: boolean
}

export interface ProductComboDraft {
  version: 1
  productId: string
  owner: string
  savedAt: number
  rows: ProductComboDraftRow[]
  needsReload?: boolean
}

function isDraftRow(value: unknown): value is ProductComboDraftRow {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<ProductComboDraftRow>
  return typeof row.component_product_id === 'string' &&
    row.component_product_id.length > 0 &&
    (typeof row.num === 'string' || typeof row.num === 'number') &&
    typeof row.remark === 'string'
}

export function parseProductComboDraft(
  raw: string | null,
  productId: string,
  owner: string,
): ProductComboDraft | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<ProductComboDraft>
    if (value.version !== 1 || value.productId !== productId || value.owner !== owner) return null
    if (!Array.isArray(value.rows) || !value.rows.every(isDraftRow)) return null
    return {
      version: 1,
      productId,
      owner,
      savedAt: Number(value.savedAt) || 0,
      rows: value.rows,
      needsReload: value.needsReload === true,
    }
  } catch {
    return null
  }
}

export function mergeProductComboDraft<T extends ProductComboDraftRow>(
  baseRows: T[],
  draft: ProductComboDraft,
  canEditUnitPrice: boolean,
): { rows: T[]; restoredCount: number } {
  const savedExisting = new Map(
    draft.rows
      .filter(row => !row.__isNew && row.component_id)
      .map(row => [String(row.component_id), row]),
  )
  let restoredCount = 0
  const rows = baseRows.map(row => {
    const saved = row.component_id ? savedExisting.get(String(row.component_id)) : undefined
    if (!saved) return row
    restoredCount += 1
    return {
      ...row,
      num: saved.num,
      ...(canEditUnitPrice && saved.unit_price !== undefined ? { unit_price: saved.unit_price } : {}),
      remark: saved.remark,
    }
  })

  const boundProductIds = new Set(baseRows.map(row => row.component_product_id))
  for (const saved of draft.rows) {
    if (!saved.__isNew || !canEditUnitPrice || boundProductIds.has(saved.component_product_id)) continue
    rows.push({ ...saved, __isNew: true } as T)
    boundProductIds.add(saved.component_product_id)
    restoredCount += 1
  }
  return { rows, restoredCount }
}
