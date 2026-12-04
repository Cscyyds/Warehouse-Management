<template>
  <ListTemplate
    title="科目管理"
    layout-key="account-subject"
    show-tree
    tree-perm-endpoint="GET /api/v1/tenant-finance/account-subjects/query"
    :tree-data="subjectTree"
    tree-node-key="subject_id"
    tree-label-key="name"
    v-model:page="pagination.page"
    v-model:page-size="pagination.pageSize"
    :total="pagination.total"
    @tree-node-click="handleTreeNodeClick"
    @tree-refresh="loadTree"
    @page-change="handlePageChange"
  >
    <template #search>
      <el-form :model="searchForm" size="default">
        <el-row :gutter="16">
          <el-col :span="12" :xs="24">
            <el-form-item label="科目名称">
              <el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.name" placeholder="请输入" clearable style="width:100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12" :xs="24">
            <el-form-item label="备注">
              <el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.remark" placeholder="请输入" clearable style="width:100%" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item>
              <el-button type="primary" @click="handleSearch">查询</el-button>
              <el-button @click="handleReset">重置</el-button>
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
    </template>
    <template #actions>
      <el-button v-perm="'POST /api/v1/tenant-finance/account-subjects/create'" type="primary" @click="handleAdd">
        <el-icon><Plus /></el-icon>新增下级科目表
      </el-button>
    </template>
    <template #table>
      <div v-if="selectedNode && !isSearchMode" class="node-breadcrumb">
        <el-icon><FolderOpened /></el-icon>
        <span>{{ selectedNode.name }}</span>
        <el-tag size="small" :type="selectedNode.status === 1 ? 'success' : 'warning'" style="margin-left:8px">
          {{ selectedNode.status === 1 ? '启用' : '停用' }}
        </el-tag>
        <span v-if="selectedNode.remark" class="breadcrumb-remark">— {{ selectedNode.remark }}</span>
        <el-button v-perm="'POST /api/v1/tenant-finance/account-subjects/update'" link size="small" style="margin-left:auto" @click="handleEdit(selectedNode)">编辑此科目</el-button>
      </div>
      <el-table border :data="initialLoading ? skeletonRows : pagedData" :class="{ 'table-skeleton': initialLoading }" stripe size="small" style="width:100%" v-loading="loading && !initialLoading">
        <el-table-column type="index" :index="(idx: number) => (pagination.page - 1) * pagination.pageSize + idx + 1" label="" width="55" align="center" />
        <el-table-column prop="name" label="科目名称" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="cell-link" @click="handleNodeSelect(row)">{{ row.name }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === 1 ? 'success' : 'warning'" size="small">
              {{ row.status === 1 ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">
            <span :class="{ 'cell-empty': !row.remark }">{{ row.remark || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="下级数量" width="90" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.children?.length" type="info" size="small">{{ row.children.length }}</el-tag>
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="created_by_name" label="创建人" width="100" show-overflow-tooltip />
        <el-table-column prop="created_at" label="创建时间" width="170" show-overflow-tooltip>
          <template #default="{ row }">{{ formatTableDate(row.created_at) }}</template>
        </el-table-column>
        <el-table-column class-name="wms-table-actions" label="操作" :width="Math.max(300, Number(global_opt_width) || 0)" fixed="right" align="center">
          <template #default="{ row }">
            <TableRowActions><el-button v-perm="'POST /api/v1/tenant-finance/account-subjects/update'" link type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button v-perm="'POST /api/v1/tenant-finance/account-subjects/update'" link size="small" @click="handleToggleStatus(row)">
              {{ row.status === 1 ? '停用' : '启用' }}
            </el-button>
            <el-button v-perm="'POST /api/v1/tenant-finance/account-subjects/delete'" link type="danger" size="small" @click="handleDelete(row)">删除</el-button></TableRowActions>
          </template>
        </el-table-column>
      </el-table>
    </template>
  </ListTemplate>

  <!-- 新增/编辑对话框 -->
  <el-dialog
    v-model="dialogVisible"
    class="subject-dialog"
    :title="dialogMode === 'add' ? '新增科目' : '编辑科目'"
    width="min(600px, calc(100vw - 32px))"
    :close-on-click-modal="false"
    @closed="resetForm"
  >
    <template #header="{ titleId, titleClass }">
      <div class="subject-dialog__header">
        <span class="subject-dialog__icon" aria-hidden="true">
          <el-icon><DocumentAdd /></el-icon>
        </span>
        <div class="subject-dialog__heading">
          <h2 :id="titleId" :class="titleClass">{{ dialogMode === 'add' ? '新增科目' : '编辑科目' }}</h2>
          <p>{{ dialogMode === 'add' ? '创建财务科目，并设置其在科目树中的归属' : '维护科目名称与备注信息' }}</p>
        </div>
      </div>
    </template>

    <div v-loading="detailLoading" class="subject-dialog__body">
      <section class="subject-form-section" aria-labelledby="subject-form-section-title">
        <div class="subject-form-section__heading">
          <span class="subject-form-section__marker" aria-hidden="true"></span>
          <h3 id="subject-form-section-title">科目信息</h3>
          <span class="subject-form-section__hint">带 * 的为必填项</span>
        </div>

        <el-form
          ref="formRef"
          :disabled="detailLoading || submitting || (dialogMode === 'edit' && !detailLoaded)"
          :model="formData"
          :rules="formRules"
          label-position="top"
          size="large"
        >
          <el-form-item label="科目名称" prop="name">
            <el-input
              v-model="formData.name"
              placeholder="请输入科目名称"
              clearable
              :prefix-icon="Document"
            />
          </el-form-item>

          <el-form-item label="上级科目">
            <el-tree-select
              v-model="formData.parent_id"
              :data="subjectTree"
              :props="{ label: 'name', children: 'children', value: 'subject_id' }"
              placeholder="请选择上级科目"
              clearable
              filterable
              :render-after-expand="false"
              check-strictly
              style="width:100%"
            />
            <p class="subject-field-hint">不选择时，该科目将保存为顶级科目。</p>
          </el-form-item>

          <el-form-item label="备注">
            <el-input
              v-model="formData.remark"
              type="textarea"
              :rows="4"
              resize="vertical"
              placeholder="可填写科目用途、核算范围等补充说明"
            />
          </el-form-item>
        </el-form>
      </section>

      <div class="subject-dialog__tip">
        <el-icon><InfoFilled /></el-icon>
        <span>保存后可在左侧科目树中继续维护下级科目。</span>
      </div>
    </div>

    <template #footer>
      <div class="subject-dialog__footer">
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" :disabled="detailLoading || (dialogMode === 'edit' && !detailLoaded)" @click="handleSubmit">确定</el-button>
      </div>
    </template>
  </el-dialog>

  <!-- 删除预览对话框 -->
  <el-dialog v-model="deletePreviewVisible" title="删除确认" width="480px" :close-on-click-modal="false">
    <div class="delete-preview">
      <el-alert :title="deletePreview?.summary || ''" type="warning" :closable="false" show-icon style="margin-bottom:12px" />
      <template v-if="deletePreview && deletePreview.cascade_count > 0">
        <p class="preview-label">将被级联删除的下级科目：</p>
        <el-table border :data="flattenTree(deletePreview.cascade_items)" size="small" max-height="200">
          <el-table-column prop="name" label="科目名称" show-overflow-tooltip />
          <el-table-column prop="status" label="状态" width="80" align="center">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'warning'" size="small">
                {{ row.status === 1 ? '启用' : '停用' }}
              </el-tag>
            </template>
          </el-table-column>
        </el-table>
      </template>
    </div>
    <template #footer>
      <el-button @click="deletePreviewVisible = false">取消</el-button>
      <el-button type="danger" :loading="submitting" @click="confirmDelete">确认删除</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { onSearchEnter } from '@/utils/searchEnter'
import { ref, reactive, computed, onBeforeUnmount, onMounted } from 'vue'
import { showErrorDialog } from '@/utils/errorFeedback'
import { Plus, FolderOpened, Document, DocumentAdd, InfoFilled } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import {
  getAccountSubjectTreeAll,
  getAccountSubjectDetail,
  searchAccountSubjects,
  createAccountSubject,
  updateAccountSubject,
  deleteAccountSubject,
  getAccountSubjectDeletePreview,
  type AccountSubjectNode,
  type AccountSubjectDeletePreview,
} from '@/api'
import ListTemplate from '@/views/common/ListTemplate.vue'
import { useTableSkeleton } from '@/composables/useTableSkeleton'
import { formatTableDate } from '@/utils/date'
import { global_opt_width } from '@/utils/data'

const subjectTree = ref<AccountSubjectNode[]>([])
const selectedNode = ref<AccountSubjectNode | null>(null)
const loading = ref(false)
/** 首屏骨架：仅首次加载出骨架，翻页/切回标签页仍用遮罩 */
const { initialLoading, skeletonRows } = useTableSkeleton(loading)
const searchForm = reactive({ name: '', remark: '' })
const pagination = reactive({ page: 1, pageSize: 20, total: 0 })

const isSearchMode = computed(() => !!(searchForm.name.trim() || searchForm.remark.trim()))

// 右侧展示的原始列表（未分页）
const currentList = ref<AccountSubjectNode[]>([])

// 客户端分页切片
const pagedData = computed(() => {
  const start = (pagination.page - 1) * pagination.pageSize
  return currentList.value.slice(start, start + pagination.pageSize)
})

// 对话框
const dialogVisible = ref(false)
const dialogMode = ref<'add' | 'edit'>('add')
const submitting = ref(false)
const formRef = ref<FormInstance>()
const editingSubjectId = ref('')
const detailLoading = ref(false)
const detailLoaded = ref(false)
let detailSequence = 0
const pageSession = localStorage.getItem('token')
const formData = reactive({ name: '', parent_id: '' as string | undefined, remark: '' })
const formRules: FormRules = {
  name: [{ required: true, message: '请输入科目名称', trigger: 'blur' }],
}

// 删除预览
const deletePreviewVisible = ref(false)
const deletePreview = ref<AccountSubjectDeletePreview | null>(null)
const pendingDeleteId = ref('')

async function loadTree() {
  loading.value = true
  try {
    const res = await getAccountSubjectTreeAll()
    subjectTree.value = res.data?.items || []
    refreshCurrentList()
  } catch {
    subjectTree.value = []
  } finally {
    loading.value = false
  }
}

function refreshCurrentList() {
  if (selectedNode.value) {
    // 从最新树中重新找选中节点，以同步最新 children
    const found = findNodeById(subjectTree.value, selectedNode.value.subject_id)
    selectedNode.value = found || null
    currentList.value = found?.children || []
  } else {
    currentList.value = subjectTree.value
  }
  pagination.total = currentList.value.length
  pagination.page = 1
}

function findNodeById(nodes: AccountSubjectNode[], id: string): AccountSubjectNode | null {
  for (const node of nodes) {
    if (node.subject_id === id) return node
    if (node.children?.length) {
      const found = findNodeById(node.children, id)
      if (found) return found
    }
  }
  return null
}

async function loadSearch() {
  loading.value = true
  try {
    const fields: string[] = []
    const values: Record<string, string> = {}
    if (searchForm.name.trim()) { fields.push('name'); values['name'] = searchForm.name.trim() }
    if (searchForm.remark.trim()) { fields.push('remark'); values['remark'] = searchForm.remark.trim() }
    const res = await searchAccountSubjects({
      search_field: JSON.stringify(fields),
      search_value: JSON.stringify(values),
      page: pagination.page,
      page_size: pagination.pageSize,
    })
    // 搜索返回剪枝树，展平后展示
    currentList.value = flattenTree(res.data?.items || [])
    pagination.total = res.data?.total ?? 0
  } catch {
    currentList.value = []
    pagination.total = 0
  } finally {
    loading.value = false
  }
}

function handlePageChange() {
  if (isSearchMode.value) loadSearch()
  // 本地分页无需重新请求
}

function handleSearch() {
  pagination.page = 1
  selectedNode.value = null
  loadSearch()
}

function handleReset() {
  Object.assign(searchForm, { name: '', remark: '' })
  selectedNode.value = null
  loadTree()
}

function handleTreeNodeClick(node: AccountSubjectNode) {
  Object.assign(searchForm, { name: '', remark: '' })
  selectedNode.value = node
  currentList.value = node.children || []
  pagination.total = currentList.value.length
  pagination.page = 1
}

/** 点击右侧列表中的科目名称，切换左侧树并展示其子级 */
function handleNodeSelect(row: AccountSubjectNode) {
  if (row.children?.length) {
    handleTreeNodeClick(row)
  } else {
    handleEdit(row)
  }
}

function handleAdd() {
  resetForm()
  dialogMode.value = 'add'
  formData.parent_id = selectedNode.value?.subject_id || ''
  dialogVisible.value = true
}

async function handleEdit(row: AccountSubjectNode) {
  resetForm()
  dialogMode.value = 'edit'
  const subjectId = row.subject_id
  editingSubjectId.value = subjectId
  dialogVisible.value = true
  detailLoading.value = true
  const sequence = ++detailSequence
  const current = () => sequence === detailSequence && dialogVisible.value
    && editingSubjectId.value === subjectId && localStorage.getItem('token') === pageSession
  try {
    const { data } = await getAccountSubjectDetail(subjectId)
    if (!current()) return
    if (!data || data.subject_id !== subjectId) throw new Error('科目详情与当前对象不一致')
    Object.assign(formData, {
      name: data.name,
      parent_id: (!data.parent_id || data.parent_id === '0') ? '' : data.parent_id,
      remark: data.remark || '',
    })
    detailLoaded.value = true
  } catch (error: any) {
    if (current() && error?.response?.status !== 403 && !error?.__handledMessage) showErrorDialog('加载科目详情失败，请关闭后重试')
  } finally {
    if (sequence === detailSequence) detailLoading.value = false
  }
}

function resetForm() {
  detailSequence++
  detailLoading.value = false
  detailLoaded.value = false
  formRef.value?.clearValidate()
  Object.assign(formData, { name: '', parent_id: '', remark: '' })
  editingSubjectId.value = ''
}

async function handleSubmit() {
  if (!dialogVisible.value || submitting.value || detailLoading.value || (dialogMode.value === 'edit' && !detailLoaded.value)) return
  const sequence = detailSequence
  submitting.value = true
  try {
    await formRef.value?.validate()
    if (sequence !== detailSequence || !dialogVisible.value || localStorage.getItem('token') !== pageSession
      || detailLoading.value || (dialogMode.value === 'edit' && !detailLoaded.value)) return
    const parentId = formData.parent_id || undefined
    if (dialogMode.value === 'add') {
      await createAccountSubject({ name: formData.name, parent_id: parentId, remark: formData.remark || undefined })
      ElMessage.success('科目创建成功')
    } else {
      await updateAccountSubject(editingSubjectId.value, { name: formData.name, remark: formData.remark || undefined })
      ElMessage.success('科目更新成功')
    }
    dialogVisible.value = false
    loadTree()
  } finally {
    submitting.value = false
  }
}

async function handleToggleStatus(row: AccountSubjectNode) {
  try {
    await updateAccountSubject(row.subject_id, { status: row.status === 1 ? 0 : 1 })
    ElMessage.success(row.status === 1 ? '已停用' : '已启用')
    loadTree()
  } catch {}
}

async function handleDelete(row: AccountSubjectNode) {
  pendingDeleteId.value = row.subject_id
  try {
    const res = await getAccountSubjectDeletePreview(row.subject_id)
    deletePreview.value = res.data
    deletePreviewVisible.value = true
  } catch {}
}

async function confirmDelete() {
  submitting.value = true
  try {
    await deleteAccountSubject(pendingDeleteId.value)
    ElMessage.success('删除成功')
    deletePreviewVisible.value = false
    loadTree()
  } finally {
    submitting.value = false
  }
}

function flattenTree(nodes: AccountSubjectNode[]): AccountSubjectNode[] {
  const result: AccountSubjectNode[] = []
  function walk(list: AccountSubjectNode[]) {
    for (const node of list) {
      result.push(node)
      if (node.children?.length) walk(node.children)
    }
  }
  walk(nodes)
  return result
}

onMounted(loadTree)
onBeforeUnmount(() => { detailSequence++ })
</script>

<style scoped>
.cell-empty { color: var(--text-tertiary); }
.node-breadcrumb {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: var(--bg-page);
  border-radius: var(--radius-sm);
  margin-bottom: 10px;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
}
.breadcrumb-remark { color: var(--text-secondary); font-weight: 400; font-size: 13px; }
.delete-preview .preview-label { font-size: 13px; color: var(--el-text-color-regular); margin: 0 0 8px; }
:deep(.el-table--small .el-table__cell) { padding: 8px 12px !important; }
:deep(.el-table--small th.el-table__cell) { padding: 10px 12px !important; }

/* 科目表单弹窗：沿用 WMS 设计令牌，强化标题层级与表单留白 */
.subject-dialog :deep(.el-dialog__header) {
  padding: 24px 28px 20px !important;
}
.subject-dialog__header {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  padding-right: 24px;
}
.subject-dialog__icon {
  display: grid;
  flex: none;
  width: 44px;
  height: 44px;
  place-items: center;
  border: 1px solid var(--primary-border);
  border-radius: var(--radius-md);
  background: var(--primary-bg);
  color: var(--primary);
  font-size: 22px;
}
.subject-dialog__heading { min-width: 0; }
.subject-dialog__heading h2 {
  margin: 0;
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 600;
  line-height: 1.4;
}
.subject-dialog__heading p {
  margin: 4px 0 0;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.5;
}
.subject-dialog :deep(.el-dialog__body) {
  padding: 22px 28px 24px !important;
}
.subject-form-section {
  padding: 20px 20px 2px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--bg-page) 48%, var(--bg-white));
  box-shadow: var(--shadow-xs);
}
.subject-form-section__heading {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
}
.subject-form-section__marker {
  flex: none;
  width: 4px;
  height: 16px;
  border-radius: 2px;
  background: var(--primary);
}
.subject-form-section__heading h3 {
  margin: 0;
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.5;
}
.subject-form-section__hint {
  margin-left: auto;
  color: var(--text-secondary);
  font-size: 12px;
}
.subject-form-section :deep(.el-form-item) {
  margin-bottom: 22px !important;
}
.subject-form-section :deep(.el-form-item__label) {
  margin-bottom: 8px;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 600;
  line-height: 22px;
}
.subject-form-section :deep(.el-input__inner) {
  font-size: 15px;
}
.subject-form-section :deep(.el-select__wrapper) {
  min-height: 40px;
}
.subject-form-section :deep(.el-textarea__inner) {
  padding: 10px 12px;
  font-size: 15px;
  line-height: 1.7;
}
.subject-field-hint {
  margin: 6px 0 0;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
}
.subject-dialog__tip {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 16px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--primary-bg);
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.7;
}
.subject-dialog__tip .el-icon {
  flex: none;
  margin-top: 2px;
  color: var(--primary);
  font-size: 14px;
}
.subject-dialog :deep(.el-dialog__footer) {
  padding: 16px 28px 20px !important;
}
.subject-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
.subject-dialog__footer .el-button {
  min-width: 88px;
}

@media (max-width: 1024px) {
  .subject-dialog :deep(.el-dialog__header) { padding: 20px 20px 16px !important; }
  .subject-dialog :deep(.el-dialog__body) { padding: 18px 20px 20px !important; }
  .subject-dialog :deep(.el-dialog__footer) { padding: 14px 20px 18px !important; }
}

@media (max-width: 600px) {
  .subject-dialog :deep(.el-dialog__header) { padding: 18px 16px 14px !important; }
  .subject-dialog__header { gap: 10px; padding-right: 20px; }
  .subject-dialog__icon { width: 38px; height: 38px; font-size: 19px; }
  .subject-dialog__heading h2 { font-size: 17px; }
  .subject-dialog__heading p { font-size: 12px; }
  .subject-dialog :deep(.el-dialog__body) { padding: 16px !important; }
  .subject-form-section { padding: 16px 14px 0; }
  .subject-form-section__heading { margin-bottom: 16px; }
  .subject-form-section__hint { font-size: 11px; }
  .subject-dialog :deep(.el-dialog__footer) { padding: 14px 16px 16px !important; }
}
</style>
