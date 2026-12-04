<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import * as api from './pipelineApi'
import type { ParentDetail } from './hierarchy'
import { highlightText, sourceLocation } from './hierarchy'

const props = defineProps<{ documentId: string; parentId: string; jobId?: string; childId?: string; version?: string }>()
const detail = ref<ParentDetail | null>(null), loading = ref(false), error = ref('')
const focused = ref(props.childId || '')
let request = 0, controller: AbortController | null = null
const pageSize = 20000
const highlights = computed(() => {
  const current = detail.value
  if (!current) return []
  const child = current.children.find(item => item.id === focused.value)
  return highlightText(current.text, current.text_offset, child ? [{ start: child.parent_start, end: child.parent_end }] : [])
})
const end = computed(() => detail.value ? detail.value.text_offset + Array.from(detail.value.text).length : 0)
async function load(offset = 0, child = focused.value) {
  const run = ++request
  controller?.abort(); controller = new AbortController()
  loading.value = true; error.value = ''
  try {
    const next = await api.parentDetail(props.documentId, props.parentId, {
      job_id: props.jobId, version: props.version, child_id: child || undefined, offset, limit: pageSize,
    }, controller.signal)
    if (run === request) detail.value = next
  } catch (cause) {
    if (run === request && !controller?.signal.aborted) error.value = cause instanceof Error ? cause.message : '完整内容加载失败'
  } finally { if (run === request) loading.value = false }
}
function focusChild(id: string) { focused.value = id; void load(0, id) }
watch(() => [props.documentId, props.parentId, props.jobId, props.childId, props.version], () => {
  focused.value = props.childId || ''; detail.value = null; void load()
}, { immediate: true })
onBeforeUnmount(() => { ++request; controller?.abort() })
</script>

<template>
  <section class="parent-content">
    <p v-if="loading" class="parent-state" role="status">正在读取完整内容…</p>
    <p v-if="error" class="parent-error" role="alert">{{ error }} <button type="button" @click="load()">重试</button></p>
    <template v-if="detail">
      <header><strong>{{ detail.title }}</strong><small>{{ sourceLocation(detail.origin) }}</small></header>
      <div class="parent-fragments" aria-label="定位检索片段">
        <span>包含 {{ detail.child_ids.length }} 个检索片段</span>
        <button v-for="child in detail.children" :key="child.id" type="button" :class="{ active: focused === child.id }" :disabled="loading" @click="focusChild(child.id)">片段 {{ child.order }}</button>
      </div>
      <p v-if="focused" class="parent-hint">高亮部分对应所选检索片段，周围保留完整原文上下文。</p>
      <pre class="parent-text"><template v-for="(part, i) in highlights" :key="i"><mark v-if="part.highlighted">{{ part.text }}</mark><span v-else>{{ part.text }}</span></template></pre>
      <nav v-if="!detail.text_complete" class="parent-pagination" aria-label="完整内容分页">
        <button type="button" :disabled="loading || detail.text_offset === 0" @click="load(Math.max(0, detail.text_offset - pageSize), '')">上一段</button>
        <span>第 {{ detail.text_offset + 1 }}–{{ end }} / {{ detail.text_chars }} 字符</span>
        <button type="button" :disabled="loading || end >= detail.text_chars" @click="load(end, '')">下一段</button>
      </nav>
    </template>
  </section>
</template>

<style scoped>
.parent-content{min-width:0}.parent-content header{display:grid;gap:5px;margin-bottom:12px}.parent-content header strong{font-size:15px;overflow-wrap:anywhere}.parent-content small,.parent-state,.parent-hint,.parent-pagination span{color:var(--dp-muted);font-size:12px;line-height:1.7}.parent-fragments{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:10px 0;max-height:150px;overflow:auto}.parent-fragments>span{width:100%;font-size:12px;color:var(--dp-muted);margin-bottom:3px}.parent-content button{border:1px solid var(--dp-line);border-radius:6px;background:var(--dp-panel);color:var(--dp-text);padding:5px 9px;font:inherit;font-size:12px;cursor:pointer}.parent-content button.active{border-color:var(--dp-red);color:var(--dp-red);background:var(--dp-red-soft)}.parent-content button:disabled{opacity:.45;cursor:default}.parent-text{font:inherit;font-size:14px;line-height:1.85;white-space:pre-wrap;overflow-wrap:anywhere;margin:0;background:var(--dp-bg);border:1px solid var(--dp-line);border-radius:8px;padding:14px}.parent-text mark{background:var(--dp-red-soft);color:inherit;box-shadow:0 1px 0 var(--dp-red)}.parent-pagination{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:12px}.parent-error{color:var(--dp-red);font-size:13px}.parent-hint{margin:8px 0}
</style>
