<template>
  <ListTemplate
    title="预付款余额表"
    :show-add="false"
    show-export
    :export-columns="exportColumns"
    :export-data="tableData"
    export-file-name="预付款余额表"
    v-model:page="pagination.page"
    v-model:page-size="pagination.pageSize"
    :total="pagination.total"
    :loading="loading && !initialLoading"
    @page-change="loadData"
  >
    <template #search>
      <el-form :model="searchForm" inline size="default">
        <el-form-item label="客户名称"><el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.customerName" placeholder="请输入" clearable style="width:140px" /></el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </template>
    <template #table>
      <el-table border :data="initialLoading ? skeletonRows : tableData" :class="{ 'table-skeleton': initialLoading }" stripe :size="isCompact ? 'small' : 'default'" table-layout="auto" style="width:100%" row-class-name="table-row" highlight-current-row show-summary :summary-method="getSummaries" @sort-change="handleSortChange">
        <el-table-column type="index" :index="(idx: number) => (pagination.page - 1) * pagination.pageSize + idx + 1" label="" width="55" align="center" />
        <el-table-column prop="customer_name" label="客户名称" min-width="120" show-overflow-tooltip sortable="custom" />
        <!-- prepayment/cumulative_* 为虚拟计算字段，后端白名单不支持排序，仅展示 -->
        <el-table-column prop="prepayment_amount" label="预付款余额" width="130" align="right">
          <template #default="{ row }">{{ row.prepayment_amount?.toLocaleString() ?? '-' }}</template>
        </el-table-column>
        <el-table-column prop="cumulative_used_prepayment_amount" label="累计已使用" width="130" align="right">
          <template #default="{ row }">{{ row.cumulative_used_prepayment_amount?.toLocaleString() ?? '-' }}</template>
        </el-table-column>
        <el-table-column prop="cumulative_added_prepayment_amount" label="累计已新增" width="130" align="right">
          <template #default="{ row }">{{ row.cumulative_added_prepayment_amount?.toLocaleString() ?? '-' }}</template>
        </el-table-column>
        <el-table-column class-name="wms-table-actions" label="操作" width="360" fixed="right" align="center">
          <template #default="{ row }">
            <TableRowActions><el-button v-if="!initialLoading" v-perm="'POST /api/v1/tenant-finance/precollection-orders/create'" :disabled="!row.customer_id" link type="primary" @click.stop="handleCreatePrepayment(row)">新增客户预付款</el-button><el-button v-if="!initialLoading" v-perm="'GET /api/v1/tenant-customers/prepayment-usage/list'" link type="primary" @click.stop="handleRowClick(row)">详情</el-button></TableRowActions>
          </template>
        </el-table-column>
      </el-table>
    </template>
  </ListTemplate>
</template>

<script setup lang="ts">
import { onSearchEnter } from '@/utils/searchEnter'
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { usePermissionStore } from '@/stores/permission'
import { preparePartnerPrepaymentDraft } from '@/utils/partnerPrepaymentDraft'
import { getPrepaymentSummaryList, searchPrepaymentSummary, type PrepaymentSummaryItem } from '@/api'
import ListTemplate from '@/views/common/ListTemplate.vue'
import { useTableSkeleton } from '@/composables/useTableSkeleton'
import { useTableSort } from '@/composables/useTableSort'
import { createAmountSummary } from '@/composables/useTableSummary'
import { useBreakpoint } from '@/composables/useBreakpoint'

const { isCompact } = useBreakpoint()

const tableData = ref<PrepaymentSummaryItem[]>([])
const getSummaries = createAmountSummary(['prepayment_amount', 'cumulative_used_prepayment_amount', 'cumulative_added_prepayment_amount'])
const searchForm = reactive({ customerName: '' })
const pagination = reactive({ page: 1, pageSize: 20, total: 0 })
const router = useRouter()
const { sortBy, sortOrder, handleSortChange } = useTableSort(loadData)
const loading = ref(false)
/** 首屏骨架：仅首次加载出骨架，翻页/切回标签页仍用遮罩 */
const { initialLoading, skeletonRows } = useTableSkeleton(loading)

async function loadData() {
  loading.value = true
  try {
    let res
    if (searchForm.customerName) {
      const searchField: string[] = []
      const searchValue: Record<string, unknown> = {}
      if (searchForm.customerName) {
        searchField.push('customer_name')
        searchValue.customer_name = searchForm.customerName
      }
      res = await searchPrepaymentSummary({
        search_field: JSON.stringify(searchField),
        search_value: JSON.stringify(searchValue),
        page: pagination.page,
        page_size: pagination.pageSize,
        sort_by: sortBy.value || undefined,
        sort_order: sortOrder.value || undefined,
      })
    } else {
      res = await getPrepaymentSummaryList({
        page: pagination.page,
        page_size: pagination.pageSize,
        sort_by: sortBy.value || undefined,
        sort_order: sortOrder.value || undefined,
      })
    }
    tableData.value = res.data.items
    pagination.total = res.data.total
  } catch {
    tableData.value = []
    pagination.total = 0
  } finally {
    loading.value = false
  }
}

function handleCreatePrepayment(row: PrepaymentSummaryItem) {
  if (!usePermissionStore().hasUrlPerm('POST /api/v1/tenant-finance/precollection-orders/create')) return
  const target = preparePartnerPrepaymentDraft('customer', row)
  if (target) void router.push(target)
}

function handleRowClick(row: { customer_id: string }) {
  if (!row.customer_id) return
  router.push(`/customer/finance/prepay/${row.customer_id}`)
}

function handleSearch() { pagination.page = 1; loadData() }
function handleReset() { Object.assign(searchForm, { customerName: '' }); handleSearch() }

const exportColumns = [
  { key: 'customer_name', label: '客户名称' },
  { key: 'prepayment_amount', label: '预付款余额' },
  { key: 'cumulative_used_prepayment_amount', label: '累计已使用' },
  { key: 'cumulative_added_prepayment_amount', label: '累计已新增' },
]

onMounted(() => { loadData() })
</script>

<style scoped>
.amount-warning { color: var(--el-color-danger); }
:deep(.el-table__footer-wrapper tbody td) {
  background: color-mix(in srgb, var(--el-color-primary-light-9) 45%, transparent);
  font-weight: 600;
}

:deep(.el-table__footer-wrapper tbody td .cell) {
  color: var(--el-text-color-primary);
}

</style>
