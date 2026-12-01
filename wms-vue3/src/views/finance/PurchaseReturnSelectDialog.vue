<template>
  <el-dialog
    title="选择采购退货单"
    :model-value="modelValue"
    width="900px"
    :close-on-click-modal="false"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="select-layout">
      <div class="left-panel">
        <el-form :model="filter" inline size="small" class="filter-form">
          <el-form-item v-if="isRefundable && !settlementType" label="结算分组">
            <el-radio-group v-model="innerSettlementType" @change="onSettlementChange">
              <el-radio-button label="MONTHLY">月结</el-radio-button>
              <el-radio-button label="OTHER">非月结</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="退货单号">
            <el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="filter.return_no" placeholder="请输入" clearable style="width:150px" />
          </el-form-item>
          <!-- refundable 口径的 search_field 白名单只有 return_no / purchase_order_no，供应商不可搜 -->
          <el-form-item v-if="!isRefundable" label="供应商">
            <el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="filter.supplier_name" placeholder="请输入" clearable style="width:140px" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" size="small" @click="handleSearch">查询</el-button>
            <el-button size="small" @click="handleReset">重置</el-button>
          </el-form-item>
        </el-form>
        <el-table
          border
          class="select-dialog-table"
          ref="tableRef"
          :data="list"
          size="small"
          row-key="purchase_return_id"
          style="width:100%"
          height="100%"
          highlight-current-row
          v-loading="loading"
          @selection-change="handleSelectionChange"
          @row-click="handleRowClick"
        >
          <el-table-column type="selection" width="40" />
          <el-table-column type="index" :index="indexMethod" label="" width="50" align="center" />
          <el-table-column prop="return_no" label="退货单号" width="180" show-overflow-tooltip />
          <el-table-column prop="purchase_order_no" label="采购订单号" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ row.purchase_order_no || '-' }}</template>
          </el-table-column>
          <el-table-column prop="supplier_name" label="供应商" min-width="140" show-overflow-tooltip />
          <el-table-column prop="return_amount" label="退货金额" width="110" align="right" show-overflow-tooltip />
          <!-- refundable 口径额外返回剩余可退余额，供判断本次可退多少 -->
          <el-table-column v-if="isRefundable" prop="remaining_refundable_balance" label="剩余可退余额" width="120" align="right" show-overflow-tooltip>
            <template #default="{ row }">{{ row.remaining_refundable_balance ?? '-' }}</template>
          </el-table-column>
          <el-table-column v-if="isRefundable" prop="remaining_refundable_total" label="总待退金额" width="120" align="right" show-overflow-tooltip>
            <template #default="{ row }">{{ row.remaining_refundable_total ?? '-' }}</template>
          </el-table-column>
          <!-- 退货日期：通用口径取 return_date，refundable 口径取 formal_return_date -->
          <el-table-column v-if="isRefundable" label="退货日期" width="110" show-overflow-tooltip>
            <template #default="{ row }">{{ row.formal_return_date || '-' }}</template>
          </el-table-column>
          <el-table-column v-else prop="return_date" label="退货日期" width="110" show-overflow-tooltip />
        </el-table>
        <div class="pagination-bar">
          <el-pagination
            v-model:current-page="pagination.page"
            v-model:page-size="pagination.pageSize"
            :total="pagination.total"
            :page-sizes="[10, 20, 50]"
            layout="total, sizes, prev, pager, next"
            small
            @change="loadData"
          />
        </div>
      </div>
      <div class="right-panel">
        <div class="right-title">已选择 {{ selected.length }} 项：</div>
        <ul class="selected-list">
          <li v-for="(item, idx) in selected" :key="item.purchase_return_id" class="selected-item">
            <div class="selected-row">
              <span class="selected-name">{{ item.return_no }}</span>
              <el-icon class="remove-btn" @click="removeSelected(idx)"><Close /></el-icon>
            </div>
          </li>
          <li v-if="selected.length === 0" class="empty-tip">暂未选择</li>
        </ul>
      </div>
    </div>
    <template #footer>
      <el-button type="primary" @click="handleConfirm">确定</el-button>
      <el-button @click="handleClose">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { onSearchEnter } from '@/utils/searchEnter'
import { ref, reactive, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { Close } from '@element-plus/icons-vue'
import {
  getPurchaseReturnList,
  searchPurchaseReturn,
  getRefundablePurchaseReturns,
  searchRefundablePurchaseReturns,
  type PurchaseReturnListItem,
} from '@/api'
import { buildSearchParams } from '@/utils/data'
import { useDialogOpenReload, useRemoteDialogPagination } from '@/composables/useRemoteDialogPagination'

const props = withDefaults(defineProps<{
  modelValue: boolean
  multiple?: boolean
  /**
   * 接口口径：
   * - 'list'（默认）：通用采购退货单 list/search，用于月结付款「退货抵扣明细」等场景；
   * - 'refundable'：其他收款单（采购退款）专用，走
   *   /tenant-finance/purchase-returns/refundable-for-supplier[/search]，
   *   只返回未删除、有效、已审核通过且仍有剩余可退的单据。
   */
  mode?: 'list' | 'refundable'
  /**
   * 结算分组，仅 mode='refundable' 生效。
   * 传值时弹窗内隐藏切换（父级已锁定）；不传时弹窗内可切换，默认非月结。
   */
  settlementType?: 'MONTHLY' | 'OTHER'
}>(), { multiple: true, mode: 'list' })

const emit = defineEmits<{
  'update:modelValue': [val: boolean]
  'confirm': [item: PurchaseReturnListItem]
  'confirmMultiple': [items: PurchaseReturnListItem[]]
}>()

const tableRef = ref()
const list = ref<PurchaseReturnListItem[]>([])
const selected = ref<PurchaseReturnListItem[]>([])
const filter = reactive({ return_no: '', supplier_name: '' })
const { loading, pagination, resetPage, indexMethod, withMinLoading } = useRemoteDialogPagination()

const isRefundable = computed(() => props.mode === 'refundable')
/** 弹窗内可选结算分组：父级锁定时隐藏切换 */
const innerSettlementType = ref<'MONTHLY' | 'OTHER'>('OTHER')
const activeSettlementType = computed<'MONTHLY' | 'OTHER'>(
  () => props.settlementType || innerSettlementType.value,
)

function onSettlementChange() {
  selected.value = []
  resetPage()
  void loadData()
}

useDialogOpenReload({
  visible: () => props.modelValue,
  immediate: true,
  reset: () => {
    innerSettlementType.value = 'OTHER'
    selected.value = []
    filter.return_no = ''
    filter.supplier_name = ''
    resetPage()
  },
  load: loadData,
})

async function loadData() {
  try {
    // refundable 返回 items，通用 list/search 返回 purchase_returns：
    // 两个函数各自归一化为 { items, total }，避免把两套响应类型混在一个联合里取字段
    const { items, total } = await withMinLoading(async () => {
      if (isRefundable.value) return loadRefundable()
      return loadGeneric()
    })
    list.value = items
    pagination.total = total
  } catch {
    list.value = []
    pagination.total = 0
  }
}

/**
 * 其他收款单（采购退款）：/tenant-finance/purchase-returns/refundable-for-supplier[/search]
 * - 无筛选走 list、带筛选走 search（search_field 仅支持 return_no / purchase_order_no）
 * - settlement_type 必传；供应商不在 search_field 白名单内，故不再上送 supplier_name
 */
async function loadRefundable(): Promise<{ items: PurchaseReturnListItem[]; total: number }> {
  const base = {
    settlement_type: activeSettlementType.value,
    page: pagination.page,
    page_size: pagination.pageSize,
  }
  const res = filter.return_no
    ? await searchRefundablePurchaseReturns({ ...base, ...buildSearchParams({ return_no: filter.return_no }) })
    : await getRefundablePurchaseReturns(base)
  return { items: (res.data.items ?? []) as unknown as PurchaseReturnListItem[], total: res.data.total ?? 0 }
}

async function loadGeneric(): Promise<{ items: PurchaseReturnListItem[]; total: number }> {
  const { search_field, search_value } = buildSearchParams({
    return_no: filter.return_no || undefined,
    supplier_name: filter.supplier_name || undefined,
  })
  // buildSearchParams 无筛选条件时返回 '[]'/'{}'（真值字符串），不能用 !search_field 判断：
  // 打开弹窗/翻页无筛选 → 列表接口 list；点击查询带筛选 → 搜索接口 search
  const hasFilter = (() => {
    try { return (JSON.parse(search_field) as string[]).length > 0 } catch { return false }
  })()
  if (!hasFilter) {
    const res = await getPurchaseReturnList({ page: pagination.page, page_size: pagination.pageSize })
    return { items: res.data.purchase_returns ?? [], total: res.data.total ?? 0 }
  }
  const res = await searchPurchaseReturn({
    search_field,
    search_value,
    page: pagination.page,
    page_size: pagination.pageSize,
  })
  return { items: res.data.purchase_returns ?? [], total: res.data.total ?? 0 }
}

function handleSearch() { pagination.page = 1; loadData() }
function handleReset() {
  filter.return_no = ''
  filter.supplier_name = ''
  if (isRefundable.value && !props.settlementType) innerSettlementType.value = 'OTHER'
  handleSearch()
}

function handleSelectionChange(val: PurchaseReturnListItem[]) {
  selected.value = val
}

function handleRowClick(row: PurchaseReturnListItem) {
  if (props.multiple) {
    tableRef.value?.toggleRowSelection(row)
  } else {
    tableRef.value?.clearSelection()
    tableRef.value?.toggleRowSelection(row, true)
  }
}

function removeSelected(idx: number) {
  const item = selected.value[idx]
  tableRef.value?.toggleRowSelection(item, false)
}

function handleConfirm() {
  if (selected.value.length === 0) {
    ElMessage.warning('请至少选择一个采购退货单')
    return
  }
  if (props.multiple) {
    emit('confirmMultiple', selected.value)
  } else {
    emit('confirm', selected.value[0])
  }
  handleClose()
}

function handleClose() { emit('update:modelValue', false) }
</script>

<style scoped>
.select-layout { display: flex; gap: 12px; height: 480px; overflow: hidden; }
.left-panel { flex: 1; display: flex; flex-direction: column; overflow: hidden; min-width: 0; }
.filter-form { flex-shrink: 0; padding-bottom: 8px; border-bottom: 1px solid var(--el-border-color-lighter); margin-bottom: 8px; }
.pagination-bar { flex-shrink: 0; padding-top: 8px; display: flex; justify-content: flex-end; }
.right-panel { flex-shrink: 0; width: 180px; border-left: 1px solid var(--el-border-color-light); padding: 0 10px; display: flex; flex-direction: column; overflow: hidden; }
.right-title { font-size: 13px; font-weight: 500; color: var(--el-text-color-primary); margin-bottom: 8px; flex-shrink: 0; }
.selected-list { list-style: none; margin: 0; padding: 0; overflow-y: auto; flex: 1; }
.selected-item { padding: 5px 0; font-size: 12px; color: var(--el-text-color-regular); border-bottom: 1px solid var(--el-border-color-extra-light); }
.selected-row { display: flex; align-items: center; justify-content: space-between; }
.selected-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.remove-btn { flex-shrink: 0; cursor: pointer; color: var(--el-text-color-placeholder); margin-left: 4px; }
.remove-btn:hover { color: var(--el-color-danger); }
.empty-tip { font-size: 12px; color: var(--el-text-color-placeholder); text-align: center; padding: 20px 0; }
</style>
