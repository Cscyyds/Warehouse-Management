<template>
  <div class="purchase-return-deduction-status">
    <el-tag :type="status === '已冲减' || status === '已补足' ? 'success' : status === '无需冲减' ? 'info' : status === '超过可退数量' ? 'danger' : 'warning'" size="small">{{ status }}</el-tag>
    <el-button v-if="editable && !saved && status === '待补冲减'" plain type="primary" size="small" @click="emit('select')">选择冲减</el-button>
    <el-button v-if="editable && !saved && status === '已补足'" plain type="primary" size="small" @click="emit('select')">调整</el-button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getPurchaseReturnDeductionStatus, isSavedPurchaseReturnItem, type PurchaseReturnDeductionRow } from '@/utils/purchaseReturnDeduction'
const props = defineProps<{ row: PurchaseReturnDeductionRow; editable: boolean }>()
const emit = defineEmits<{ select: [] }>()
const saved = computed(() => isSavedPurchaseReturnItem(props.row))
const status = computed(() => getPurchaseReturnDeductionStatus(props.row))
</script>

<style scoped>
.purchase-return-deduction-status { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px; }
.purchase-return-deduction-status :deep(.el-button) { margin-left: 0; }
</style>
