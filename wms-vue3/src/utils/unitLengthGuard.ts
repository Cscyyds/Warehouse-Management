export const UNIT_LENGTH_GUARD_ERROR_CODE = 'UNIT_LENGTH_REFERENCE_IN_FLIGHT'

export interface UnitLengthBlocker {
  source_type?: string
  doc_key?: string
  document_name?: string
  document_id?: string
  document_no?: string
  item_id?: string
  line_no?: number | string | null
  product_id?: string
  product_code?: string
  product_name?: string
  raw_length?: string
  source_field?: string
  warehouse_status?: number | string
  warehouse_status_name?: string
}

export interface UnitLengthGuardError {
  error_code: typeof UNIT_LENGTH_GUARD_ERROR_CODE
  message?: string
  operation?: string
  reason?: string
  blockers?: {
    total?: number
    truncated?: boolean
    items?: UnitLengthBlocker[]
  }
  next_action?: string
  product_count?: number
}

const record = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
const text = (value: unknown): string => typeof value === 'string' ? value.trim() : ''

/** 解析后端异步任务 error_message 中 Python repr 形式的 HTTPException detail。 */
function parsePythonLiteral(input: string): unknown {
  let index = 0
  const length = input.length

  function skipWhitespace() {
    while (index < length && /\s/.test(input[index])) index++
  }

  function parseString(): string {
    const quote = input[index++]
    let result = ''
    while (index < length) {
      const char = input[index++]
      if (char === quote) return result
      if (char !== '\\') {
        result += char
        continue
      }
      if (index >= length) break
      const escaped = input[index++]
      const escapes: Record<string, string> = { n: '\n', r: '\r', t: '\t', '\\': '\\', "'": "'", '"': '"' }
      if (escaped === 'u' && /^[0-9a-fA-F]{4}/.test(input.slice(index, index + 4))) {
        result += String.fromCharCode(Number.parseInt(input.slice(index, index + 4), 16))
        index += 4
      } else {
        result += escapes[escaped] ?? escaped
      }
    }
    throw new Error('字符串未闭合')
  }

  function parseValue(): unknown {
    skipWhitespace()
    const char = input[index]
    if (char === '{') {
      index++
      const result: Record<string, unknown> = {}
      skipWhitespace()
      if (input[index] === '}') { index++; return result }
      while (index < length) {
        skipWhitespace()
        if (input[index] !== "'" && input[index] !== '"') throw new Error('对象键必须是字符串')
        const key = parseString()
        skipWhitespace()
        if (input[index++] !== ':') throw new Error('缺少冒号')
        result[key] = parseValue()
        skipWhitespace()
        if (input[index] === '}') { index++; return result }
        if (input[index++] !== ',') throw new Error('缺少逗号')
      }
      throw new Error('对象未闭合')
    }
    if (char === '[') {
      index++
      const result: unknown[] = []
      skipWhitespace()
      if (input[index] === ']') { index++; return result }
      while (index < length) {
        result.push(parseValue())
        skipWhitespace()
        if (input[index] === ']') { index++; return result }
        if (input[index++] !== ',') throw new Error('缺少逗号')
      }
      throw new Error('数组未闭合')
    }
    if (char === "'" || char === '"') return parseString()
    const rest = input.slice(index)
    for (const [literal, value] of [['True', true], ['False', false], ['None', null]] as const) {
      if (rest.startsWith(literal)) { index += literal.length; return value }
    }
    const number = rest.match(/^-?\d+(?:\.\d+)?/)
    if (number) { index += number[0].length; return Number(number[0]) }
    throw new Error('无法解析的字面量')
  }

  const result = parseValue()
  skipWhitespace()
  if (index !== length) throw new Error('存在多余内容')
  return result
}

function findGuard(value: unknown): UnitLengthGuardError | null {
  const row = record(value)
  if (!row) return null
  if (row.error_code === UNIT_LENGTH_GUARD_ERROR_CODE) return row as unknown as UnitLengthGuardError
  for (const key of ['detail', 'data']) {
    const nested = record(row[key])
    if (!nested) continue
    const direct = findGuard(nested)
    if (direct) return direct
    const nestedDetail = findGuard(nested.detail)
    if (nestedDetail) return nestedDetail
  }
  return null
}

export function extractUnitLengthGuard(raw: unknown): UnitLengthGuardError | null {
  const direct = findGuard(raw)
  if (direct) return direct
  const value = text(raw)
  if (!value) return null
  const start = value.indexOf('{')
  const end = value.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return findGuard(parsePythonLiteral(value.slice(start, end + 1)))
  } catch {
    return null
  }
}

export function formatUnitLengthGuard(error: UnitLengthGuardError): { message: string; details: string[] } {
  const message = text(error.message) || '仍有未完成单据使用该计量单位解释长度，请先处理后在途单据'
  const details: string[] = []
  const total = error.blockers?.total
  if (typeof total === 'number') {
    details.push(`共 ${total} 条在途单据引用${error.blockers?.truncated ? '，仅展示前 20 条' : ''}`)
  }
  if (typeof error.product_count === 'number') details.push(`涉及产品：${error.product_count} 个`)
  for (const item of error.blockers?.items || []) {
    const document = text(item.document_name) || '单据'
    const number = text(item.document_no) || text(item.document_id) || '-'
    const line = item.line_no == null || item.line_no === '' ? '' : ` 第${item.line_no}行`
    const product = [text(item.product_code), text(item.product_name)].filter(Boolean).join(' ') || '-'
    const rawLength = text(item.raw_length) || '-'
    const status = text(item.warehouse_status_name) || (item.warehouse_status == null ? '-' : String(item.warehouse_status))
    details.push(`【${document}】${number}${line}｜产品 ${product}｜长度原文 ${rawLength}｜状态 ${status}`)
  }
  const nextAction = text(error.next_action)
  if (nextAction) details.push(nextAction)
  return { message, details }
}
