<template>
  <section class="merge-trace-card" aria-label="位置记录">
    <h4 class="merge-trace-heading">{{ position ? (isInStock ? '当前在位' : '最近位置') : '位置记录' }}</h4>
    <p v-if="position && !isInStock" class="merge-trace-note">{{ warehouseStatus === 'OUTBOUND' ? '出库前位置记录，不代表当前在位。' : '保留的位置记录，不代表当前在位。' }}</p>
    <dl v-if="position" class="merge-trace-fields">
      <div><dt>仓库</dt><dd>{{ position.warehouse_name || position.warehouse_no || '暂无仓库信息' }}</dd></div>
      <template v-if="isSpot">
        <div><dt>集散位</dt><dd>{{ position.spot_name || position.location_name || '—' }}</dd></div>
        <div><dt>集散位编号</dt><dd><MergePackageReference :value="position.spot_no || position.position_code" empty-text="—" /></dd></div>
      </template>
      <template v-else>
        <div><dt>货位</dt><dd>{{ position.location_name || position.location_no || '—' }}</dd></div>
        <div><dt>层／位</dt><dd>{{ position.floor_no }} 层 / {{ position.position_no }} 位</dd></div>
        <div><dt>位置编号</dt><dd><MergePackageReference :value="position.position_code" empty-text="—" /></dd></div>
        <div><dt>位置绑定塑料盒</dt><dd>{{ boxLabel || '未绑定' }}</dd></div>
      </template>
    </dl>
    <p v-else class="merge-trace-empty">暂无位置记录</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { MergePackageCurrentPositionInfo } from '@/api/modules/scannerMergePackage'
import { formatPlasticBoxName } from '@/utils/plasticBoxDisplay'
import MergePackageReference from './MergePackageReference.vue'
const props = defineProps<{ position: MergePackageCurrentPositionInfo | null; warehouseStatus: string }>()
const isInStock = computed(() => props.warehouseStatus === 'INBOUND')
const isSpot = computed(() => props.position?.place_type === 'DISTRIBUTION_SPOT' || !!props.position?.distribution_spot_id || props.position?.position_id?.startsWith('dsp_'))
const boxLabel = computed(() => {
  const box = props.position?.is_bound_plastic_box && props.position.bound_plastic_box_info
  return box ? formatPlasticBoxName(box.box_code, box.box_name) : ''
})
</script>
