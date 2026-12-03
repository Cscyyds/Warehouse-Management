<template>
  <ListTemplate
    title="字典数据"
    :loading="loading && !initialLoading"
    v-model:page="pagination.page"
    v-model:page-size="pagination.pageSize"
    :total="pagination.total"
    @page-change="loadData"
    @add="handleAdd"
  >
    <template #search>
      <el-form :model="searchForm" inline size="default">
        <el-form-item label="字典标签"><el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.label" placeholder="请输入" clearable style="width:130px" /></el-form-item>
        <el-form-item label="状态">
          <el-select v-model="searchForm.status" placeholder="请选择" clearable style="width:90px">
            <el-option label="正常" value="正常" />
            <el-option label="停用" value="停用" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </template>
    <template #actions>
      <el-button @click="handleBack"><el-icon><Back /></el-icon>返回</el-button>
      <el-button type="primary" @click="handleAdd"><el-icon><Plus /></el-icon>新增</el-button>
    </template>
    <template #table>
      <el-table border :data="initialLoading ? skeletonRows : tableData" :class="{ 'table-skeleton': initialLoading }" stripe size="small" style="width:100%" row-class-name="table-row" @sort-change="handleSortChange">
        <el-table-column type="selection" width="40" />
        <el-table-column type="index" :index="(idx: number) => (pagination.page - 1) * pagination.pageSize + idx + 1" label="" width="55" align="center" />
        <el-table-column prop="label" label="字典标签" min-width="130" sortable="custom">
          <template #default="{ row }">
            <span class="cell-link" @click="handleEdit(row)">{{ row.label }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="value" label="字典键值" show-overflow-tooltip min-width="130" sortable="custom" />
        <el-table-column prop="sort" label="排序号" show-overflow-tooltip width="80" align="center" sortable="custom" />
        <el-table-column prop="isSystem" label="系统内置" width="90" align="center" sortable="custom">
          <template #default="{ row }">
            <el-tag :type="row.isSystem ? 'danger' : 'info'" size="small">{{ row.isSystem ? '是' : '否' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="updateTime" label="更新时间" width="160" sortable="custom" show-overflow-tooltip>
          <template #default="{ row }">{{ formatTableDate(row.updateTime) }}</template>
        </el-table-column>
        <el-table-column prop="remark" label="备注信息" min-width="140" show-overflow-tooltip sortable="custom">
          <template #default="{ row }"><span :class="{ 'cell-empty': !row.remark }">{{ row.remark || '-' }}</span></template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="70" align="center" sortable="custom">
          <template #default="{ row }">
            <el-tag :type="row.status === '正常' ? 'success' : 'info'" size="small">{{ row.status }}</el-tag>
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
import { ref, reactive, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Back, Plus } from '@element-plus/icons-vue'
import { getDictDataList, deleteDictData, type DictDataItem } from '@/api'
import ListTemplate from '@/views/common/ListTemplate.vue'
import { useTableSkeleton } from '@/composables/useTableSkeleton'
import { useTableSort } from '@/composables/useTableSort'
import { formatTableDate } from '@/utils/date'
import { global_opt_width } from '@/utils/data'

const router = useRouter()
const route = useRoute()
const loading = ref(false)
/** 首屏骨架：仅首次加载出骨架，翻页/切回标签页仍用遮罩 */
const { initialLoading, skeletonRows } = useTableSkeleton(loading)
const dictId = (route.query.dictId as string) || ''
const dictType = (route.query.dictType as string) || ''
const tableData = ref<DictDataItem[]>([])

const searchForm = reactive({ label: '', status: '' })
const pagination = reactive({ page: 1, pageSize: 20, total: 0 })
const { sortBy, sortOrder, handleSortChange } = useTableSort(loadData)

async function loadData() {
  loading.value = true
  try {
    const params = { ...searchForm, dictId, dictType, page: pagination.page, page_size: pagination.pageSize, pageSize: pagination.pageSize, sort_by: sortBy.value || undefined, sort_order: sortOrder.value || undefined }
    const res = await getDictDataList(params)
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
function handleReset() { Object.assign(searchForm, { label: '', status: '' }); handleSearch() }
function handleBack() { router.push('/system/dict') }
function handleAdd() { router.push({ path: '/common/add', query: { type: 'dictData', dictId, dictType } }) }
function handleEdit(row: DictDataItem) {
  sessionStorage.setItem('editData:dictData', JSON.stringify(row))
  router.push({ path: '/common/add', query: { type: 'dictData', id: row.id, dictId, dictType, mode: 'edit' } })
}

async function handleDelete(row: DictDataItem) {
  try {
    await confirmAction(`确认删除字典数据「${row.label}」？`, '提示', { confirmButtonText: '确认删除', type: 'warning' })
    await deleteDictData(row.id)
    ElMessage.success('删除成功')
    loadData()
  } catch {}
}

onMounted(() => { loadData() })
</script>

<style scoped>
.cell-empty { color: var(--text-tertiary); }
</style>
