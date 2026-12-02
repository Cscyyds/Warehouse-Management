<template>
  <el-tooltip v-if="hint" :content="hint" placement="top">
    <span class="pending-document-amount cell-empty" :aria-label="hint">- <el-icon><InfoFilled /></el-icon></span>
  </el-tooltip>
  <span v-else>{{ formatPendingDocumentAmount(value, auditStatus) }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { InfoFilled } from '@element-plus/icons-vue'
import { formatPendingDocumentAmount, pendingAmountHint } from '@/utils/pendingDocumentAmount'

const props = defineProps<{ value?: unknown; auditStatus?: unknown }>()
const hint = computed(() => pendingAmountHint(props.value, props.auditStatus))
</script>

<style scoped>
.pending-document-amount { display: inline-flex; align-items: center; gap: 4px; cursor: help; }
.pending-document-amount .el-icon { font-size: 12px; }
</style>
