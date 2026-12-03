<template>
  <section class="task-detail" v-loading="loading && !detail">
    <el-alert v-if="error" :title="`状态更新失败：${error}`" description="这不代表导入失败。可刷新状态，或返回导入记录查看。" type="error" show-icon :closable="false" />
    <template v-if="detail">
      <div class="file-heading">
        <h3>{{ detail.file_name || '未命名文件' }}</h3>
        <div class="file-heading-actions">
          <el-button v-if="canViewRecords" @click="emit('back')">返回导入记录</el-button>
          <el-tag v-if="!['FAILED_VALIDATION', 'FAILED_SYSTEM'].includes(detail.status)" :type="importStatusType(detail.status)" disable-transitions>{{ IMPORT_STATUS_LABELS[detail.status] || detail.status_name }}</el-tag>
          <el-button :loading="loading" @click="refresh">刷新状态</el-button>
        </div>
      </div>
      <div v-if="!isImportTaskFinished(detail)" class="processing-banner" role="status">
        <span class="processing-icon"><el-icon :size="24" class="is-loading"><Loading /></el-icon></span>
        <div><strong>{{ processingCopy.title }}</strong><p>{{ processingCopy.description }}</p></div>
      </div>
      <el-alert v-else :title="statusMessage" :type="bannerType" :closable="false" show-icon />
      <div v-if="unitLengthDetails.length" class="unit-length-blockers">
        <strong>在途单据明细</strong>
        <ul><li v-for="(detail, index) in unitLengthDetails" :key="index">{{ detail }}</li></ul>
      </div>
      <el-steps v-if="detail.status !== 'FAILED_SYSTEM'" class="task-stages" :active="activeStep" :process-status="detail.status === 'FAILED_VALIDATION' ? 'error' : detail.status === 'PENDING' ? 'wait' : 'process'" finish-status="success" align-center>
        <el-step title="已提交" /><el-step title="数据校验" /><el-step title="写入数据" /><el-step title="完成" />
      </el-steps>
      <div v-if="detail.status === 'VALIDATING'" class="validation-progress">
        <span>{{ importProgressText(detail) }}</span><el-progress :percentage="importProgress(detail)" :stroke-width="8" />
      </div>
      <div class="task-counts">
        <div><span>总行数</span><strong>{{ detail.total_count }}</strong></div>
        <div><span>已校验</span><strong>{{ detail.processed_count }}</strong></div>
        <div><span>处理成功行</span><strong :class="{ positive: detail.status === 'SUCCESS' }">{{ detail.status === 'SUCCESS' ? detail.success_count : '—' }}</strong></div>
        <div><span>异常行</span><strong :class="{ negative: detail.error_count > 0 }">{{ detail.error_count }}</strong></div>
      </div>
      <div v-if="resultStats.length" class="task-counts">
        <div v-for="item in resultStats" :key="item.label"><span>{{ item.label }}</span><strong>{{ item.value }}</strong></div>
      </div>
      <p v-if="sheets.length" class="sheet-totals">主单 {{ detail.order_total ?? 0 }} 行 / 明细 {{ detail.item_total ?? 0 }} 行；总行数为两个工作表合计。</p>
      <section class="error-section">
        <div class="error-heading"><h4>错误明细</h4></div>
        <el-tabs v-if="sheets.length" :model-value="activeSheet" @update:model-value="changeSheet">
          <el-tab-pane v-for="sheet in sheets" :key="sheet.key" :name="sheet.key" :label="`${sheet.label}（${detail[sheet.key]?.invalid_count ?? 0}）`" />
        </el-tabs>
        <el-table v-loading="loading && !data" :data="errors.rows" border :empty-text="isImportTaskFinished(detail) ? '无行级错误记录' : '暂未发现行级错误，任务仍在处理中'">
          <el-table-column prop="row" label="Excel 行号" width="110" />
          <el-table-column prop="name" :label="errorNameLabel" min-width="180" />
          <el-table-column prop="reason" label="错误原因" min-width="360"><template #default="{ row }"><span class="error-reason">{{ row.reason }}</span></template></el-table-column>
        </el-table>
        <el-pagination v-if="errors.total > 0" class="error-pagination" :current-page="page" :page-size="pageSize" :total="errors.total" :page-sizes="[20, 50, 100, 200]" layout="total, sizes, prev, pager, next" @update:current-page="page = $event" @update:page-size="changePageSize" />
      </section>
      <div class="detail-actions">
        <a v-if="fileUrl" :href="fileUrl" target="_blank" rel="noopener noreferrer" class="original-file">查看原文件</a>
        <span v-else class="muted">原文件暂不可用</span>
        <el-button v-if="canUpload && isImportTaskFinished(detail)" @click="emit('reupload')">{{ detail.status === 'SUCCESS' ? '继续上传' : '修正后重新上传' }}</el-button>
      </div>
    </template>
    <el-empty v-else-if="!loading && !error" description="暂无任务详情" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { Loading } from '@element-plus/icons-vue'
import { getImportTaskDetail, type ImportTaskType, type ImportTaskDetail, type ImportSheetKey } from '@/api/modules/batchImport'
import { useImportTaskQuery } from '@/composables/useImportTaskQuery'
import { IMPORT_STATUS_LABELS, IMPORT_DETAIL_INTERVAL_MS, importStatusType, importProgressText, importProgress, importSheets, importErrorPage, importFileUrl, importResultStats, isImportTaskFinished, importSuccessText } from '@/utils/importTask'
import { extractUnitLengthGuard, formatUnitLengthGuard } from '@/utils/unitLengthGuard'

const props = defineProps<{ taskType: ImportTaskType; taskId: string; active: boolean; canUpload: boolean; canViewRecords: boolean }>()
const emit = defineEmits<{ back: []; reupload: []; completed: [id: string] }>()
const page = ref(1)
const pageSize = ref(50)
/** 外部品号导入的错误行 name 即品号；其余导入保持通用名称 */
const errorNameLabel = computed(() => props.taskType === 'external-item-no' ? '品号' : '名称 / 标识')
const sheets = computed(() => importSheets(props.taskType))
const activeSheet = ref<ImportSheetKey | undefined>(sheets.value[0]?.key)
const detail = shallowRef<ImportTaskDetail | null>(null)
const completed = new Set<string>()
watch(() => [props.taskType, props.taskId], () => {
  page.value = 1
  activeSheet.value = sheets.value[0]?.key
  detail.value = null
}, { flush: 'sync' })
const { data, loading, error, refresh } = useImportTaskQuery({
  key: () => JSON.stringify([props.taskType, props.taskId, page.value, pageSize.value, activeSheet.value]),
  enabled: () => props.active && !!props.taskId,
  request: signal => getImportTaskDetail(props.taskType, props.taskId, page.value, pageSize.value, { silent: true, signal }),
  interval: result => isImportTaskFinished(result) ? 0 : IMPORT_DETAIL_INTERVAL_MS,
})
watch(data, result => {
  if (!result) { detail.value = null; return }
  detail.value = result
  if (result.error_page_size > 0 && result.error_page_size !== pageSize.value) pageSize.value = result.error_page_size
  if (result.error_page > 0 && result.error_page !== page.value) page.value = result.error_page
  if (result.status === 'SUCCESS' && !completed.has(result.import_task_id)) {
    completed.add(result.import_task_id)
    emit('completed', result.import_task_id)
  }
  const total = importErrorPage(result, activeSheet.value).total
  const lastPage = Math.max(1, Math.ceil(total / pageSize.value))
  if (page.value > lastPage) page.value = lastPage
})
const errors = computed(() => detail.value ? importErrorPage(detail.value, activeSheet.value) : { rows: [], total: 0 })
const resultStats = computed(() => detail.value ? importResultStats(detail.value) : [])
const fileUrl = computed(() => importFileUrl(detail.value?.file_url ?? null))
const activeStep = computed(() => ({ PENDING: 1, VALIDATING: 1, WRITING: 2, SUCCESS: 4, FAILED_VALIDATION: 1, FAILED_SYSTEM: 1 })[detail.value?.status ?? 'PENDING'])
const processingCopy = computed(() => {
  switch (detail.value?.status) {
    case 'VALIDATING': return { title: '正在校验文件', description: '正在逐行检查数据，完成后自动显示结果。' }
    case 'WRITING': return { title: '校验通过，正在写入', description: '正在保存本次变更，请稍候。' }
    default: return { title: '任务已提交，等待处理', description: '后台即将开始校验，请稍候。' }
  }
})
const bannerType = computed(() => detail.value?.status === 'SUCCESS' ? 'success' : detail.value && isImportTaskFinished(detail.value) ? 'error' : 'info')
const unitLengthDetails = computed(() => {
  const guard = extractUnitLengthGuard(detail.value?.error_message)
  return guard ? formatUnitLengthGuard(guard).details : []
})
const statusMessage = computed(() => {
  const task = detail.value
  if (!task) return ''
  if (task.status === 'FAILED_VALIDATION') return '本次导入全部驳回，未写入数据。请修正异常行后重新上传。'
  if (task.status === 'FAILED_SYSTEM') {
    const guard = extractUnitLengthGuard(task.error_message)
    return guard ? formatUnitLengthGuard(guard).message : task.error_message || '后台处理未完成。请联系管理员核查后再提交，避免重复处理。'
  }
  if (task.status === 'SUCCESS') return importSuccessText(task)
  return `${importProgressText(task)}。关闭窗口不影响后台执行，可稍后从导入记录查看。`
})
function changeSheet(value: string | number) { activeSheet.value = value as ImportSheetKey; page.value = 1 }
function changePageSize(value: number) { pageSize.value = value; page.value = 1 }
</script>

<style scoped>
.task-detail { min-height: 280px; }
.file-heading, .error-heading, .detail-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.file-heading-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; flex-shrink: 0; max-width: 100%; }
.processing-banner { display: flex; align-items: center; gap: 14px; padding: 16px 18px; border: 1px solid var(--el-color-primary-light-7); border-radius: 8px; background: var(--el-color-primary-light-9); }
.processing-icon { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 42px; height: 42px; border-radius: 50%; color: var(--el-color-primary); background: var(--bg-card); }
.processing-banner strong { font-size: 15px; color: var(--text-primary); }
.processing-banner p { margin: 4px 0 0; color: var(--text-secondary); font-size: 13px; line-height: 1.6; }
.file-heading { margin: 16px 0; }
.file-heading h3 { font-size: 18px; overflow-wrap: anywhere; }
.task-stages { margin: 24px 0; }
.validation-progress { margin: 16px 0; font-size: 13px; }
.task-counts { display: grid; grid-template-columns: repeat(4, 1fr); margin: 20px 0 12px; border: 1px solid var(--border-color); border-radius: 8px; background: var(--bg-page); }
.task-counts > div { padding: 14px 20px; border-right: 1px solid var(--border-color); }
.task-counts > div:last-child { border: 0; }
.task-counts span { display: block; color: var(--text-secondary); font-size: 13px; }
.task-counts strong { font-size: 24px; font-variant-numeric: tabular-nums; }
.positive { color: var(--el-color-success); } .negative { color: var(--el-color-danger); }
.unit-length-blockers { margin: 16px 0; padding: 14px 16px; border: 1px solid var(--el-color-danger-light-5); border-radius: 8px; background: var(--el-color-danger-light-9); }
.unit-length-blockers strong { display: block; margin-bottom: 8px; color: var(--el-color-danger); }
.unit-length-blockers ul { margin: 0; padding-left: 20px; }
.unit-length-blockers li + li { margin-top: 6px; }
.sheet-totals, .muted { font-size: 12px; color: var(--text-secondary); }
.sheet-totals { margin-bottom: 12px; }
.error-heading { margin-bottom: 12px; }
.error-heading h4 { font-size: 14px; } .error-heading span { color: var(--text-secondary); font-size: 12px; }
.error-reason { white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
.error-pagination { justify-content: flex-end; margin-top: 16px; overflow-x: auto; }
.detail-actions { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--border-color); }
.original-file { color: var(--el-color-primary); text-decoration: none; }
@media (max-width: 768px) { .task-counts { grid-template-columns: repeat(2, 1fr); } .task-counts > div { padding: 12px; } .file-heading, .error-heading { align-items: flex-start; flex-direction: column; } }
</style>
