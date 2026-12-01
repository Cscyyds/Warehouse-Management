<template>
  <section class="merge-trace-card merge-history" aria-label="操作历史">
    <div class="merge-history-heading">
      <h4 class="merge-trace-heading">操作历史</h4>
      <el-button :loading="loading" @click="loadHistory">刷新历史</el-button>
    </div>
    <el-alert v-if="historyComplete === false" title="部分早期操作未记录，以下为已记录历史。" type="info" :closable="false" show-icon />
    <el-form class="merge-history-filter" inline @submit.prevent="applyFilters">
      <el-form-item label="事件">
        <el-select v-model="eventKind" clearable placeholder="全部事件" style="width: 160px" aria-label="历史事件筛选">
          <el-option v-for="option in MERGE_EVENT_OPTIONS" :key="option.value" :label="option.label" :value="option.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="时间范围（北京时间）">
        <el-date-picker v-model="timeRange" type="datetimerange" value-format="YYYY-MM-DDTHH:mm:ss" start-placeholder="开始时间" end-placeholder="结束时间" range-separator="至" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" native-type="submit">查询</el-button>
        <el-button @click="resetFilters">重置</el-button>
      </el-form-item>
    </el-form>
    <p v-if="filterError" class="merge-history-error" role="alert">{{ filterError }}</p>
    <div v-if="error" class="merge-history-failure" role="alert">
      <span>操作历史加载失败：{{ error }}</span><el-button link type="primary" @click="loadHistory">重试</el-button>
    </div>
    <div v-if="!error" v-loading="loading" class="merge-history-table">
      <el-table :data="result?.list || []" row-key="record_id" empty-text="暂无已记录的操作" :aria-busy="loading">
        <el-table-column type="expand" width="44">
          <template #default="{ row }">
            <div class="merge-history-bindings">
              <template v-if="row.bindings?.length">
                <strong>本次逐单分摊</strong>
                <el-table :data="row.bindings" row-key="item_id" size="small">
                  <el-table-column label="关联编号" min-width="200"><template #default="scope"><MergePackageReference :value="scope.row.no" empty-text="暂无可展示的关联编号" /></template></el-table-column>
                  <el-table-column label="明细编号" min-width="140"><template #default="scope">{{ scope.row.item_no || '—' }}</template></el-table-column>
                  <el-table-column label="本次分摊数量" min-width="260" align="right"><template #default="scope"><span class="merge-history-qty">{{ formatMergeQuantity(scope.row.qty) }}</span></template></el-table-column>
                </el-table>
              </template>
              <span v-else>本条记录未返回多单分摊明细。</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="时间" min-width="210"><template #default="{ row }">{{ mergeDateTime(row.occurred_at) }}</template></el-table-column>
        <el-table-column label="事件" min-width="110"><template #default="{ row }"><el-tag :type="eventTag(row.direction)" size="small">{{ row.direction_desc || eventLabel(row.direction) }}</el-tag></template></el-table-column>
        <el-table-column label="类型" min-width="180"><template #default="{ row }">{{ row.stock_type_desc || stockTypeLabel(row) }}</template></el-table-column>
        <el-table-column label="关联编号" min-width="260"><template #default="{ row }"><MergePackageReference :value="row.direction === 'INBOUND' ? row.inbound_no : row.direction === 'OUTBOUND' ? row.outbound_no : null" empty-text="—" /></template></el-table-column>
        <el-table-column label="操作人" min-width="140"><template #default="{ row }">{{ row.operator_name || '—' }}</template></el-table-column>
      </el-table>
    </div>
    <el-pagination v-if="!error" class="merge-history-pagination" v-model:current-page="page" v-model:page-size="pageSize" :total="total" :page-sizes="[10, 20, 50, 100]" layout="total, sizes, prev, pager, next" :disabled="loading" @current-change="changePage" @size-change="changeSize" />
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import { getMergePackageHistory, MERGE_INBOUND_TYPE_TEXT, MERGE_OUTBOUND_TYPE_TEXT, MERGE_SOURCE_TYPE_TEXT, type MergePackageEventKind, type MergePackageHistoryQuery, type MergePackageHistoryRecord, type MergePackageHistoryResponse } from '@/api/modules/scannerMergePackage'
import { formatMergeQuantity, mergeDateTime, MERGE_EVENT_OPTIONS } from '@/utils/mergePackageDetail'
import MergePackageReference from './MergePackageReference.vue'

const props = defineProps<{ mergePackageId: string; refreshKey: number; historyComplete?: boolean }>()
const result = ref<MergePackageHistoryResponse | null>(null)
const loading = ref(false)
const error = ref('')
const filterError = ref('')
const eventKind = ref<MergePackageEventKind | ''>('')
const timeRange = ref<[string, string] | null>(null)
const page = ref(1)
const pageSize = ref(20)
const total = ref(0)
const appliedFilters = ref<MergePackageHistoryQuery>({})
const historyComplete = computed(() => result.value?.history_complete ?? props.historyComplete)
let requestVersion = 0

async function loadHistory() {
  const id = props.mergePackageId
  const version = ++requestVersion
  if (!id) { result.value = null; loading.value = false; return }
  loading.value = true
  error.value = ''
  result.value = null
  try {
    const response = await getMergePackageHistory(id, { ...appliedFilters.value, page: page.value, page_size: pageSize.value })
    if (version !== requestVersion || id !== props.mergePackageId) return
    result.value = response
    total.value = response.total
    page.value = response.page
    pageSize.value = response.page_size
  } catch (reason) {
    if (version !== requestVersion || id !== props.mergePackageId) return
    error.value = reason instanceof Error ? reason.message : '请稍后重试'
  } finally {
    if (version === requestVersion) loading.value = false
  }
}

function applyFilters() {
  filterError.value = ''
  if (timeRange.value && timeRange.value[0] > timeRange.value[1]) {
    filterError.value = '开始时间不能晚于结束时间'
    return
  }
  appliedFilters.value = {
    event_kind: eventKind.value || undefined,
    start_time: timeRange.value ? `${timeRange.value[0]}+08:00` : undefined,
    end_time: timeRange.value ? `${timeRange.value[1]}+08:00` : undefined,
  }
  page.value = 1
  loadHistory()
}
function resetFilters() { eventKind.value = ''; timeRange.value = null; applyFilters() }
function changePage(value: number) { page.value = value; loadHistory() }
function changeSize(value: number) { pageSize.value = value; page.value = 1; loadHistory() }
function eventLabel(direction: string) { return MERGE_EVENT_OPTIONS.find(option => option.value === direction)?.label || '其他事件' }
function eventTag(direction: string): 'success' | 'warning' | 'danger' | 'info' {
  return direction === 'INBOUND' ? 'success' : direction === 'OUTBOUND' ? 'warning' : direction === 'INVALIDATE' ? 'danger' : 'info'
}
function stockTypeLabel(row: MergePackageHistoryRecord) {
  const map = row.direction === 'CREATE' ? MERGE_SOURCE_TYPE_TEXT : row.direction === 'INBOUND' ? MERGE_INBOUND_TYPE_TEXT : MERGE_OUTBOUND_TYPE_TEXT
  return map[row.stock_type || ''] || '其他类型'
}
watch(() => [props.mergePackageId, props.refreshKey] as const, ([id], oldValue) => {
  if (id !== oldValue?.[0]) {
    eventKind.value = ''; timeRange.value = null; appliedFilters.value = {}; filterError.value = ''; page.value = 1; total.value = 0
  }
  loadHistory()
}, { immediate: true })
onBeforeUnmount(() => { requestVersion++ })
onDeactivated(() => { requestVersion++; loading.value = false })
</script>

<style scoped>
.merge-history { margin-top: 16px; }
.merge-history-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.merge-history-filter { display: flex; flex-wrap: wrap; gap: 0 16px; margin-top: 16px; }
.merge-history-filter :deep(.el-form-item) { margin-right: 0; max-width: 100%; }
.merge-history-filter :deep(.el-form-item__content) { min-width: 0; max-width: 100%; }
.merge-history-filter :deep(.el-date-editor) { max-width: 100%; }
.merge-history-table { overflow-x: auto; min-height: 120px; }
.merge-history :deep(.el-table) { color: var(--text-primary); font-size: 16px; font-weight: 550; }
.merge-history :deep(.el-table th.el-table__cell) { color: var(--el-text-color-regular); font-size: 14px; font-weight: 600; }
.merge-history :deep(.el-table td.el-table__cell) { font-size: 16px !important; color: var(--text-primary); font-weight: 550; padding-top: 14px; padding-bottom: 14px; }
.merge-history :deep(.el-table .cell) { line-height: 1.6; overflow-wrap: anywhere; }
.merge-history-qty { font-size: 18px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
.merge-history-bindings { padding: 12px 24px; color: var(--el-text-color-regular); }
.merge-history-bindings strong { display: block; margin-bottom: 12px; }
.merge-history-pagination { display: flex; justify-content: flex-end; margin-top: 16px; overflow-x: auto; }
.merge-history-failure { display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; padding: 12px; background: var(--danger-light); border-radius: var(--radius-sm); }
.merge-history-error { color: var(--danger); font-size: 13px; }
@media (max-width: 600px) {
  .merge-history-filter :deep(.el-form-item) { width: 100%; }
  .merge-history-pagination { justify-content: flex-start; }
}
</style>
