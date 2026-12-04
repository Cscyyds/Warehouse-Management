<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { Chunk } from './processing'
import type { ParentSummary } from './hierarchy'
import { tokenSummary, sourceLocation } from './hierarchy'
import ParentContent from './ParentContent.vue'
import ProductInventory from './ProductInventory.vue'
import type { ProductRecord, ProductReport } from './pipelineApi'

const props = defineProps<{ chunks: Chunk[]; products?: ProductRecord[]; productReport?: ProductReport | null; actual: boolean; prepared?: boolean; parents?: ParentSummary[]; documentId?: string; jobId?: string }>()
const view = ref<'fragments' | 'parents'>('fragments'), selectedParent = ref(''), selectedChild = ref('')
const parents = computed(() => props.parents || [])
const parentMatches = computed(() => { const query = keyword.value.trim().toLowerCase(); return parents.value.filter(parent => !query || `${parent.title} ${sourceLocation(parent.origin)}`.toLowerCase().includes(query)) })
const unitNames: Record<string, string> = { product: '完整产品', qa: '完整问答', steps: '操作任务', clause: '完整条款', table: '产品记录', prose: '章节正文', code: '代码', image: '图片说明' }
watch(parents, next => { if (!next.some(parent => parent.id === selectedParent.value)) selectedParent.value = next[0]?.id || '' }, { immediate: true })
function showParent(chunk: Chunk) { if (!chunk.parent_id) return; keyword.value = ''; selectedParent.value = chunk.parent_id; selectedChild.value = chunk.id; view.value = 'parents' }
const keyword = ref(''), showIndex = ref(Boolean(props.prepared)), visibleLimit = ref(40)
const hovered = ref(-1), flashed = ref(-1), chartEl = ref<HTMLElement | null>(null)
const chartWidth = ref(760), chartStarted = ref(false)
const CHART_HEIGHT = 172, LEFT = 43, RIGHT = 14, TOP = 12, BOTTOM = 27, REFERENCE = 500
const visibleBars = computed(() => props.chunks.slice(0, 120))
const lengths = computed(() => props.chunks.map(chunk => chunk.text.length))
const avg = computed(() => lengths.value.length ? Math.round(lengths.value.reduce((sum, n) => sum + n, 0) / lengths.value.length) : 0)
const max = computed(() => lengths.value.length ? Math.max(...lengths.value) : 0)
const estimateTokens = (text: string) => {
  const cjk = (text.match(/[一-鿿]/g) || []).length
  return Math.ceil(cjk * .7 + (text.length - cjk) / 4)
}
const tokens = computed(() => tokenSummary(props.chunks))
const tokenValue = (chunk: Chunk) => chunk.embedding_tokens?.count ?? estimateTokens(chunk.text)
const tokenPrefix = (chunk: Chunk) => chunk.embedding_tokens?.mode === 'tokenizer' ? '' : '约 '
const filtered = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  return query ? props.chunks.filter(chunk => `${chunk.text} ${chunk.index}`.toLowerCase().includes(query)) : props.chunks
})
const shown = computed(() => filtered.value.slice(0, visibleLimit.value))
const plotWidth = computed(() => Math.max(180, chartWidth.value - LEFT - RIGHT))
const plotHeight = CHART_HEIGHT - TOP - BOTTOM
const scaleMax = computed(() => Math.max(600, Math.ceil(Math.max(max.value, REFERENCE) * 1.12 / 200) * 200))
const y = (value: number) => TOP + plotHeight * (1 - value / scaleMax.value)
const bars = computed(() => {
  const slot = plotWidth.value / Math.max(visibleBars.value.length, 1)
  return visibleBars.value.map((chunk, index) => ({
    x: LEFT + index * slot + Math.min(2, slot * .14),
    width: Math.max(1, slot - Math.min(3, slot * .28)),
    y: y(chunk.text.length), height: Math.max(1, y(0) - y(chunk.text.length)),
    slot, chunk, index,
  }))
})
const ticks = computed(() => Array.from({ length: Math.floor(scaleMax.value / 200) + 1 }, (_, i) => i * 200))
const tooltip = computed(() => {
  const bar = bars.value[hovered.value]
  if (!bar) return null
  return { bar, left: Math.min(Math.max(bar.x + bar.width / 2, 95), chartWidth.value - 95), top: Math.max(4, bar.y - 7) }
})
const labelEvery = computed(() => Math.max(1, Math.ceil(visibleBars.value.length / Math.max(4, Math.floor(plotWidth.value / 50)))))

let observer: ResizeObserver | null = null
let visibilityObserver: IntersectionObserver | null = null
let barAnimations: Animation[] = []
let chartRun = 0
async function prepareBarEntrance() {
  const run = ++chartRun
  visibilityObserver?.disconnect()
  barAnimations.forEach(animation => animation.cancel())
  barAnimations = []; chartStarted.value = false
  await nextTick()
  const el = chartEl.value
  if (!el || run !== chartRun) return
  visibilityObserver = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return
    visibilityObserver?.disconnect()
    // The chart may mount while its parent drawer is still sliding into view.
    const opening = el.closest('dialog')?.getAnimations().filter(animation =>
      'animationName' in animation && String(animation.animationName).includes('viewer-slide-in')) || []
    void Promise.allSettled(opening.map(animation => animation.finished)).then(() => {
      if (run !== chartRun || !el.isConnected) return
      const columns = el.querySelectorAll<SVGRectElement>('.inspect-bars rect')
      const stagger = Math.min(65, 900 / Math.max(1, columns.length - 1))
      barAnimations = Array.from(columns, (column, index) => column.animate([
        { transform: 'scaleY(0)' }, { transform: 'scaleY(1)' },
      ], { duration: 600, delay: index * stagger, easing: 'cubic-bezier(.3,0,.3,1)', fill: 'both' }))
      chartStarted.value = true
    })
  }, { threshold: .25 })
  visibilityObserver.observe(el)
}

watch(chartEl, (el, old) => {
  if (old) observer?.unobserve(old)
  if (!el) return
  observer ||= new ResizeObserver(entries => { chartWidth.value = Math.max(270, Math.floor(entries[0]?.contentRect.width || 760)) })
  observer.observe(el)
  void prepareBarEntrance()
})
watch(keyword, () => { visibleLimit.value = 40 })
watch(() => props.chunks, () => { hovered.value = -1; visibleLimit.value = 40; keyword.value = ''; void prepareBarEntrance() })
onBeforeUnmount(() => { ++chartRun; observer?.disconnect(); visibilityObserver?.disconnect(); barAnimations.forEach(animation => animation.cancel()) })

function originLabel(chunk: Chunk) {
  const origin = chunk.origin || {}
  const path = Array.isArray(origin.heading_path) ? origin.heading_path.join(' › ') : ''
  return path || (origin.page ? `第 ${origin.page} 页` : origin.sheet ? `工作表 ${origin.sheet}` : '')
}
async function jumpTo(index: number) {
  keyword.value = ''
  visibleLimit.value = Math.max(visibleLimit.value, index + 1)
  await nextTick()
  document.getElementById(`dp-full-chunk-${index}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  flashed.value = index
  window.setTimeout(() => { if (flashed.value === index) flashed.value = -1 }, 1700)
}
</script>

<template>
  <section class="inspect">
    <div class="inspect-head"><div><span class="inspect-overline">CHUNK INSPECTION</span><h2>{{ prepared ? '待入库的完整分块与索引' : actual ? '已入库的实际分块' : '原始解析的基础分块' }}</h2></div><span class="inspect-mode">{{ prepared ? '待确认入库' : actual ? '实际结果' : '基础预览' }}</span></div>
    <p v-if="prepared" class="inspect-note">摘要、图片增强及索引均已按所选项生成。确认入库将直接使用这份结果；此阶段尚未写入向量库。</p>
    <p v-if="!actual" class="inspect-note">这里仅核对原始解析与基础切片。请返回第三步生成完整待入库结果后，再检查最终正文和增强索引。</p>
    <div v-if="parents.length" class="inspect-views" role="tablist" aria-label="内容查看方式"><button type="button" role="tab" :aria-selected="view === 'fragments'" :class="{ active: view === 'fragments' }" @click="view = 'fragments'; keyword = ''">检索片段 {{ chunks.length }}</button><button type="button" role="tab" :aria-selected="view === 'parents'" :class="{ active: view === 'parents' }" @click="view = 'parents'; keyword = ''">完整内容 {{ parents.length }}</button></div>
    <p v-else-if="actual" class="inspect-note">这是历史入库结果。重新生成待入库预览后，可查看完整内容与检索片段之间的关系。</p>
    <div class="inspect-stats">
      <div><span>完整内容</span><strong>{{ parents.length || '—' }}<small>组</small></strong></div><div><span>检索片段</span><strong>{{ chunks.length }}</strong></div>
      <div><span>平均长度</span><strong>{{ avg }}<small>字</small></strong></div>
      <div><span>输入 Token{{ tokens.estimated ? '（保守估算）' : '' }}</span><strong>{{ tokens.count.toLocaleString() }}</strong></div>
    </div>
    <ProductInventory v-if="products?.length" :products="products" :report="productReport" :document-id="documentId" @open-parent="id => { selectedParent = id; selectedChild = ''; view = 'parents' }" />
    <template v-if="view === 'fragments'">
    <div v-if="chunks.length > 1" class="inspect-chart-card">
      <div class="inspect-chart-title"><strong>分块长度（字）</strong><span>每根柱子对应一个分块；悬停看明细，点击定位</span></div>
      <div ref="chartEl" class="inspect-chart" @mouseleave="hovered = -1">
        <svg :width="chartWidth" :height="CHART_HEIGHT" role="group" :aria-label="`${chunks.length} 个分块，平均 ${avg} 字，点击柱子定位到分块`">
          <g class="inspect-grid"><template v-for="tick in ticks" :key="tick"><line :x1="LEFT" :x2="chartWidth - RIGHT" :y1="y(tick)" :y2="y(tick)" /><text :x="LEFT - 8" :y="y(tick) + 4" text-anchor="end">{{ tick }}</text></template></g>
          <g class="inspect-bars" :class="{ 'rise-pending': !chartStarted }"><rect v-for="bar in bars" :key="bar.index" :x="bar.x" :y="bar.y" :width="bar.width" :height="bar.height" :style="{ transformOrigin: `0px ${y(0)}px`, transformBox: 'view-box' }" rx="3" :class="{ dim: hovered >= 0 && hovered !== bar.index, active: hovered === bar.index }" /></g>
          <g class="inspect-axis"><text v-for="bar in bars.filter((item, index) => index === 0 || index === bars.length - 1 || (index + 1) % labelEvery === 0)" :key="bar.index" :x="bar.x + bar.width / 2" :y="CHART_HEIGHT - 5" text-anchor="middle">#{{ bar.index + 1 }}</text></g>
          <g class="inspect-hit"><rect v-for="bar in bars" :key="bar.index" :x="bar.x - 1" y="0" :width="bar.slot" :height="CHART_HEIGHT - BOTTOM" role="button" tabindex="0" :aria-label="`定位第 ${bar.index + 1} 块，${bar.chunk.text.length} 字`" @pointerenter="hovered = bar.index" @pointerdown="hovered = bar.index" @focus="hovered = bar.index" @blur="hovered = -1" @click="jumpTo(bar.index)" @keydown.enter="jumpTo(bar.index)" @keydown.space.prevent="jumpTo(bar.index)" /></g>
        </svg>
        <div v-if="tooltip" class="inspect-tip" :style="{ left: `${tooltip.left}px`, top: `${tooltip.top}px` }"><strong>#{{ tooltip.bar.index + 1 }} · {{ tooltip.bar.chunk.text.length }} 字</strong><span>{{ tokenPrefix(tooltip.bar.chunk) }}{{ tokenValue(tooltip.bar.chunk) }} 输入 tokens</span><span v-if="originLabel(tooltip.bar.chunk)" class="inspect-tip-path">{{ originLabel(tooltip.bar.chunk) }}</span></div>
      </div>
      <p v-if="chunks.length > 120" class="inspect-chart-note">图表展示前 120 块；下面的搜索覆盖全部 {{ chunks.length }} 块。</p>
    </div>
    <div class="inspect-tools"><input v-model="keyword" type="search" placeholder="在分块中查找文字" aria-label="搜索分块正文或索引" /><label><input v-model="showIndex" type="checkbox" /> 显示索引内容</label><span>{{ keyword ? `匹配 ${filtered.length} / ${chunks.length}` : `共 ${chunks.length} 块` }}</span></div>
    <ol v-if="shown.length" class="inspect-list"><li v-for="(chunk, index) in shown" :id="`dp-full-chunk-${index}`" :key="chunk.id" class="inspect-chunk" :class="{ flash: flashed === index }"><div class="inspect-chunk-head"><strong>#{{ index + 1 }}</strong><span class="inspect-path" :title="originLabel(chunk)">{{ originLabel(chunk) }}</span><small>{{ chunk.text.length }} 字 · {{ tokenPrefix(chunk) }}{{ tokenValue(chunk) }} 输入 tokens</small><button v-if="chunk.parent_id && documentId && parents.length" type="button" class="inspect-parent-link" @click="showParent(chunk)">查看完整内容 ↗</button></div><p>{{ chunk.text }}</p><div v-if="showIndex && chunk.index" class="inspect-index"><span>索引内容 · {{ chunk.index.length }} 字</span><p>{{ chunk.index }}</p></div></li></ol>
    <p v-else class="inspect-empty">{{ keyword ? '没有匹配的分块' : '当前没有可预览的分块' }}</p>
    <button v-if="filtered.length > visibleLimit" type="button" class="inspect-more" @click="visibleLimit += 40">再显示 {{ Math.min(40, filtered.length - visibleLimit) }} 块（剩余 {{ filtered.length - visibleLimit }}）</button>
    </template>
    <div v-else class="inspect-parent-grid">
      <aside class="inspect-parent-list"><input v-model="keyword" type="search" placeholder="查找问答、章节或条款" aria-label="按标题和来源查找完整内容" /><button v-for="parent in parentMatches.slice(0, visibleLimit)" :key="parent.id" type="button" :class="{ active: selectedParent === parent.id }" @click="selectedParent = parent.id; selectedChild = ''"><small>{{ unitNames[parent.unit] || '完整内容' }} · {{ parent.child_ids.length }} 个片段</small><strong>{{ parent.title }}</strong><span>{{ sourceLocation(parent.origin) }}</span></button><p v-if="!parentMatches.length" class="inspect-note">没有匹配的标题或来源</p><button v-if="parentMatches.length > visibleLimit" type="button" @click="visibleLimit += 40">显示更多完整内容</button></aside>
      <ParentContent v-if="selectedParent && documentId" :key="selectedParent + (jobId || 'base')" :document-id="documentId" :parent-id="selectedParent" :job-id="jobId" :child-id="selectedChild" />
    </div>
  </section>
</template>

<style scoped>
.inspect{min-width:0}.inspect-head{display:flex;justify-content:space-between;align-items:center;gap:12px}.inspect-overline{font-size:11px;color:var(--dp-red);letter-spacing:1.3px}.inspect-head h2{font-size:18px;margin:2px 0}.inspect-mode{font-size:12px;color:var(--dp-red);background:var(--dp-red-soft);padding:2px 9px;border-radius:20px;white-space:nowrap}.inspect-note,.inspect-chart-note{color:var(--dp-muted);font-size:12px;line-height:1.7;margin:10px 0}.inspect-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:15px 0}.inspect-stats>div{background:var(--dp-bg);border:1px solid var(--dp-line);border-radius:8px;padding:10px 13px}.inspect-stats span{display:block;font-size:12px;color:var(--dp-muted)}.inspect-stats strong{display:block;font-size:22px;line-height:1.4}.inspect-stats small{font-size:12px;color:var(--dp-muted);font-weight:400}.inspect-chart-card{border:1px solid var(--dp-line);border-radius:9px;padding:14px 14px 6px;margin-bottom:15px}.inspect-chart-title{display:flex;align-items:baseline;gap:13px;font-size:13px}.inspect-chart-title span{font-size:12px;color:var(--dp-muted)}.inspect-chart{position:relative;margin-top:5px;overflow:visible}.inspect-chart svg{display:block;max-width:100%}.inspect-grid line{stroke:var(--dp-line)}.inspect-grid text,.inspect-axis text{fill:var(--dp-muted);font-size:11px}.inspect-bars rect{fill:color-mix(in srgb,var(--dp-red) 64%,#516c8c);transition:opacity .15s,fill .15s}.inspect-bars.rise-pending rect{transform:scaleY(0)}.inspect-bars rect.dim{opacity:.35}.inspect-bars rect.active{fill:var(--dp-red)}.inspect-reference line{stroke:var(--dp-muted);stroke-dasharray:4 3;opacity:.65}.inspect-reference text{fill:var(--dp-muted);font-size:11px}.inspect-hit rect{fill:transparent;cursor:pointer}.inspect-hit rect:focus-visible{stroke:var(--dp-red);stroke-width:2;outline:none}.inspect-tip{position:absolute;z-index:2;transform:translate(-50%,-100%);pointer-events:none;display:flex;flex-direction:column;min-width:130px;max-width:220px;padding:7px 10px;border:1px solid var(--dp-line);border-radius:7px;background:var(--dp-panel);box-shadow:0 10px 24px #0002;font-size:12px;white-space:nowrap}.inspect-tip span{color:var(--dp-muted)}.inspect-tip-path{overflow:hidden;text-overflow:ellipsis}.inspect-tools{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:14px 0}.inspect-tools>input{flex:1;min-width:180px;max-width:360px;border:1px solid var(--dp-line);border-radius:7px;background:var(--dp-panel);color:var(--dp-text);padding:8px 12px}.inspect-tools label{display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px}.inspect-tools label input{accent-color:var(--dp-red)}.inspect-tools>span{margin-left:auto;font-size:12px;color:var(--dp-muted)}.inspect-list{list-style:none;display:grid;gap:9px;padding:0;margin:0}.inspect-chunk{border:1px solid var(--dp-line);border-radius:8px;padding:12px 14px;transition:border-color .2s,box-shadow .2s}.inspect-chunk:hover{border-color:var(--dp-muted)}.inspect-chunk.flash{border-color:var(--dp-red);box-shadow:0 0 0 3px var(--dp-red-soft)}.inspect-chunk-head{display:flex;align-items:center;gap:9px;min-width:0;font-size:12px}.inspect-chunk-head strong{background:var(--dp-bg);padding:1px 7px;border-radius:4px}.inspect-path{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dp-muted)}.inspect-chunk-head small{margin-left:auto;white-space:nowrap;color:var(--dp-muted);font-size:12px}.inspect-chunk>p{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0 0;font-size:14px;line-height:1.8}.inspect-index{margin-top:10px;padding:8px 10px;border-radius:6px;background:var(--dp-bg)}.inspect-index span{color:var(--dp-muted);font-size:11px}.inspect-index p{margin:4px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}.inspect-empty{text-align:center;color:var(--dp-muted);padding:30px}.inspect-more{display:block;width:100%;padding:9px;border:1px solid var(--dp-line);border-radius:7px;margin-top:12px;background:var(--dp-panel);color:var(--dp-text)}.inspect-more:hover{border-color:var(--dp-red);color:var(--dp-red)}@media(max-width:700px){.inspect-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.inspect-chart-title{display:block}.inspect-chunk-head{flex-wrap:wrap}.inspect-chunk-head small{margin-left:0}}@media(prefers-reduced-motion:reduce){.inspect-bars rect,.inspect-chunk{transition:none}}
.inspect-views{display:flex;gap:6px;border-bottom:1px solid var(--dp-line);padding-bottom:10px;margin-top:14px}.inspect-views button,.inspect-parent-link{border:1px solid var(--dp-line);border-radius:7px;background:var(--dp-panel);color:var(--dp-muted);padding:7px 12px;font:inherit;font-size:12px;cursor:pointer}.inspect-views button.active{color:var(--dp-red);background:var(--dp-red-soft);border-color:var(--dp-red)}.inspect-parent-link{padding:3px 7px;white-space:nowrap;color:var(--dp-red)}.inspect-parent-grid{display:grid;grid-template-columns:minmax(170px,230px) minmax(0,1fr);gap:18px;margin-top:14px}.inspect-parent-list{display:flex;flex-direction:column;gap:8px;max-height:650px;overflow:auto;padding:1px}.inspect-parent-list>input{background:var(--dp-bg);color:var(--dp-text);border:1px solid var(--dp-line);border-radius:7px;padding:8px;min-width:0;width:100%}.inspect-parent-list>button{display:grid;gap:5px;text-align:left;padding:10px;border:1px solid var(--dp-line);border-radius:7px;background:var(--dp-panel);color:var(--dp-text);cursor:pointer}.inspect-parent-list>button.active{border-color:var(--dp-red);background:var(--dp-red-soft)}.inspect-parent-list small,.inspect-parent-list span{font-size:11px;color:var(--dp-muted);overflow-wrap:anywhere}.inspect-parent-list strong{font-size:13px;line-height:1.6;overflow-wrap:anywhere}@media(max-width:850px){.inspect-parent-grid{grid-template-columns:1fr}.inspect-parent-list{max-height:230px}.inspect-chunk-head{flex-wrap:wrap}}
</style>
