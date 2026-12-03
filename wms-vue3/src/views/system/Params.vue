<template>
  <ListTemplate
    title="参数设置"
    :loading="loading && !initialLoading"
    v-model:page="pagination.page"
    v-model:page-size="pagination.pageSize"
    :total="pagination.total"
    @page-change="loadData"
    @add="handleAdd"
  >
    <template #search>
      <el-form :model="searchForm" inline size="default">
        <el-form-item label="参数名称"><el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.paramName" placeholder="请输入" clearable style="width:140px" /></el-form-item>
        <el-form-item label="参数键名"><el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.paramKey" placeholder="请输入" clearable style="width:140px" /></el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </template>
    <template #actions>
      <el-button type="danger" plain @click="handleClearCache">
        <el-icon><Delete /></el-icon>清除全部缓存
      </el-button>
      <el-button type="primary" @click="handleAdd"><el-icon><Plus /></el-icon>新增</el-button>
    </template>
    <template #table>
      <el-table border :data="initialLoading ? skeletonRows : tableData" :class="{ 'table-skeleton': initialLoading }" stripe size="small" style="width:100%" row-class-name="table-row">
        <el-table-column type="selection" width="40" />
        <el-table-column type="index" :index="(idx: number) => (pagination.page - 1) * pagination.pageSize + idx + 1" label="" width="55" align="center" />
        <el-table-column prop="paramName" label="参数名称" min-width="160" show-overflow-tooltip />
        <el-table-column prop="paramKey" label="参数键名" min-width="180" show-overflow-tooltip />
        <el-table-column prop="paramValue" label="参数键值" min-width="160" show-overflow-tooltip />
        <el-table-column prop="isSystem" label="系统参数" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.isSystem ? 'danger' : 'info'" size="small">{{ row.isSystem ? '是' : '否' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column class-name="wms-table-actions" label="操作" :width="Math.max(300, Number(global_opt_width) || 0)" fixed="right" align="center">
          <template #default="{ row }">
            <TableRowActions><el-button link type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button link type="danger" size="small" @click="handleDelete(row)">删除</el-button></TableRowActions>
          </template>
        </el-table-column>
      </el-table>
    </template>
  </ListTemplate>
</template>

<script setup lang="ts">
import { onSearchEnter } from '@/utils/searchEnter'
import { confirmAction } from '@/utils/actionDialog'
import { global_opt_width } from '@/utils/data'
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Delete, Plus } from '@element-plus/icons-vue'
import { getParamList, deleteParam, clearParamCache, type ParamItem } from '@/api'
import ListTemplate from '@/views/common/ListTemplate.vue'
import { useTableSkeleton } from '@/composables/useTableSkeleton'
import { useTableSort } from '@/composables/useTableSort'

const router = useRouter()
const loading = ref(false)
/** 首屏骨架：仅首次加载出骨架，翻页/切回标签页仍用遮罩 */
const { initialLoading, skeletonRows } = useTableSkeleton(loading)
const tableData = ref<ParamItem[]>([])

const searchForm = reactive({ paramName: '', paramKey: '' })
const pagination = reactive({ page: 1, pageSize: 20, total: 0 })
const { sortBy, sortOrder, handleSortChange } = useTableSort(loadData)

async function loadData() {
  loading.value = true
  try {
    const params = { ...searchForm, page: pagination.page, page_size: pagination.pageSize, pageSize: pagination.pageSize, sort_by: sortBy.value || undefined, sort_order: sortOrder.value || undefined }
    const res = await getParamList(params)
    tableData.value = res.data.list
    pagination.total = res.data.total
  } catch {
    tableData.value = []
    pagination.total = 0
  } finally {
    loading.value = false
  }
}

function handleSearch() { pagination.page = 1; loadData() }
function handleReset() { Object.assign(searchForm, { paramName: '', paramKey: '' }); handleSearch() }
function handleAdd() { router.push({ path: '/common/add', query: { type: 'params' } }) }
function handleEdit(row: ParamItem) {
  sessionStorage.setItem('editData:params', JSON.stringify(row))
  router.push({ path: '/common/add', query: { type: 'params', id: row.id, mode: 'edit' } })
}

async function handleDelete(row: ParamItem) {
  try {
    await confirmAction(`确认删除参数「${row.paramName}」？`, '提示', { confirmButtonText: '确认删除', type: 'warning' })
    await deleteParam(row.id)
    ElMessage.success('删除成功')
    loadData()
  } catch {}
}

async function handleClearCache() {
  try {
    await confirmAction('确认清除全部参数缓存？', '提示', { confirmButtonText: '确认清除', type: 'warning' })
    await clearParamCache()
    ElMessage.success('缓存已清除')
  } catch {}
}

onMounted(() => { loadData() })
</script>

