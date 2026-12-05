<!-- 打印机配置：本地型号只读，租户云设备独立维护。 -->
<template>
  <el-radio-group v-model="printMode" style="margin-bottom:16px">
    <el-radio-button value="LOCAL">本地打印</el-radio-button>
    <el-radio-button value="CLOUD">云打印</el-radio-button>
  </el-radio-group>
  <CloudPrinterSettings v-if="printMode === 'CLOUD'" />
  <ListTemplate v-else
    title="打印机型号"
    v-model:page="pagination.page"
    v-model:page-size="pagination.pageSize"
    :total="pagination.total"
    :loading="loading && !initialLoading"
    :show-add="false"
    @page-change="loadData"
  >
    <template #search>
      <el-form :model="searchForm" inline size="default">
        <el-form-item label="型号名称"><el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.model_name" placeholder="请输入" clearable style="width:160px" /></el-form-item>
        <el-form-item label="品牌"><el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.brand" placeholder="请输入" clearable style="width:120px" /></el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </template>
    <template #actions>
      <el-button @click="loadData"><el-icon><Refresh /></el-icon>刷新</el-button>
    </template>
    <template #table>
      <el-table border :data="initialLoading ? skeletonRows : tableData" :class="{ 'table-skeleton': initialLoading }" stripe size="small" style="width:100%" row-class-name="table-row" @sort-change="handleSortChange">
        <el-table-column type="index" :index="(idx: number) => (pagination.page - 1) * pagination.pageSize + idx + 1" label="" width="55" align="center" />
        <el-table-column prop="model_name" label="型号名称" min-width="180">
          <template #default="{ row }">
            <span v-perm="'GET /api/v1/tenant-printer-models/detail'" class="cell-link" @click="handleViewDetail(row)">{{ row.model_name }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="brand" label="品牌" width="90" show-overflow-tooltip />
        <el-table-column label="打印模式" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">{{ joinList(row.supported_print_modes) }}</template>
        </el-table-column>
        <el-table-column label="纸张类型" min-width="190" show-overflow-tooltip>
          <template #default="{ row }">{{ joinList(row.supported_label_types) }}</template>
        </el-table-column>
        <el-table-column label="连接方式" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">{{ joinList(row.connection_types) }}</template>
        </el-table-column>
        <el-table-column label="浓度范围" width="150" align="center">
          <template #default="{ row }">{{ row.density_min }} ~ {{ row.density_max }}（默认 {{ row.density_default }}）</template>
        </el-table-column>
        <el-table-column prop="dpi" label="分辨率(DPI)" width="105" align="center" />
        <el-table-column label="预览能力" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="row.has_preview_capability === 1 ? 'success' : 'info'" size="small">
              {{ row.has_preview_capability === 1 ? '支持' : '不支持' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="标签规格数" width="100" align="center">
          <template #default="{ row }">{{ row.label_spec_count ?? 0 }}</template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="120" show-overflow-tooltip>
          <template #default="{ row }"><span :class="{ 'cell-empty': !row.remark }">{{ row.remark || '-' }}</span></template>
        </el-table-column>
        <el-table-column class-name="wms-table-actions" label="操作" width="300" fixed="right" align="center">
          <template #default="{ row }">
            <TableRowActions><el-button link type="primary" size="small" @click="handleViewDetail(row)">查看详情</el-button></TableRowActions>
          </template>
        </el-table-column>
      </el-table>
    </template>
  </ListTemplate>

  <el-drawer v-model="detailVisible" title="打印机型号详情" size="640px">
    <div v-loading="detailLoading" class="detail-body">
      <template v-if="detail">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="型号名称">{{ detail.model_name }}</el-descriptions-item>
          <el-descriptions-item label="品牌">{{ detail.brand }}</el-descriptions-item>
          <el-descriptions-item label="支持的打印模式">{{ joinList(detail.supported_print_modes) }}</el-descriptions-item>
          <el-descriptions-item label="支持的纸张类型">{{ joinList(detail.supported_label_types) }}</el-descriptions-item>
          <el-descriptions-item label="支持的连接方式">{{ joinList(detail.connection_types) }}</el-descriptions-item>
          <el-descriptions-item label="打印分辨率(DPI)">{{ detail.dpi }}</el-descriptions-item>
          <el-descriptions-item label="浓度最小值">{{ detail.density_min }}</el-descriptions-item>
          <el-descriptions-item label="浓度最大值">{{ detail.density_max }}</el-descriptions-item>
          <el-descriptions-item label="默认浓度值">{{ detail.density_default }}</el-descriptions-item>
          <el-descriptions-item label="是否具备预览能力">{{ detail.has_preview_capability === 1 ? '支持' : '不支持' }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '-' }}</el-descriptions-item>
        </el-descriptions>

        <h4 class="spec-title">可用标签规格（{{ (detail.label_specs || []).length }}）</h4>
        <el-table border :data="detail.label_specs || []" stripe size="small" style="width:100%" empty-text="该型号暂无可用标签规格">
          <el-table-column prop="spec_name" label="规格名称" min-width="140" />
          <el-table-column prop="width_mm" label="标签宽度(mm)" width="120" align="center" />
          <el-table-column prop="height_mm" label="标签高度(mm)" width="120" align="center" />
          <el-table-column label="是否默认规格" width="110" align="center">
            <template #default="{ row }">
              <el-tag :type="row.is_default === 1 ? 'success' : 'info'" size="small">{{ row.is_default === 1 ? '是' : '否' }}</el-tag>
            </template>
          </el-table-column>
        </el-table>
      </template>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { onSearchEnter } from '@/utils/searchEnter'
import { showErrorDialog } from '@/utils/errorFeedback'
import { ref, reactive, onMounted } from 'vue'
import CloudPrinterSettings from '@/components/CloudPrinterSettings.vue'
const printMode = ref('LOCAL')
import { Refresh } from '@element-plus/icons-vue'
import { getVisiblePrinterList, searchVisiblePrinterModels, getVisiblePrinterDetail, type PrinterModelItem } from '@/api'
import ListTemplate from '@/views/common/ListTemplate.vue'
import { useTableSkeleton } from '@/composables/useTableSkeleton'
import { useTableSort } from '@/composables/useTableSort'

const tableData = ref<PrinterModelItem[]>([])
const searchForm = reactive({ model_name: '', brand: '' })
const pagination = reactive({ page: 1, pageSize: 20, total: 0 })
const loading = ref(false)
/** 首屏骨架：仅首次加载出骨架，翻页/切回标签页仍用遮罩 */
const { initialLoading, skeletonRows } = useTableSkeleton(loading)
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<PrinterModelItem | null>(null)
const { sortBy, sortOrder, handleSortChange } = useTableSort(loadData)

/** JSON 数组字段转顿号分隔的中文展示 */
function joinList(value: unknown): string {
  if (Array.isArray(value) && value.length > 0) return value.join('、')
  return '-'
}

/** 是否有搜索条件（有则走后端 search 接口，支持分页排序） */
function hasSearchFilters(): boolean {
  return !!(searchForm.model_name.trim() || searchForm.brand.trim())
}

async function loadData() {
  loading.value = true
  try {
    const common = {
      page: pagination.page,
      page_size: pagination.pageSize,
      sort_by: sortBy.value || undefined,
      sort_order: sortOrder.value || undefined,
    }
    const res = hasSearchFilters()
      ? await searchVisiblePrinterModels({
          ...common,
          search_field: JSON.stringify([
            searchForm.model_name.trim() ? 'model_name' : 'brand',
          ]),
          search_value: JSON.stringify(
            searchForm.model_name.trim()
              ? { model_name: searchForm.model_name.trim() }
              : { brand: searchForm.brand.trim() },
          ),
        })
      : await getVisiblePrinterList(common)
    tableData.value = res.data.list || []
    pagination.total = res.data.total
  } catch {
    tableData.value = []
    pagination.total = 0
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  pagination.page = 1
  loadData()
}

function handleReset() {
  Object.assign(searchForm, { model_name: '', brand: '' })
  handleSearch()
}

async function handleViewDetail(row: PrinterModelItem) {
  detailVisible.value = true
  detailLoading.value = true
  detail.value = null
  try {
    const res = await getVisiblePrinterDetail(row.model_code)
    detail.value = res.data
  } catch {
    detailVisible.value = false
    showErrorDialog('打印机型号详情加载失败')
  } finally {
    detailLoading.value = false
  }
}

onMounted(() => { loadData() })
</script>

<style scoped>
.cell-empty { color: var(--text-tertiary); }
.detail-body { padding-right: 4px; }
.spec-title { margin: 20px 0 10px; font-size: 14px; font-weight: 600; }
</style>
