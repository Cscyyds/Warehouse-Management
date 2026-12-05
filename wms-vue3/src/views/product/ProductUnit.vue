<template>
  <ListTemplate
    title="计量单位"
    v-model:page="pagination.page"
    v-model:page-size="pagination.pageSize"
    :total="pagination.total"
    @page-change="loadData"
    @add="handleAdd"
  >
    <template #search>
      <el-form :model="searchForm" inline size="default">
        <el-form-item label="单位名称"><el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.unit_name" placeholder="请输入" clearable style="width:160px" /></el-form-item>
        <el-form-item label="状态">
          <el-select v-model="searchForm.status" placeholder="请选择" clearable style="width:120px">
            <el-option label="启用" :value="1" />
            <el-option label="停用" :value="0" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </template>
    <template #actions>
      <el-button v-perm="'POST /api/v1/tenant-units/create'" type="primary" @click="handleAdd"><el-icon><Plus /></el-icon>新增</el-button>
    </template>
    <template #table>
      <el-table border :data="initialLoading ? skeletonRows : tableData" :class="{ 'table-skeleton': initialLoading }" stripe size="small" style="width:100%" row-class-name="table-row" v-loading="loading && !initialLoading" @sort-change="handleSortChange">
        <el-table-column type="index" :index="(idx: number) => (pagination.page - 1) * pagination.pageSize + idx + 1" label="" width="55" align="center" />
        <el-table-column prop="unit_name" label="单位名称" min-width="140" sortable="custom">
          <template #default="{ row }">
            <span v-perm="'GET /api/v1/tenant-units/detail'" class="cell-link" @click="handleEdit(row)">{{ row.unit_name }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100" align="center" sortable="custom">
          <template #default="{ row }">
            <el-tag :type="row.status === 1 ? 'success' : 'info'" size="small">{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="160" show-overflow-tooltip sortable="custom" />
        <el-table-column prop="updated_at" label="更新时间" width="170" sortable="custom" show-overflow-tooltip>
          <template #default="{ row }">{{ formatTableDate(row.updated_at) }}</template>
        </el-table-column>
        <el-table-column class-name="wms-table-actions" label="操作" :width="Math.max(300, Number(global_opt_width) || 0)" fixed="right" align="center">
          <template #default="{ row }">
            <TableRowActions><el-button v-perm="'POST /api/v1/tenant-units/update'" link type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button v-perm="'POST /api/v1/tenant-units/delete'" link type="danger" size="small" @click="handleDelete(row)">删除</el-button></TableRowActions>
          </template>
        </el-table-column>
      </el-table>
    </template>
  </ListTemplate>

  <!-- 删除预览弹窗 -->
  <UnitDeletePreviewDialog
    v-model="deleteDialogVisible"
    :unit="deleteTarget"
    @success="handleDeleteSuccess"
  />
</template>

<script setup lang="ts">
import { onSearchEnter } from '@/utils/searchEnter'
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { getProductUnitList, searchProductUnit, deleteProductUnit, type ProductUnitItem } from '@/api'
import ListTemplate from '@/views/common/ListTemplate.vue'
import { useTableSkeleton } from '@/composables/useTableSkeleton'
import UnitDeletePreviewDialog from './UnitDeletePreviewDialog.vue'
import { useTableSort } from '@/composables/useTableSort'
import { formatTableDate } from '@/utils/date'
import { global_opt_width } from '@/utils/data'

const router = useRouter()
const tableData = ref<ProductUnitItem[]>([])
const loading = ref(false)
/** 首屏骨架：仅首次加载出骨架，翻页/切回标签页仍用遮罩 */
const { initialLoading, skeletonRows } = useTableSkeleton(loading)
const searchForm = reactive({ unit_name: '', status: '' as number | string })
const pagination = reactive({ page: 1, pageSize: 20, total: 0 })
const { sortBy, sortOrder, handleSortChange } = useTableSort(loadData)
const deleteDialogVisible = ref(false)
const deleteTarget = ref<ProductUnitItem | null>(null)

async function loadData() {
  loading.value = true
  try {
    const hasSearch = searchForm.unit_name.trim() || searchForm.status !== ''
    let res
    if (hasSearch) {
      const fields: string[] = []
      const values: Record<string, unknown> = {}
      if (searchForm.unit_name.trim()) {
        fields.push('unit_name')
        values['unit_name'] = searchForm.unit_name.trim()
      }
      if (searchForm.status !== '') {
        fields.push('status')
        values['status'] = Number(searchForm.status)
      }
      res = await searchProductUnit({
        search_field: JSON.stringify(fields),
        search_value: JSON.stringify(values),
        page: pagination.page,
        page_size: pagination.pageSize,
        sort_by: sortBy.value || undefined,
        sort_order: sortOrder.value || undefined,
      })
    } else {
      res = await getProductUnitList({ page: pagination.page, page_size: pagination.pageSize, sort_by: sortBy.value || undefined, sort_order: sortOrder.value || undefined })
    }
    tableData.value = res.data.unit || []
    pagination.total = res.data.total ?? 0
  } catch {
    tableData.value = []
    pagination.total = 0
  } finally {
    loading.value = false
  }
}

function handleSearch() { pagination.page = 1; loadData() }
function handleReset() { Object.assign(searchForm, { unit_name: '', status: '' }); handleSearch() }
function handleAdd() { router.push({ path: '/common/add', query: { type: 'productUnit' } }) }
function handleEdit(row: ProductUnitItem) {
  sessionStorage.setItem('editData:productUnit', JSON.stringify(row))
  router.push({ path: '/common/add', query: { type: 'productUnit', id: row.unit_id, mode: 'edit' } })
}

function handleDelete(row: ProductUnitItem) {
  deleteTarget.value = row
  deleteDialogVisible.value = true
}

function handleDeleteSuccess() {
  deleteDialogVisible.value = false
  deleteTarget.value = null
  loadData()
}

onMounted(() => { loadData() })
</script>

<style scoped>
.cell-empty { color: var(--text-tertiary); }
</style>
