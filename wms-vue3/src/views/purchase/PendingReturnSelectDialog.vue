<template>
  <el-dialog
    title="选择退货明细"
    :model-value="modelValue"
    width="1100px"
    :close-on-click-modal="false"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <el-form :model="filter" inline size="small" class="filter-form">
      <el-form-item label="结算类型">
        <el-select v-model="filter.returnType" style="width:150px" @change="handleReturnTypeChange">
          <el-option label="非月结" value="其他" />
          <el-option label="月结" value="月结" />
        </el-select>
      </el-form-item>
      <el-form-item label="产品名称">
        <el-input v-model="filter.productName" placeholder="请输入" clearable style="width:150px" @keydown.enter="onSearchEnter($event, handleSearch)" />
      </el-form-item>
      <el-form-item label="采购单号">
        <el-input v-model="filter.orderNo" placeholder="请输入" clearable style="width:150px" @keydown.enter="onSearchEnter($event, handleSearch)" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" size="small" @click="handleSearch">查询</el-button>
        <el-button size="small" @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>

    <el-table
      border
      ref="tableRef"
      :data="list"
      size="small"
      row-key="purchase_order_item_id"
      reserve-selection
      style="width:100%"
      height="380"
      v-loading="loading"
      @selection-change="handleSelectionChange"
      @row-click="handleRowClick"
    >
      <el-table-column type="selection" width="40" />
          <el-table-column type="index" :index="indexMethod" label="" width="50" align="center" />
      <el-table-column prop="purchase_order_no" label="采购单号" width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ row.purchase_order_no || '-' }}</template>
      </el-table-column>
      <el-table-column prop="product_code" label="产品编码" width="120" show-overflow-tooltip>
        <template #default="{ row }">{{ row.product_code || '-' }}</template>
      </el-table-column>
      <el-table-column prop="product_name" label="产品名称" min-width="130" show-overflow-tooltip />
      <el-table-column prop="category_name" label="产品类型" width="100" show-overflow-tooltip>
        <template #default="{ row }">{{ row.category_name || '-' }}</template>
      </el-table-column>
      <el-table-column prop="specification" label="规格" width="90" show-overflow-tooltip>
        <template #default="{ row }">{{ row.specification || '-' }}</template>
      </el-table-column>
      <el-table-column prop="color" label="颜色" width="80" show-overflow-tooltip>
        <template #default="{ row }">{{ row.color || '-' }}</template>
      </el-table-column>
      <el-table-column prop="unit_name" label="单位" width="70" show-overflow-tooltip>
        <template #default="{ row }">{{ row.unit_name || '-' }}</template>
      </el-table-column>
      <el-table-column prop="purchase_price" label="采购单价" show-overflow-tooltip width="100" align="right" />
      <el-table-column prop="remaining" label="可退总量" show-overflow-tooltip width="90" align="right" />
      <el-table-column prop="received_available" label="已入库可用量" width="120" align="right">
        <template #default="{ row }">{{ row.received_available ?? '—' }}</template>
      </el-table-column>
      <el-table-column label="退货单价" width="130" align="center">
        <template #default="{ row }">
          <el-input-number
            v-model="returnPriceMap[row.purchase_order_item_id]"
            :min="0.01"
            :precision="2"
            size="small"
            controls-position="right"
            style="width:100%"
            @click.stop
          />
        </template>
      </el-table-column>
      <el-table-column label="退货数量" width="130" align="center">
        <template #default="{ row }">
          <el-input-number
            v-model="returnQtyMap[row.purchase_order_item_id]"
            :min="0.0001"
            :precision="4"
            size="small"
            controls-position="right"
            style="width:100%"
            @click.stop
          />
        </template>
      </el-table-column>
    </el-table>

    <div class="pagination-bar">
      <el-pagination
        v-model:current-page="pagination.page"
        v-model:page-size="pagination.pageSize"
        :total="pagination.total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        small
        @change="handlePageChange"
      />
    </div>

    <template #footer>
      <span style="font-size:12px; color:var(--el-text-color-secondary); margin-right:auto;">
        已选 {{ selected.length }} 条明细
      </span>
      <el-button type="primary" @click="handleConfirm">确定</el-button>
      <el-button @click="handleClose">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { onSearchEnter } from '@/utils/searchEnter'
import { ref, reactive } from 'vue'
import { ElMessage } from 'element-plus'
import {
  getAvailableOrderItems,
  searchAvailableOrderItems,
  type AvailableOrderItem
} from '@/api'
import { buildSearchParams, unwrapListData } from '@/utils/data'
import {
  useDialogDependencyReload,
  useDialogOpenReload,
  useRemoteDialogPagination,
} from '@/composables/useRemoteDialogPagination'

const props = defineProps<{
  modelValue: boolean
  supplierId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [val: boolean]
  'confirm': [items: Array<{
    purchase_order_id: string
    purchase_order_item_id: string
    purchase_order_no: string
    return_price: number
    return_qty: number
    remaining?: number | string
    qty?: string | number
    received_qty?: string | number
    returned_qty?: string | number
    pending_receipt_qty?: string | number
    pending_return_qty?: string | number
    exception_qty?: string | number
    received_available?: string | number
    product_name: string
    product_code: string
    category_name: string
    specification: string
    color: string
    unit_name: string
    purchase_price: string
  }>]
}>()

const tableRef = ref()
const list = ref<AvailableOrderItem[]>([])
const selected = ref<AvailableOrderItem[]>([])
const returnPriceMap = reactive<Record<string, number>>({})
const returnQtyMap = reactive<Record<string, number>>({})
const filter = reactive({ returnType: '其他', productName: '', orderNo: '' })
let loadVersion = 0
const { loading, pagination, clearPaginationTotal, resetPage, indexMethod, withMinLoading } = useRemoteDialogPagination()

useDialogOpenReload({
  visible: () => props.modelValue,
  reset: () => {
    clearPendingSelection()
    filter.returnType = '其他'
    filter.productName = ''
    filter.orderNo = ''
    resetPage()
  },
  load: loadData,
})

useDialogDependencyReload({
  visible: () => props.modelValue,
  dependency: () => props.supplierId,
  isReady: (supplierId) => !!supplierId,
  reset: () => {
    clearPendingSelection()
    resetPage()
  },
  load: loadData,
})

function clearPendingSelection() {
  tableRef.value?.clearSelection()
  selected.value = []
  list.value = []
  clearPaginationTotal()
  Object.keys(returnPriceMap).forEach(k => delete returnPriceMap[k])
  Object.keys(returnQtyMap).forEach(k => delete returnQtyMap[k])
}

function handleReturnTypeChange() {
  clearPendingSelection()
  handleSearch()
}

async function loadData() {
  const version = ++loadVersion
  if (!props.supplierId) {
    list.value = []
    clearPaginationTotal()
    return
  }
  const returnType = filter.returnType
  if (returnType !== '月结' && returnType !== '其他') {
    list.value = []
    clearPaginationTotal()
    return
  }
  try {
    const res = await withMinLoading(async () => {
      const { search_field, search_value } = buildSearchParams({
        product_name: filter.productName || undefined,
        purchase_order_no: filter.orderNo || undefined
      })
      // buildSearchParams 无筛选条件时返回 '[]'（非空字符串），需按解析结果判断：
      // 无筛选 → 列表接口 available-order-items；有筛选 → 搜索接口 available-order-items/search
      const hasFilter = (() => {
        try { return (JSON.parse(search_field) as string[]).length > 0 } catch { return false }
      })()
      if (!hasFilter) {
        return getAvailableOrderItems({
          supplier_id: props.supplierId,
          return_type: returnType,
          page: pagination.page,
          page_size: pagination.pageSize
        })
      }
      return searchAvailableOrderItems({
        supplier_id: props.supplierId,
        return_type: returnType,
        search_field,
        search_value,
        page: pagination.page,
        page_size: pagination.pageSize
      })
    })
    if (version !== loadVersion) return
    const { items, total, page_size } = unwrapListData<any>(res)
    // 列表接口返回嵌套结构 { order_no, children: [...] }，搜索接口返回扁平结构
    // 统一展平：children 存在则展开并合并父级 order_no/order_date
    const flatItems: AvailableOrderItem[] = []
    for (const item of items) {
      if (item.children && Array.isArray(item.children)) {
        for (const child of item.children) {
          flatItems.push({
            ...child,
            purchase_order_no: item.order_no || child.purchase_order_no || '',
            order_date: item.order_date || child.order_date || null,
          } as AvailableOrderItem)
        }
      } else {
        flatItems.push(item as AvailableOrderItem)
      }
    }
    list.value = flatItems
    pagination.total = total
    pagination.pageSize = page_size
    list.value.forEach(row => {
      const key = row.purchase_order_item_id
      if (key && returnQtyMap[key] === undefined) {
        returnQtyMap[key] = 1
      }
      if (key && returnPriceMap[key] === undefined) {
        returnPriceMap[key] = Number(row.purchase_price) || 0
      }
    })
  } catch {
    if (version !== loadVersion) return
    list.value = []
    pagination.total = 0
  }
}

function handleSearch() { resetPage(); loadData() }
function handleReset() {
  filter.returnType = '其他'
  filter.productName = ''
  filter.orderNo = ''
  handleReturnTypeChange()
}

function handlePageChange() {
  loadData()
}

function handleSelectionChange(val: AvailableOrderItem[]) {
  selected.value = val
}

function handleRowClick(row: AvailableOrderItem) {
  tableRef.value?.toggleRowSelection(row)
}

function handleConfirm() {
  if (selected.value.length === 0) {
    ElMessage.warning('请至少选择一条明细')
    return
  }
  const missingPrice = selected.value.find(row => {
    const key = row.purchase_order_item_id
    return !returnPriceMap[key] || returnPriceMap[key] <= 0
  })
  if (missingPrice) {
    ElMessage.warning(`产品「${missingPrice.product_name}」的退货单价不能为空`)
    return
  }
  const result = selected.value.map(row => {
    const key = row.purchase_order_item_id
    return {
      purchase_order_id: row.purchase_order_id || '',
      purchase_order_item_id: row.purchase_order_item_id || '',
      purchase_order_no: row.purchase_order_no || '',
      return_price: returnPriceMap[key],
      return_qty: returnQtyMap[key] || 1,
      remaining: row.remaining,
      qty: row.qty,
      received_qty: row.received_qty,
      returned_qty: row.returned_qty,
      pending_receipt_qty: row.pending_receipt_qty,
      pending_return_qty: row.pending_return_qty,
      exception_qty: row.exception_qty,
      received_available: row.received_available,
      product_name: row.product_name || '',
      product_code: row.product_code || '',
      category_name: row.category_name || '',
      specification: row.specification || '',
      color: row.color || '',
      unit_name: '',
      purchase_price: row.purchase_price || ''
    }
  })
  emit('confirm', result)
  handleClose()
}

function handleClose() { emit('update:modelValue', false) }
</script>

<style scoped>
.filter-form { padding-bottom: 8px; border-bottom: 1px solid var(--el-border-color-lighter); margin-bottom: 8px; }
.pagination-bar { padding-top: 8px; display: flex; justify-content: flex-end; }
</style>
