<template>
  <section class="merge-trace-card" aria-label="创建来源">
    <h4 class="merge-trace-heading">创建来源</h4>
    <dl class="merge-trace-fields">
      <div><dt>创建方式</dt><dd>{{ record?.source_type_desc || MERGE_SOURCE_TYPE_TEXT[record?.source_type || ''] || (record?.source_type ? '其他来源' : '暂无来源信息') }}</dd></div>
      <div v-if="record?.source_no"><dt>来源编号</dt><dd><MergePackageReference :value="record.source_no" /></dd></div>
      <div v-if="record?.source_name"><dt>来源名称</dt><dd>{{ record.source_name }}</dd></div>
    </dl>
    <p v-if="record?.source_type === 'PRINT'" class="merge-trace-note">直接生成的合包没有来源单据，实际收发见操作历史。</p>
    <el-collapse v-if="hasTrace" class="merge-source-collapse">
      <el-collapse-item title="来源追溯" name="sources">
        <p class="merge-trace-note">以下为已返回的来源关系，不代表本包最近一次实际收货。</p>
        <ul class="merge-source-list">
          <li v-for="(trace, index) in traces" :key="`${trace.inbound_biz_item_id}:${index}`">
            <dl class="merge-trace-fields">
              <div><dt>来源类型</dt><dd>{{ MERGE_INBOUND_TYPE_TEXT[trace.inbound_type] || '其他来源' }}</dd></div>
              <div><dt>来源单号</dt><dd><MergePackageReference :value="trace.inbound_doc_no" /></dd></div>
              <div v-if="trace.inbound_item_no"><dt>明细编号</dt><dd>{{ trace.inbound_item_no }}</dd></div>
              <div v-if="trace.inbound_order_no"><dt>关联订单／制令单号</dt><dd>{{ trace.inbound_order_no }}</dd></div>
              <div v-if="trace.inbound_partner_name"><dt>往来单位</dt><dd>{{ trace.inbound_partner_name }}</dd></div>
            </dl>
          </li>
          <li v-for="(source, index) in record?.inbound_sources || []" :key="`native:${source.item_id}:${index}`">
            <dl class="merge-trace-fields"><div><dt>原生来源单号</dt><dd><MergePackageReference :value="source.bill_no" /></dd></div></dl>
          </li>
          <li v-for="(parent, index) in record?.parent_lineage || []" :key="`parent:${index}`">
            <dl class="merge-trace-fields"><div><dt>父包关系</dt><dd>
              <router-link v-if="parentId(parent)" :to="`/warehouse/merge-package/detail/${encodeURIComponent(parentId(parent))}`" class="merge-parent-link">
                {{ parent.barcode_code || '查看父包' }}
              </router-link>
              <span v-else>已记录来源关系，暂无可访问的父包</span>
            </dd></div></dl>
          </li>
        </ul>
      </el-collapse-item>
    </el-collapse>
    <details v-if="record?.source_id" class="merge-technical"><summary>来源标识</summary><code>{{ record.source_id }}</code></details>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { MERGE_INBOUND_TYPE_TEXT, MERGE_SOURCE_TYPE_TEXT } from '@/api/modules/scannerMergePackage'
import { packageSourceTraces, type MergeTraceRecord } from '@/utils/mergePackageDetail'
import MergePackageReference from './MergePackageReference.vue'
const props = defineProps<{ record: MergeTraceRecord | null }>()
const traces = computed(() => packageSourceTraces(props.record))
const hasTrace = computed(() => traces.value.length || props.record?.inbound_sources?.length || props.record?.parent_lineage?.length)
function parentId(parent: NonNullable<MergeTraceRecord['parent_lineage']>[number]): string {
  const id = parent.entity_id || parent.barcode_id || ''
  return id.startsWith('mpb_') ? id : ''
}
</script>

<style scoped>
.merge-source-collapse { margin-top: 12px; }
.merge-source-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 12px; }
.merge-source-list li + li { border-top: 1px solid var(--border-color); padding-top: 12px; }
.merge-parent-link { color: var(--text-primary); font-weight: 650; text-decoration: underline; text-underline-offset: 3px; }
</style>
