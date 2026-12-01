<template>
  <section class="merge-trace-card" :aria-label="title">
    <h4 class="merge-trace-heading">{{ title }}</h4>
    <template v-if="movement">
      <div class="merge-movement-type">
        <el-tag :type="direction === 'inbound' ? 'success' : 'warning'">{{ movement.description || typeMap[movement.type] || '其他操作' }}</el-tag>
      </div>
      <dl class="merge-trace-fields">
        <div><dt>{{ movement.numberLabel }}</dt><dd><MergePackageReference :value="movement.number" /></dd></div>
        <div v-if="movement.itemNo"><dt>明细编号</dt><dd>{{ movement.itemNo }}</dd></div>
        <div v-if="movement.orderNo"><dt>关联订单／制令单号</dt><dd>{{ movement.orderNo }}</dd></div>
        <div v-if="movement.partnerName"><dt>往来单位</dt><dd>{{ movement.partnerName }}</dd></div>
      </dl>
    </template>
    <p v-else class="merge-trace-empty">{{ direction === 'inbound' ? '暂无已记录的实际入库' : '暂无已记录的出库' }}</p>
    <p v-if="direction === 'inbound' && lastInboundTime" class="merge-trace-note">最近入库时间：{{ mergeDateTime(lastInboundTime) }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { MERGE_INBOUND_TYPE_TEXT, MERGE_OUTBOUND_TYPE_TEXT } from '@/api/modules/scannerMergePackage'
import { mergeDateTime, type MovementDirection, type PackageMovement } from '@/utils/mergePackageDetail'
import MergePackageReference from './MergePackageReference.vue'
const props = defineProps<{ direction: MovementDirection; movement: PackageMovement | null; lastInboundTime?: string | null }>()
const title = computed(() => props.direction === 'inbound' ? '最近入库' : '最近出库')
const typeMap = computed(() => props.direction === 'inbound' ? MERGE_INBOUND_TYPE_TEXT : MERGE_OUTBOUND_TYPE_TEXT)
</script>

<style scoped>
.merge-movement-type { margin-bottom: 16px; }
</style>
