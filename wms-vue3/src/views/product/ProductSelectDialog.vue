<template>
  <component
    :is="inline ? InlineProductSelector : ElDialog"
    v-if="!inline || modelValue"
    v-bind="inline ? {} : { title: '产品选择', modelValue, width: '960px', closeOnClickModal: false, ...(fixedHeight ? { class: 'product-select-fixed', style: { height: fixedHeight, display: 'flex', flexDirection: 'column' } } : {}) }"
    @update:model-value="$emit('update:modelValue', $event)"
    @closed="$emit('closed')"
  >
    <el-alert
      v-if="supplierMode"
      type="info"
      :closable="false"
      show-icon
      class="supplier-hint"
      title="已按所选供应商筛选产品"
      description="仅显示该供应商关联的产品，如需选择其他产品请先返回修改供应商。"
    />
    <el-form :model="filter" :disabled="disabled || confirming" inline size="small" class="filter-form">
      <el-form-item label="产品名称">
        <el-input v-model="filter.name" placeholder="请输入" clearable style="width:160px" @keydown.enter="onSearchEnter($event, handleSearch)" />
      </el-form-item>
      <el-form-item label="产品编码">
        <el-input v-model="filter.code" placeholder="请输入" clearable style="width:140px" @keydown.enter="onSearchEnter($event, handleSearch)" />
      </el-form-item>
      <el-form-item label="货号">
        <el-input v-model="filter.itemNo" placeholder="请输入" clearable style="width:120px" @keydown.enter="onSearchEnter($event, handleSearch)" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" size="small" @click="handleSearch">查询</el-button>
        <el-button size="small" @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>
    <el-table
      border
      ref="tableRef"
      :data="visibleProducts"
      size="small"
      row-key="product_id"
      style="width:100%"
      :height="inline ? inlineTableHeight : fixedHeight ? '100%' : 360"
      v-loading="loading"
      :row-class-name="rowClassName"
      @row-click="handleRowClick"
      @selection-change="onSelectionChange"
    >
      <!-- 多选模式开启 reserve-selection：配合 row-key，跨页/跨搜索保留已勾选行。
           selectable 用于排除 excludeIds 命中的行（已绑定不可重复选择） -->
      <el-table-column type="selection" width="55" align="center" :reserve-selection="multiple" :selectable="(row: ProductItem) => !disabled && !confirming && isRowSelectable(row)" />
          <el-table-column type="index" :index="indexMethod" label="" width="55" align="center" />
      <el-table-column prop="product_code" label="产品编码" min-width="180" show-overflow-tooltip />
      <el-table-column prop="product_name" label="产品名称" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">
          <span>{{ row.product_name }}</span>
          <el-tag v-if="!isRowSelectable(row)" size="small" type="info" class="excluded-tag">{{ excludedIdSet.has(String(row.product_id)) ? '已绑定' : '产品类型不适用' }}</el-tag>
        </template>
      </el-table-column>
      <slot name="detail-columns">
      <el-table-column prop="is_combined" label="组合商品" width="90" align="center">
        <template #default="{ row }">
          <!-- 字段缺失时显示「-」而非默认「否」：接口漏返回 is_combined 时不再被静默渲染成错误结论 -->
          <el-tag v-if="row.is_combined === null || row.is_combined === undefined" size="small" type="info">-</el-tag>
          <el-tag v-else size="small" :type="Number(row.is_combined) === 1 ? 'warning' : 'info'">
            {{ Number(row.is_combined) === 1 ? '是' : '否' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="item_no" label="货号" min-width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ row.item_no || '-' }}</template>
      </el-table-column>
      <el-table-column prop="category_name" label="产品类型" min-width="100" show-overflow-tooltip>
        <template #default="{ row }">{{ row.category_name || '-' }}</template>
      </el-table-column>
      <el-table-column prop="specification" label="规格" min-width="100" show-overflow-tooltip>
        <template #default="{ row }">{{ row.specification || '-' }}</template>
      </el-table-column>
      <el-table-column prop="color" label="颜色" min-width="80" show-overflow-tooltip>
        <template #default="{ row }">{{ row.color || '-' }}</template>
      </el-table-column>
      <el-table-column prop="unit_name" label="单位" min-width="80" show-overflow-tooltip>
        <template #default="{ row }">{{ row.unit_name || '-' }}</template>
      </el-table-column>
      </slot>
    </el-table>
    <div class="pagination-bar">
      <el-pagination
        v-model:current-page="pagination.page"
        v-model:page-size="pagination.pageSize"
        :total="pagination.total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        small
        @change="onPageChange"
      />
    </div>
    <template #footer>
      <span v-if="multiple" class="selected-count">已选 {{ pickedCount }} 个产品</span>
      <el-button type="primary" :loading="confirming" :disabled="loading || disabled" @click="handleConfirm">{{ confirmText || '确定' }}</el-button>
      <el-button v-if="!hideReturnButton" :disabled="confirming || disabled" @click="handleClose">{{ cancelText || (inline ? '返回明细' : '关闭') }}</el-button>
    </template>
  </component>
</template>

<script setup lang="ts">
import { onSearchEnter } from '@/utils/searchEnter'
import { computed, defineComponent, h, reactive, ref, watch } from 'vue'
import { useSensitiveFields } from '@/composables/useSensitiveFields'
import { productSelectionIdentity } from '@/utils/productSelection'
import { ElDialog, ElMessage } from 'element-plus'
import { searchProduct, queryProductSuppliersSearch, type ProductItem } from '@/api'
import { buildSearchParams } from '@/utils/data'
import { useDialogOpenReload, useRemoteDialogPagination } from '@/composables/useRemoteDialogPagination'
import { effectivePageSize } from '@/api/utils/fetchAllPages'

const InlineProductSelector = defineComponent({
  inheritAttrs: false,
  setup(_, { slots }) {
    return () => h('div', { class: 'inline-product-selector' }, [
      slots.default?.(),
      h('div', { class: 'inline-product-actions' }, slots.footer?.()),
    ])
  },
})

const props = defineProps<{
  modelValue: boolean
  disabled?: boolean
  confirmText?: string
  cancelText?: string
  /** 可选的异步提交：返回 false 时保留选单与输入，便于校验失败后修正。 */
  confirmSelection?: (products: ProductItem[]) => Promise<boolean>
  inline?: boolean
  hideReturnButton?: boolean
  inlineTableHeight?: string
  fixedHeight?: string
  supplierId?: string
  multiple?: boolean
  /**
   * 需要排除的产品ID（不可勾选）。
   * 典型用途：组合产品绑定子产品时，已绑定的子产品不应重复选择。
   * 命中时该行勾选框禁用、整行弱化，并在名称后展示「已绑定」标记。
   * 不传时行为与之前完全一致（全部可选）。
   */
  excludeIds?: string[]
  /** 从列表隐藏的产品ID，同时禁止历史勾选回传。 */
  hiddenIds?: string[]
  productType?: string
}>()
const emit = defineEmits<{
  'update:modelValue': [val: boolean]
  'confirm': [product: ProductItem]
  'confirm-multiple': [products: ProductItem[]]
  'selection-change': [products: ProductItem[]]
  'closed': []
}>()

const tableRef = ref()
const rawList = ref<ProductItem[]>([])
const selected = ref<ProductItem | null>(null)
/** 多选模式下已勾选的产品集合（跨页保留），单选模式下不回填 */
const selectedList = ref<ProductItem[]>([])
/** 实际可提交的已选数量（剔除因 excludeIds 不可选但被 reserve-selection 保留的行） */
const pickedCount = computed(() => selectedList.value.filter(isRowSelectable).length)
const filter = reactive({ name: '', code: '', itemNo: '' })
const { loading, pagination, resetPage, indexMethod } = useRemoteDialogPagination()

/** 传入 supplierId 时进入"供应商模式"：只展示该供应商关联的产品 */
const supplierMode = computed(() => !!props.supplierId)
const fields = useSensitiveFields({ interfacePath: () => supplierMode.value ? '/tenant-products/suppliers/search' : '/tenant-products/search', enabled: () => props.modelValue })
const pageSession = localStorage.getItem('token')
const confirming = ref(false)
let sequence = 0
watch(() => [props.modelValue, props.supplierId], ([visible], previous) => {
  sequence++
  if (!visible) loading.value = false
  if (!visible || (previous && previous[1] !== props.supplierId)) { selected.value = null; selectedList.value = []; rawList.value = []; tableRef.value?.clearSelection() }
  if (visible && previous && previous[1] !== props.supplierId) void loadData()
})
function safeProducts(products: ProductItem[]): ProductItem[] {
  return fields.confirmed.value ? fields.sanitizeOutput({ products }).products : productSelectionIdentity(products)
}

/** 多选模式：勾选框可多选并跨页保留，确定后一次性回传全部已选产品 */
const multiple = computed(() => !!props.multiple)

/** 需排除（不可勾选）的产品ID集合，见 props.excludeIds */
const excludedIdSet = computed<Set<string>>(() => new Set((props.excludeIds || []).map(String)))

const hiddenIdSet = computed<Set<string>>(() => new Set((props.hiddenIds || []).map(String)))
const visibleProducts = computed(() => rawList.value.filter(row => !hiddenIdSet.value.has(String(row.product_id))))

/** 该行是否可勾选：被 excludeIds 命中时禁用勾选框（el-table selection 列的 selectable 回调） */
function isRowSelectable(row: ProductItem): boolean {
  return !hiddenIdSet.value.has(String(row.product_id)) && !excludedIdSet.value.has(String(row.product_id)) && (!props.productType || row.product_type === props.productType)
}

/** 被排除的行加弱化样式，配合名称后的「已绑定」标记说明原因 */
function rowClassName({ row }: { row: ProductItem }): string {
  return isRowSelectable(row) ? '' : 'row-excluded'
}

let lastLoadedKey = ''
useDialogOpenReload({
  visible: () => props.modelValue,
  reset: () => {
    selected.value = null
    selectedList.value = []
    filter.name = ''
    filter.code = ''
    filter.itemNo = ''
    rawList.value = []
    resetPage()
    tableRef.value?.clearSelection()
  },
  load: loadData,
  immediate: true,
})

/**
 * 最近一次请求使用的分页参数，用于吸收「程序化改页码」引发的重复 change 回调。
 * el-pagination 的 change 事件由 post-flush watcher 派发，搜索时把页码重置为 1
 * 也会触发它，若不做比对会紧跟着再发一次同样的请求。
 */
function paginationKey(): string {
  return `${pagination.page}|${pagination.pageSize}`
}

/**
 * 两态统一走「服务端搜索 + 服务端分页」：
 *  - 供应商模式（采购下单，已选供应商）→ GET /tenant-products/suppliers/search（接口25b）
 *  - 普通模式（销售/组合）           → GET /tenant-products/search
 *
 * 接口25b 与接口25 同为「供应商绑定产品」作用域、返回结构一致，但支持
 * search_field/search_value 多字段服务端过滤（含品号 item_no）。
 * 此前供应商模式是「循环拉取全部页 + 前端过滤/前端分页」：产品多时会连发几十次请求，
 * 且品号筛选框被禁用、前端过滤逻辑也未实现品号匹配。2026-09-17 起改走接口25b。
 *
 * 注意：接口25b 的 search_field / search_value 后端为必传，无过滤条件时传 '[]' / '{}'。
 */
async function loadData() {
  lastLoadedKey = paginationKey()
  const current = ++sequence
  loading.value = true
  try {
    await fields.refresh()
    if (current !== sequence || !props.modelValue || pageSession !== localStorage.getItem('token')) return
    const res = await (async () => {
      const { search_field, search_value } = buildSearchParams({
        product_name: filter.name || undefined,
        product_code: filter.code || undefined,
        item_no: filter.itemNo || undefined,
        product_type: supplierMode.value ? undefined : props.productType,
      })
      if (supplierMode.value) {
        return queryProductSuppliersSearch(props.supplierId as string, {
          search_field: search_field || '[]',
          search_value: search_value || '{}',
          page: pagination.page,
          page_size: pagination.pageSize,
        })
      }
      return searchProduct({
        search_field: search_field || '[]',
        search_value: search_value || '{}',
        page: pagination.page,
        page_size: pagination.pageSize,
      })
    })()
    // 接口25b 只返回供应商绑定场景用得到的字段，与完整 ProductItem 不同构，按既有方式断言
    if (current !== sequence || !props.modelValue || pageSession !== localStorage.getItem('token')) return
    fields.setResponse(res.data)
    rawList.value = safeProducts((res.data?.products ?? []) as unknown as ProductItem[])
    pagination.total = Number(res.data?.total ?? 0)
    pagination.pageSize = effectivePageSize(res.data?.page_size, pagination.pageSize)
    lastLoadedKey = paginationKey()
  } catch {
    if (current !== sequence) return
    rawList.value = []
    pagination.total = 0
  } finally { if (current === sequence) loading.value = false }
}

function handleSearch() {
  pagination.page = 1
  loadData()
}

function handleReset() {
  filter.name = ''
  filter.code = ''
  filter.itemNo = ''
  pagination.page = 1
  loadData()
}

function onPageChange() {
  // 与最近一次请求同参则跳过（见 paginationKey 注释）
  if (paginationKey() === lastLoadedKey) return
  loadData()
}

function handleRowClick(row: ProductItem) {
  if (props.disabled || confirming.value) return
  // 被排除的行（已绑定）不可选中，点击不做任何事
  if (!isRowSelectable(row)) return
  if (multiple.value) {
    // 多选：点击行切换该行勾选（勾选框自身已 stopPropagation，不会重复触发）
    const checked = selectedList.value.some((r) => r.product_id === row.product_id)
    tableRef.value?.toggleRowSelection(row, !checked)
    return
  }
  // 单选（radio 式）：清空其余勾选，仅保留当前行
  tableRef.value?.clearSelection()
  tableRef.value?.toggleRowSelection(row, true)
}

function onSelectionChange(rows: ProductItem[]) {
  if (multiple.value) {
    selectedList.value = rows
    emit('selection-change', safeProducts(rows.filter(isRowSelectable)))
    return
  }
  if (rows.length <= 1) {
    selected.value = rows[0] ?? null
    return
  }
  // 多勾选时仅保留最后一次勾选的行，实现单选效果
  const last = rows[rows.length - 1]
  rows.slice(0, -1).forEach((r) => tableRef.value?.toggleRowSelection(r, false))
  selected.value = last
}

async function handleConfirm() {
  if (confirming.value || loading.value || props.disabled) return
  confirming.value = true
  const current = sequence
  try {
      await fields.refresh()
      if (current !== sequence || !props.modelValue || pageSession !== localStorage.getItem('token')) return
    if (multiple.value) {
      // 兜底剔除被排除的行：正常交互下它们选不中，但 reserve-selection 可能保留历史勾选
      const picked = selectedList.value.filter(isRowSelectable)
      if (!picked.length) {
        ElMessage.warning('请至少选择一个产品')
        return
      }
      if (props.confirmSelection) {
        if (await props.confirmSelection(safeProducts(picked))) handleClose()
        return
      }
      emit('confirm-multiple', safeProducts(picked))
      handleClose()
      return
    }
    if (!selected.value || !isRowSelectable(selected.value)) {
      ElMessage.warning('请选择一个产品')
      return
    }
    emit('confirm', safeProducts([selected.value])[0])
    handleClose()
  } finally { confirming.value = false }
}

function handleClose() { emit('update:modelValue', false) }
</script>

<style scoped>
.inline-product-selector :deep(.inline-product-actions) { display: flex; align-items: center; justify-content: flex-end; padding-top: 14px; }
.supplier-hint { margin-bottom: 12px; }
.selected-count { margin-right: auto; color: var(--el-text-color-secondary); font-size: 13px; }
:global(.product-select-fixed .el-dialog__body) { flex: 1; min-height: 0; display: flex; flex-direction: column; }
:global(.product-select-fixed .el-table) { flex: 1; min-height: 0; }
:global(.product-select-fixed .filter-form), :global(.product-select-fixed .pagination-bar) { flex-shrink: 0; }
.filter-form { padding-bottom: 8px; border-bottom: 1px solid var(--el-border-color-lighter); margin-bottom: 8px; }
.pagination-bar { padding-top: 8px; display: flex; justify-content: flex-end; }
.excluded-tag { margin-left: 6px; }
/* 被 excludeIds 排除的行（如已绑定的子产品）：整行弱化，明确"可看见但不可选" */
:deep(.row-excluded) { color: var(--el-text-color-placeholder); }
:deep(.row-excluded .el-tag--info) { opacity: 0.75; }
</style>
