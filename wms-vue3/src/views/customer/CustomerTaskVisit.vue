<template>
  <ListTemplate
    title="拜访任务单"
    v-model:page="pagination.page"
    v-model:page-size="pagination.pageSize"
    :total="pagination.total"
    :loading="loading && !initialLoading"
    @page-change="loadData"
    @add="handleAdd"
  >
    <template #search>
      <el-form :model="searchForm" inline size="default">
        <el-form-item label="客户名称"><el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.customerName" placeholder="请输入" clearable style="width:140px" /></el-form-item>
        <el-form-item label="任务类型">
          <el-select v-model="searchForm.taskType" placeholder="请选择" clearable style="width:110px">
            <el-option label="上门拜访" value="上门拜访" />
            <el-option label="电话回访" value="电话回访" />
            <el-option label="视频会议" value="视频会议" />
            <el-option label="其他" value="其他" />
          </el-select>
        </el-form-item>
        <el-form-item label="审核状态">
          <el-select v-model="searchForm.auditStatus" placeholder="请选择" clearable style="width:160px">
            <el-option label="未完成" value="0" />
            <el-option label="审核通过" value="1" />
            <el-option label="待审核（已完成）" value="2" />
            <el-option label="已驳回" value="3" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </template>
    <template #actions>
      <el-button v-perm="'POST /api/v1/tenant-visit-tasks/audit'" :disabled="!selectionRows.length" :loading="batchAuditing" @click="handleBatchAudit">批量审核</el-button>
      <el-button v-perm="'POST /api/v1/tenant-visit-tasks'" type="primary" @click="handleAdd"><el-icon><Plus /></el-icon>新增</el-button>
    </template>
    <template #table>
      <p class="visit-audit-hint">销售员在个人中心的我的拜访任务中完成拜访后，管理员才可审核；批量审核仅处理勾选的已完成任务。</p>
      <el-table border :data="initialLoading ? skeletonRows : tableData" :class="{ 'table-skeleton': initialLoading }" stripe size="small" style="width:100%" row-class-name="table-row" @selection-change="handleSelectionChange" @sort-change="handleSortChange">
        <el-table-column type="selection" width="40" />
        <el-table-column type="index" :index="(idx: number) => (pagination.page - 1) * pagination.pageSize + idx + 1" label="" width="55" align="center" />
        <el-table-column prop="customer_name" label="客户" min-width="150" show-overflow-tooltip sortable="custom">
          <template #default="{ row }">
            <span v-perm="'GET /api/v1/tenant-visit-tasks/detail'" class="cell-link" @click="handleEdit(row)">{{ row.customer_name }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="contact_name" label="联系人" min-width="90" show-overflow-tooltip sortable="custom" />
        <el-table-column prop="contact_phone" label="电话" min-width="120" show-overflow-tooltip sortable="custom" />
        <el-table-column prop="visit_address" label="拜访地址" min-width="160" show-overflow-tooltip sortable="custom">
          <template #default="{ row }"><span :class="{ 'cell-empty': !row.visit_address }">{{ row.visit_address || '-' }}</span></template>
        </el-table-column>
        <el-table-column prop="task_type_name" column-key="task_type" label="任务类型" min-width="100" show-overflow-tooltip sortable="custom" />
        <el-table-column prop="salesman_user_name" label="销售员" min-width="90" show-overflow-tooltip sortable="custom" />
        <el-table-column prop="visit_time" label="拜访时间" width="160" sortable="custom" show-overflow-tooltip>
          <template #default="{ row }">{{ formatTableDate(row.visit_time) }}</template>
        </el-table-column>
        <el-table-column prop="complete_time" label="完成时间" width="160" sortable="custom" show-overflow-tooltip>
          <template #default="{ row }"><span :class="{ 'cell-empty': !row.complete_time }">{{ formatTableDate(row.complete_time) }}</span></template>
        </el-table-column>
        <el-table-column prop="audit_status" label="审核状态" width="150" align="center" sortable="custom">
          <template #default="{ row }">
            <el-tag :type="auditTagType(row.audit_status)" size="small">{{ auditStatusLabel(row.audit_status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="70" align="center" sortable="custom">
          <template #default="{ row }">
            <el-tag :type="row.status === 1 ? 'success' : 'info'" size="small">{{ row.status === 1 ? '正常' : '停用' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column class-name="wms-table-actions" label="操作" :width="Math.max(300, Number(global_opt_width) || 0)" fixed="right" align="center">
          <template #default="{ row }">
            <TableRowActions><el-button v-perm="'POST /api/v1/tenant-visit-tasks/update'" link type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button data-wms-overflow="true" v-perm="'POST /api/v1/tenant-visit-tasks/audit'" link type="success" size="small" :disabled="!canAudit(row)" :title="auditDisabledReason(row)" @click="handleAudit(row, 1)">审核</el-button>
            <el-button data-wms-overflow="true" v-perm="'POST /api/v1/tenant-visit-tasks/audit'" link type="warning" size="small" :disabled="!canAudit(row)" :title="auditDisabledReason(row)" @click="handleAudit(row, 3)">驳回</el-button>
            <el-button v-perm="'POST /api/v1/tenant-visit-tasks/delete'" link type="danger" size="small" @click="handleDelete(row)">删除</el-button></TableRowActions>
          </template>
        </el-table-column>
      </el-table>
    </template>
  </ListTemplate>
</template>

<script setup lang="ts">
import { onSearchEnter } from '@/utils/searchEnter'
import { confirmAction, promptAction } from '@/utils/actionDialog'
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { getVisitTaskList, searchVisitTasks, auditVisitTask, deleteVisitTask, type VisitTaskItem } from '@/api'
import ListTemplate from '@/views/common/ListTemplate.vue'
import { useTableSkeleton } from '@/composables/useTableSkeleton'
import { useTableSort } from '@/composables/useTableSort'
import { formatTableDate } from '@/utils/date'
import { global_opt_width } from '@/utils/data'

const router = useRouter()
const tableData = ref<VisitTaskItem[]>([])
const selectionRows = ref<VisitTaskItem[]>([])
const searchForm = reactive({ customerName: '', taskType: '', auditStatus: '' })
const batchAuditing = ref(false)
const pagination = reactive({ page: 1, pageSize: 20, total: 0 })
const { sortBy, sortOrder, handleSortChange } = useTableSort(loadData)
const loading = ref(false)
/** 首屏骨架：仅首次加载出骨架，翻页/切回标签页仍用遮罩 */
const { initialLoading, skeletonRows } = useTableSkeleton(loading)

function canAudit(row: VisitTaskItem): boolean {
  return Number(row.audit_status) === 2
}

function auditDisabledReason(row: VisitTaskItem): string {
  if (canAudit(row)) return ''
  return Number(row.audit_status) === 0
    ? '销售员需先在个人中心的我的拜访任务中完成拜访，才能审核'
    : '仅已完成、待审核的拜访任务可审核或驳回'
}

function auditStatusLabel(status: number): string {
  const map: Record<number, string> = { 0: '未完成', 1: '审核通过', 2: '待审核（已完成）', 3: '已驳回' }
  return map[Number(status)] || '未知'
}

function auditTagType(status: number): 'success' | 'danger' | 'warning' | 'info' {
  if (status === 1) return 'success'
  if (status === 3) return 'danger'
  if (status === 2) return 'warning'
  return 'info'
}

async function loadData() {
  loading.value = true
  try {
    let res
    if (searchForm.customerName || searchForm.taskType || searchForm.auditStatus) {
      const searchField: string[] = []
      const searchValue: Record<string, unknown> = {}
      if (searchForm.customerName) {
        searchField.push('customer_name')
        searchValue.customer_name = searchForm.customerName
      }
      if (searchForm.taskType) {
        searchField.push('task_type_name')
        searchValue.task_type_name = searchForm.taskType
      }
      if (searchForm.auditStatus) {
        searchField.push('audit_status')
        searchValue.audit_status = Number(searchForm.auditStatus)
      }
      res = await searchVisitTasks({
        search_field: JSON.stringify(searchField),
        search_value: JSON.stringify(searchValue),
        page: pagination.page,
        page_size: pagination.pageSize,
        sort_by: sortBy.value || undefined,
        sort_order: sortOrder.value || undefined,
      })
    } else {
      res = await getVisitTaskList({
        page: pagination.page,
        page_size: pagination.pageSize,
        sort_by: sortBy.value || undefined,
        sort_order: sortOrder.value || undefined,
      })
    }
    tableData.value = res.data.visit_task
    pagination.total = res.data.total
  } catch {
    tableData.value = []
    pagination.total = 0
  } finally {
    loading.value = false
  }
}

function handleSearch() { pagination.page = 1; loadData() }
function handleReset() { Object.assign(searchForm, { customerName: '', taskType: '', auditStatus: '' }); handleSearch() }
function handleSelectionChange(val: VisitTaskItem[]) { selectionRows.value = val }
function handleAdd() { router.push('/customer/task/visit/add') }
function handleEdit(row: VisitTaskItem) {
  sessionStorage.setItem('editData:customerVisit', JSON.stringify(row))
  router.push({ path: '/common/add', query: { type: 'customerVisit', id: row.visit_task_id, mode: 'edit' } })
}

async function handleAudit(row: VisitTaskItem, status: number) {
  if (!canAudit(row)) { ElMessage.warning(auditDisabledReason(row)); return }
  const label = status === 1 ? '通过' : '驳回'
  try {
    const { value } = await promptAction(`请填写${label}该拜访任务的审核内容`, '审核确认', { inputValidator: (value: string) => (!!value.trim() && value.trim().length <= 1000) || '请输入1至1000字审核内容' })
    await auditVisitTask({ visit_task_ids: [row.visit_task_id], audit_status: status, audit_content: value })
    ElMessage.success(`${label}成功`)
    loadData()
  } catch {}
}

async function handleBatchAudit() {
  const pending = selectionRows.value.filter(canAudit)
  if (!pending.length) { ElMessage.warning('请选择已完成的拜访任务；未完成任务需由销售员在个人中心的我的拜访任务中先完成拜访'); return }
  const skipped = selectionRows.value.length - pending.length
  let auditContent = ''
  try {
    const { value } = await promptAction(`确认审核选中的 ${pending.length} 条拜访任务${skipped ? `（另有 ${skipped} 条非待审核已跳过）` : ''}？`, '批量审核', { confirmButtonText: '确认审核', inputValidator: (value: string) => (!!value.trim() && value.trim().length <= 1000) || '请输入1至1000字审核内容' })
    auditContent = value
  } catch { return }
  batchAuditing.value = true
  try {
    await auditVisitTask({ visit_task_ids: pending.map(r => r.visit_task_id), audit_status: 1, audit_content: auditContent })
    selectionRows.value = []
    ElMessage.success(`批量审核成功 ${pending.length} 条`)
    loadData()
  } catch { selectionRows.value = [] } finally { batchAuditing.value = false }
}

async function handleDelete(row: VisitTaskItem) {
  try {
    await confirmAction(`确认删除拜访任务单「${row.visit_task_id}」？`, '提示', { confirmButtonText: '确认删除', type: 'warning' })
    await deleteVisitTask(row.visit_task_id)
    ElMessage.success('删除成功')
    loadData()
  } catch {}
}

onMounted(() => { loadData() })
</script>

<style scoped>
.visit-audit-hint { margin: 0 0 12px; color: var(--text-secondary); font-size: 13px; }
.cell-empty { color: var(--text-tertiary); }
</style>
