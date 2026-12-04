export interface TokenCount {
  count: number
  mode: 'tokenizer' | 'conservative_estimate'
  model?: string
  fingerprint?: string
  limit?: number
}
export interface ParentSummary {
  id: string
  title: string
  unit: string
  content_type: string
  origin: Record<string, unknown>
  text_chars: number
  text_tokens: TokenCount
  child_ids: string[]
  source_hash: string
}
export interface ParentDetail extends ParentSummary {
  text: string
  text_offset: number
  text_complete: boolean
  offset_unit: 'unicode_codepoints'
  children: { id: string; parent_start: number; parent_end: number; order: number }[]
}
export interface EvidencePassage {
  kind: 'match' | 'context'
  text: string
  parent_start?: number
  parent_end?: number
  source_spans?: Record<string, unknown>[]
}
export function highlightText(text: string, offset: number, ranges: { start: number; end: number }[]) {
  const chars = Array.from(text)
  const covered = ranges.map(range => ({
    start: Math.max(0, range.start - offset),
    end: Math.min(chars.length, range.end - offset),
  })).filter(range => range.start < range.end).sort((a, b) => a.start - b.start)
  const merged: typeof covered = []
  for (const range of covered) {
    const last = merged[merged.length - 1]
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end)
    else merged.push({ ...range })
  }
  const result: { text: string; highlighted: boolean }[] = []
  let cursor = 0
  for (const range of merged) {
    if (cursor < range.start) result.push({ text: chars.slice(cursor, range.start).join(''), highlighted: false })
    result.push({ text: chars.slice(range.start, range.end).join(''), highlighted: true })
    cursor = range.end
  }
  if (cursor < chars.length) result.push({ text: chars.slice(cursor).join(''), highlighted: false })
  return result
}
export function tokenSummary(chunks: { text: string; index?: string; embedding_tokens?: TokenCount }[]) {
  return {
    count: chunks.reduce((sum, chunk) => sum + (chunk.embedding_tokens?.count ?? new TextEncoder().encode((chunk.index || '') + '\n' + chunk.text).length), 0),
    estimated: chunks.some(chunk => chunk.embedding_tokens?.mode !== 'tokenizer'),
  }
}
export function usablePrepared(result: { preview_valid?: boolean; hierarchy_version?: string }) {
  return result.preview_valid === true && Boolean(result.hierarchy_version)
}
export function sourceLocation(origin: Record<string, unknown> = {}) {
  const pages = Array.isArray(origin.pages) ? origin.pages.filter(page => typeof page === 'number') : []
  return [
    pages.length ? `第 ${pages.join('、')} 页` : origin.page ? `第 ${origin.page} 页` : '',
    origin.sheet ? `工作表 ${origin.sheet}${origin.row ? ` · 第 ${origin.row} 行` : ''}` : '',
    Array.isArray(origin.heading_path) ? origin.heading_path.join(' › ') : '',
    origin.clause ? String(origin.clause) : '',
  ].filter(Boolean).join(' · ')
}
