<template>
  <el-button v-if="value" link type="primary" class="merge-reference" :aria-label="`复制编号 ${value}`" :title="`复制编号 ${value}`" @click="copy">
    <span>{{ value }}</span><el-icon class="merge-reference-copy" aria-hidden="true"><CopyDocument /></el-icon>
  </el-button>
  <span v-else class="merge-reference-empty">{{ emptyText || '暂无可展示的关联编号' }}</span>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { CopyDocument } from '@element-plus/icons-vue'
const props = defineProps<{ value?: string | null; emptyText?: string }>()
async function copy() {
  try {
    await navigator.clipboard.writeText(props.value || '')
    ElMessage.success('编号已复制')
  } catch {
    ElMessage.warning('复制失败，请选中编号手动复制')
  }
}
</script>

<style scoped>
.merge-reference { --el-button-text-color: var(--text-primary); --el-button-hover-link-text-color: var(--primary); --el-button-active-color: var(--primary); font-family: var(--font-mono, ui-monospace, monospace); font-size: inherit; font-weight: 650; line-height: 1.55; white-space: normal; text-align: left; height: auto; overflow-wrap: anywhere; vertical-align: baseline; }
.merge-reference :deep(span) { overflow-wrap: anywhere; }
.merge-reference-copy { margin-left: 6px; flex-shrink: 0; font-size: 14px; color: var(--el-text-color-regular); }
.merge-reference:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
.merge-reference-empty { color: var(--el-text-color-regular); font-size: 15px; font-weight: 400; }
</style>
