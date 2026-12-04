import { serverErrorStatus } from './serverErrorDisplay.ts'
import { normalizeApiError } from './apiError.ts'

/** Only these user-facing values may reach the dialog or clipboard. */
export interface ErrorDialogOptions {
  title?: string
  fields?: string[]
  details?: string[]
  detailLimit?: number
  statusCode?: number
}

export interface ErrorDialogContent {
  title: string
  reason: string
  fields: string[]
  details: string[]
}

const LIMIT = 5
const text = (value: unknown): string => typeof value === 'string' ? value.trim() : ''
const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const lines = (value: string): string[] => value.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
const strings = (value: unknown): string[] => Array.isArray(value) ? value.flatMap(item => lines(text(item))) : []

/** Strip technical wrappers, preserving business identifiers, numbers and units in the hint. */
function userHint(value: string): string {
  let result = value.trim()
  // Prefixes can be chained: body.items[0].amount: Value error, 中文提示.
  const prefix = /^(?:[A-Za-z_][\w.[\]-]*\s*[:：]\s*|(?:Value error|Validation error|Type error|Assertion failed|Error|Exception)\s*[,，:：]\s*)/i
  while (prefix.test(result)) {
    if (/^[A-Z][A-Z0-9-]*\d[A-Z0-9-]*\s*[:：]/.test(result)) break
    result = result.replace(prefix, '').trim()
  }
  return /[\u3400-\u9fff]/.test(result) ? result : ''
}
const userHints = (values: string[]): string[] => [...new Set(values.map(userHint).filter(Boolean))]

export function buildErrorDialogContent(input: unknown, options: ErrorDialogOptions = {}): ErrorDialogContent {
  const source = record(input)
  // Do not stringify response/config/stack or arbitrary objects.
  const message = text(input) || text(source.reason)
    || (source.data != null ? normalizeApiError(source).message : '') || text(source.message) || text(source.detail)
  const messages = lines(message)
  const details = strings(options.details).length ? strings(options.details) : strings(source.validationErrors)
  if (Array.isArray(input)) {
    for (const item of input) {
      const row = record(item)
      const reason = text(item) || text(row.reason) || text(row.msg)
      const field = text(row.field_label) || text(row.field)
        || (Array.isArray(row.loc) ? row.loc.filter(part => typeof part === 'string' && part !== 'body').join('.') : '')
      if (reason) details.push(field ? `${field}：${reason}` : reason)
    }
  }
  const status = options.statusCode ?? source.statusCode ?? record(source.response).status
  const diagnosticText = [text(options.title), message, ...details, ...strings(options.fields), ...strings(source.blockedFields)].join('\n')
  const summary = serverErrorStatus(diagnosticText, typeof status === 'number' ? status : undefined)
  if (summary) return { title: '服务异常', reason: `服务暂时不可用（状态码 ${summary.slice(0, 3)}），请稍后重试`, fields: [], details: [] }
  const detailLimit = Math.max(1, Math.min(25, options.detailLimit ?? LIMIT))
  return {
    title: userHint(text(options.title)) || '操作失败',
    reason: userHint(messages[0] || '') || (userHints([...details, ...messages.slice(1)]).length ? '请检查以下错误信息' : '操作未完成，请稍后重试'),
    fields: userHints(options.fields ? strings(options.fields) : strings(source.blockedFields)).slice(0, LIMIT),
    details: userHints([...details, ...messages.slice(1)]).slice(0, detailLimit),
  }
}

export function errorDialogCopyText(content: ErrorDialogContent): string {
  return [content.title, content.reason, content.fields.length ? `字段：${content.fields.join('、')}` : '', ...content.details]
    .filter(Boolean).join('\n')
}
