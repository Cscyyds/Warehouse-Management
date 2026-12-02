<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import ContentTypeSelector from './ContentTypeSelector.vue'
import type { ContentType } from './pipelineApi'
defineProps<{ docId: string; name: string; remaining?: number }>()
const emit = defineEmits<{ close: []; saved: [type: ContentType] }>()
const dialog = ref<HTMLDialogElement | null>(null)
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>
<template>
  <Teleport to="body">
    <dialog ref="dialog" class="type-dialog dp-shell" aria-labelledby="type-dialog-title" @cancel.prevent="emit('close')">
      <div class="type-dialog-inner">
        <header>
          <div><small>上传解析已完成</small><h2 id="type-dialog-title">确认内容类型，再查看预览</h2><p>{{ remaining && remaining > 1 ? `本批还有 ${remaining} 份资料待确认，全部确认后进入完整预览。` : '确认后将自动进入完整预览，也可以改选模型推荐的类型。' }}</p></div>
          <button type="button" aria-label="关闭类型确认窗口" @click="emit('close')">×</button>
        </header>
        <div class="type-dialog-body">
          <ContentTypeSelector :doc-id="docId" :name="name" @saved="emit('saved', $event)" />
        </div>
        <footer>
          <div class="type-defer-copy"><strong>暂时不确定类型？</strong><p id="type-defer-hint">可以先关闭，之后再继续确认。</p></div>
          <button type="button" class="type-defer-button" aria-describedby="type-defer-hint" @click="emit('close')">稍后确认</button>
        </footer>
      </div>
    </dialog>
  </Teleport>
</template>
<style scoped>
.type-dialog { display: block; position: fixed; inset: 0; width: min(720px, calc(100vw - 32px)); height: fit-content; min-height: 0; max-height: calc(100dvh - 48px); margin: auto; padding: 0; overflow: hidden; border: 1px solid var(--dp-line); border-radius: 14px; color: var(--dp-text); background: var(--dp-panel); box-shadow: 0 24px 90px #0005; }
.type-dialog:not([open]) { display: none; }
.type-dialog::backdrop { background: #0009; backdrop-filter: blur(4px); }
.type-dialog-inner { display: flex; flex-direction: column; max-height: calc(100dvh - 50px); }
.type-dialog > .type-dialog-inner > header { display: flex; flex-shrink: 0; justify-content: space-between; gap: 16px; padding: 24px 24px 0; }
.type-dialog header small { color: var(--dp-red); font-size: 12px; }
.type-dialog header h2 { font-size: 21px; margin: 4px 0; }
.type-dialog header p { color: var(--dp-muted); font-size: 13px; margin: 6px 0; }
.type-dialog header button { border: 0; background: none; color: var(--dp-muted); font-size: 26px; align-self: flex-start; }
.type-dialog-body { min-height: 0; padding: 0 24px 20px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.type-dialog :deep(.content-type-card) { padding: 0; border: 0; margin-top: 20px; }
.type-dialog :deep(.content-type-card header h3) { display: none; }
.type-dialog :deep(progress) { display: block; width: 100%; height: 5px; accent-color: var(--dp-red); margin: 12px 0; }
.type-dialog footer { display: flex; flex-shrink: 0; align-items: center; justify-content: space-between; gap: 18px; padding: 16px 24px; border-top: 1px solid var(--dp-line); background: var(--dp-panel); }
.type-defer-copy { min-width: 0; }
.type-defer-copy strong { display: block; color: var(--dp-text); font-size: 14px; font-weight: 600; }
.type-defer-copy p { margin: 3px 0 0; color: var(--dp-muted); font-size: 12px; line-height: 1.7; }
.type-dialog .type-defer-button { flex-shrink: 0; min-width: 144px; min-height: 44px; padding: 10px 22px; border: 1px solid color-mix(in srgb, var(--dp-text) 30%, var(--dp-line)); border-radius: 8px; background: var(--dp-hover); color: var(--dp-text); font: inherit; font-size: 15px; font-weight: 600; white-space: nowrap; cursor: pointer; transition: border-color .15s, background .15s; }
.type-dialog .type-defer-button:hover { border-color: var(--dp-red); background: var(--dp-red-soft); }
@media(max-width:600px) {
 .type-dialog > .type-dialog-inner > header { padding: 18px 18px 0; }
 .type-dialog header h2 { font-size: 18px; }
 .type-dialog-body { padding: 0 18px 18px; }
 .type-dialog footer { align-items: stretch; flex-direction: column; gap: 10px; padding: 14px 18px; }
 .type-dialog .type-defer-button { width: 100%; }
}
</style>
