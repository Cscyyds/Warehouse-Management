import test from 'node:test'
import assert from 'node:assert/strict'
import { highlightText, tokenSummary, usablePrepared } from './hierarchy.ts'

test('highlight offsets count Unicode code points and preserve all source text', () => {
  const source = '前😀中<原文>后'
  const parts = highlightText(source, 4, [{ start: 5, end: 8 }, { start: 7, end: 10 }])
  assert.equal(parts.map(part => part.text).join(''), source)
  assert.equal(parts.filter(part => part.highlighted).map(part => part.text).join(''), '😀中<原文')
})
test('paged highlights clip to the visible source range without HTML interpretation', () => {
  assert.deepEqual(highlightText('<script>原文</script>', 100, [{ start: 95, end: 108 }]), [
    { text: '<script>', highlighted: true }, { text: '原文</script>', highlighted: false },
  ])
})
test('server token counts take precedence and estimates stay labelled', () => {
  assert.deepEqual(tokenSummary([{ text: '正文', index: '', embedding_tokens: { count: 8, mode: 'tokenizer' } }]), { count: 8, estimated: false })
  const estimated = tokenSummary([{ text: '正文', embedding_tokens: { count: 18, mode: 'conservative_estimate' } }])
  assert.deepEqual(estimated, { count: 18, estimated: true })
})
test('only current prepared snapshots can be confirmed', () => {
  assert.equal(usablePrepared({ preview_valid: true, hierarchy_version: 'typed-hierarchy-v1' }), true)
  assert.equal(usablePrepared({ preview_valid: false, hierarchy_version: 'typed-hierarchy-v1' }), false)
  assert.equal(usablePrepared({}), false)
})
