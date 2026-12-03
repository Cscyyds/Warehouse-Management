<template>
  <div class="customer-prepayment-usage">
    <CustomerFinanceDetailHeader title="客户预付款概况" list-route="CustomerFinancePrepay" />
    <el-card class="customer-summary">
      <el-descriptions :column="isTabletDown ? 1 : 4" border>
        <el-descriptions-item label="客户名称">{{ customerSummary?.customer_name ?? '-' }}</el-descriptions-item>
        <el-descriptions-item label="预付款余额">{{ formatAmount(customerSummary?.prepayment_amount) }}</el-descriptions-item>
        <el-descriptions-item label="累计已使用">{{ formatAmount(customerSummary?.cumulative_used_prepayment_amount) }}</el-descriptions-item>
        <el-descriptions-item label="累计已新增">{{ formatAmount(customerSummary?.cumulative_added_prepayment_amount) }}</el-descriptions-item>
      </el-descriptions>
    </el-card>

    <el-card class="usage-table" style="margin-top: 16px">
      <el-table
        :data="initialLoading ? skeletonRows : tableData" :class="{ 'table-skeleton': initialLoading }"
        v-loading="loading && !initialLoading"
        border
        stripe
        :size="isCompact ? 'small' : 'default'"
        table-layout="auto"
        row-class-name="table-row"
        @sort-change="handleSortChange"
      >
        <el-table-column prop="bill_no" label="单据编号" width="180" show-overflow-tooltip />
        <el-table-column prop="biz_type" label="业务类型" width="120" show-overflow-tooltip>
          <template #default="{ row }">{{ customerFinanceBusinessType(row.biz_type) }}</template>
        </el-table-column>
        <el-table-column prop="record_type" label="变动类型" width="100">
          <template #default="{ row }">
            <el-tag :type="row.record_type === 'ADD' ? 'success' : 'danger'">{{ row.record_type === 'ADD' ? '增加' : '使用' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="signed_amount" label="金额" width="130" align="right" column-key="amount" sortable="custom">
          <template #default="{ row }">{{ formatAmount(row.signed_amount) }}</template>
        </el-table-column>
        <!-- before_amount/after_amount 为余额快照，后端无排序字段，仅展示 -->
        <el-table-column prop="before_amount" label="变动前余额" width="130" align="right">
          <template #default="{ row }">{{ formatAmount(row.before_amount) }}</template>
        </el-table-column>
        <el-table-column prop="after_amount" label="变动后余额" width="130" align="right">
          <template #default="{ row }">{{ formatAmount(row.after_amount) }}</template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="150">
          <template #default="{ row }">{{ row.remark ?? '-' }}</template>
        </el-table-column>
        <el-table-column prop="created_by_name" label="操作人" width="120" show-overflow-tooltip />
        <el-table-column prop="created_at" label="时间" width="180" sortable="custom" show-overflow-tooltip>
          <template #default="{ row }">{{ formatTableDate(row.created_at) }}</template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-model:current-page="pagination.page"
        v-model:page-size="pagination.page_size"
        :total="pagination.total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        @size-change="handleSizeChange"
        @current-change="loadData"
        style="margin-top: 16px; justify-content: flex-end"
      />
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { customerFinanceBusinessType } from '@/utils/customerFinanceDisplay'
import { ref, onMounted } from 'vue'
import { useTableSkeleton } from '@/composables/useTableSkeleton'
import { useCachedListPage } from '@/composables/useCachedListPage'
import { useRoute } from 'vue-router'
import CustomerFinanceDetailHeader from './CustomerFinanceDetailHeader.vue'
import { useBreakpoint } from '@/composables/useBreakpoint'
import { getPrepaymentUsageList, type PrepaymentUsageItem } from '@/api'
import { formatTableDate } from '@/utils/date'

const route = useRoute()
const { isCompact, isTabletDown } = useBreakpoint()
const customerId = route.params.customerId as string

const loading = ref(false)
/** 首屏骨架：仅首次加载出骨架，刷新仍用遮罩 */
const { initialLoading, skeletonRows } = useTableSkeleton(loading)
const tableData = ref<PrepaymentUsageItem[]>([])
const customerSummary = ref<{
  customer_id: string
  customer_name: string
  prepayment_amount: number
  cumulative_used_prepayment_amount: number
  cumulative_added_prepayment_amount: number
} | null>(null)

const pagination = ref({
  page: 1,
  page_size: 20,
  total: 0,
})

const sortBy = ref('')
const sortOrder = ref('')

async function loadData() {
  loading.value = true
  try {
    const res = await getPrepaymentUsageList({
      customer_id: customerId,
      page: pagination.value.page,
      page_size: pagination.value.page_size,
      sort_by: sortBy.value || undefined,
      sort_order: sortOrder.value || undefined,
    })
    if (res.data) {
      customerSummary.value = res.data.customer_summary
      tableData.value = res.data.items ?? []
      pagination.value.total = res.data.total
      pagination.value.page_size = res.data.page_size
    }
  } finally {
    loading.value = false
  }
}

function handleSizeChange() {
  pagination.value.page = 1
  loadData()
}

function handleSortChange(sort: { prop: string; order: string; column?: { columnKey?: string | null } }) {
  sortBy.value = sort.column?.columnKey || (sort.prop ?? '')
  sortOrder.value = sort.order === 'ascending' ? 'asc' : sort.order === 'descending' ? 'desc' : ''
  pagination.value.page = 1
  loadData()
}

function formatAmount(val: number | undefined): string {
  if (val == null) return '-'
  return val.toLocaleString()
}


// keep-alive 缓存页：被别处增删改标脏后，重新激活时静默重拉（分页/滚动保留）
useCachedListPage(loadData)

onMounted(() => {
  loadData()
})
</script>

<style scoped>
.customer-prepayment-usage {
  padding: 16px;
}
</style>
