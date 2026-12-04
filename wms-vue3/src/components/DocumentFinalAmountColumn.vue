<template>
  <el-table-column :column-key="isReturn ? 'final_refund_amount' : 'final_payment_amount'" :label="label" min-width="150" align="right" class-name="document-final-amount">
    <template #header>
      <el-tooltip :content="explanation" placement="top">
        <span>{{ label }} ⓘ</span>
      </el-tooltip>
    </template>
    <template #default="{ $index }">
      <el-tooltip :content="explanation" placement="top">
        <span class="final-amount" :class="{ 'final-amount--unavailable': result.total === null }">{{ result.values[$index] ?? '—' }}</span>
      </el-tooltip>
    </template>
  </el-table-column>
</template>

<script setup lang="ts">
import { computed, onActivated, onDeactivated, onUnmounted, shallowRef, watch } from 'vue'
import { getPurchaseOrderDetail, getSalesOrderDetailV2 } from '@/api'
import { calculateDocumentFinalAmounts, needsReturnSource, returnSourceId, type FinalAmountScene } from '@/utils/documentFinalAmounts'

const props = defineProps<{ scene: FinalAmountScene; header: Record<string, any> }>()
const source = shallowRef<Record<string, any>>()
const sourceState = shallowRef<'idle' | 'loading' | 'ready' | 'failed'>('idle')
let sequence = 0
const isReturn = computed(() => props.scene.endsWith('Return'))
const label = computed(() => isReturn.value ? '最终退款金额' : '最终支付金额')
const result = computed(() => {
  const value = calculateDocumentFinalAmounts(props.scene, props.header, source.value)
  if (value.total === null && needsReturnSource(props.scene, props.header) && !source.value && sourceState.value === 'failed') {
    return { ...value, message: '原订单退款分摊信息读取失败，请重新打开详情后重试' }
  }
  return value
})
const explanation = computed(() => {
  if (result.value.message) return result.value.message
  const target = props.scene === 'salesOrder' ? '订单应收金额' : props.scene === 'purchaseOrder' ? '订单应付金额'
    : props.scene === 'salesReturn' ? '退货单应退余额' : '退货单退货金额'
  return `本列合计 ${result.value.total}，与${target}一致。${isReturn.value ? '已扣除应退赠送及应退预存款。' : '已扣除赠送及分摊预付款。'}`
})

async function loadSource() {
  const current = ++sequence
  const session = localStorage.getItem('token')
  const scene = props.scene, header = props.header
  source.value = undefined
  if (!needsReturnSource(scene, header)) { sourceState.value = 'ready'; return }
  sourceState.value = 'loading'
  try {
    const id = returnSourceId(scene, header)
    const response = scene === 'salesReturn' ? await getSalesOrderDetailV2(id, { silent: true }) : await getPurchaseOrderDetail(id, { silent: true })
    if (current !== sequence || localStorage.getItem('token') !== session) return
    source.value = response.data
    sourceState.value = 'ready'
  } catch {
    if (current === sequence) sourceState.value = 'failed'
  }
}
watch(() => [props.scene, props.header], loadSource, { immediate: true })
onActivated(() => { if (sourceState.value === 'idle') void loadSource() })
onDeactivated(() => { sequence++; source.value = undefined; sourceState.value = 'idle' })
onUnmounted(() => { sequence++ })
</script>

<style scoped>
.final-amount { font-variant-numeric: tabular-nums; font-weight: 600; }
.final-amount--unavailable { color: var(--el-text-color-placeholder); font-weight: 400; }
</style>
