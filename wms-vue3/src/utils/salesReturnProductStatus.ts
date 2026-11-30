/**
 * 销售退货明细「产品状态」统一规范化。
 *
 * 后端标准值：INTACT / MINOR_DAMAGE / MAJOR_DAMAGE / SCRAPPED；
 * 历史数据里还出现过 GOOD（旧枚举）以及被旧后端误存成
 * `<coroutine object get_enum_standard_value ...>` 的脏值。
 * 页面下拉和标签只认中文（完好/轻微损坏/严重损坏/报废），
 * 因此在加载/回显时统一转成中文，避免把内部编码或脏值直接展示给用户；
 * 未知值按既有默认口径回落到「完好」（表单随后提交也会把脏值纠正为标准值）。
 */
const LABELS: Record<string, string> = {
  INTACT: '完好',
  GOOD: '完好',
  NORMAL: '完好',
  MINOR_DAMAGE: '轻微损坏',
  MAJOR_DAMAGE: '严重损坏',
  SCRAPPED: '报废',
  完好: '完好',
  轻微损坏: '轻微损坏',
  严重损坏: '严重损坏',
  报废: '报废',
}

export const SALES_RETURN_PRODUCT_STATUS_LABELS = ['完好', '轻微损坏', '严重损坏', '报废'] as const

/** 单值规范化：优先识别标准值/中文值，其次接受后端展示名，最后回落到「完好」 */
export function normalizeSalesReturnProductStatus(value: unknown, label?: unknown): string {
  const raw = String(value ?? '').trim()
  const rawMatched = LABELS[raw] || LABELS[raw.toUpperCase()]
  if (rawMatched) return rawMatched
  const labelText = String(label ?? '').trim()
  return LABELS[labelText] || '完好'
}
