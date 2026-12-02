<template>
  <!-- 天心贸易模式：同一页面就地切换为天心「销货单」数据（走 /tenant-trade/*，只读+手动同步）；
       NATIVE 模式保持 WMS 销售订单原样。映射见 config/tradeDocConfig.ts 的 TRADE_SHARED_PAGES -->
  <TradeBillList v-if="isTianxinTrade" doc-key="sales-order" />
  <template v-else>
  <ListTemplate
    title="销售订单"
    v-model:page="pagination.page"
    v-model:page-size="pagination.pageSize"
    :total="pagination.total"
    @page-change="loadData"
    @add="handleAdd"
    :show-export="true"
    :export-columns="exportColumns"
    :export-data="exportData"
    export-file-name="销售订单"
  >
    <template #search>
      <el-form :model="searchForm" inline size="default">
        <el-form-item label="单据编号"><el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.sales_order_no" placeholder="请输入" clearable style="width:140px" /></el-form-item>
        <el-form-item label="客户名称"><el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.customer_name" placeholder="请输入" clearable style="width:140px" /></el-form-item>
        <el-form-item label="结算方式">
          <el-select v-model="searchForm.settlement_method" placeholder="请选择" clearable style="width:100px">
            <el-option label="现结" value="CASH" />
            <el-option label="月结" value="MONTHLY" />
            <el-option label="挂账" value="CREDIT" />
            <el-option label="预付款" value="PREPAYMENT" />
          </el-select>
        </el-form-item>
        <el-form-item label="审核状态">
          <el-select v-model="searchForm.audit_status" placeholder="请选择" clearable style="width:100px">
            <el-option label="未审核" :value="0" />
            <el-option label="审核通过" :value="1" />
            <el-option label="已反审核" :value="2" />
            <el-option label="审核失败" :value="3" />
          </el-select>
        </el-form-item>
        <el-form-item label="创建时间">
          <el-date-picker
            v-model="searchForm.created_at"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            clearable
            :shortcuts="orderDateRangeShortcuts"
            :disabled-date="disableFutureOrderDate"
            class="order-date-range-picker"
            popper-class="order-date-range-popper"
            style="width: 280px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </template>
    <template #actions>
      <el-button v-perm="'POST /api/v1/tenant-sales-orders/create'" type="primary" @click="handleAdd"><el-icon><Plus /></el-icon>新增</el-button>
      <el-button v-perm="'POST /api/v1/tenant-sales-orders/import'" @click="openImport('upload')"><el-icon><Upload /></el-icon>批量导入</el-button>
      <el-button v-perm="'GET /api/v1/import-tasks/sales-order/list'" @click="openImport('records')">导入记录</el-button>
      <el-button v-perm="'POST /api/v1/tenant-sales-orders/audit'" :disabled="!selectedRows.length" @click="handleBatchAudit(1)"><el-icon><Check /></el-icon>批量审核</el-button>
      <el-button v-perm="'POST /api/v1/tenant-sales-orders/warehouse/status/update'" :disabled="!selectedRows.length" @click="handleBatchSendWarehouse"><el-icon><Van /></el-icon>发送仓库</el-button>
      <el-button v-perm="'POST /api/v1/tenant-sales-orders/warehouse/cancel-send'" :disabled="!selectedRows.length" @click="handleBatchCancelSend"><el-icon><Back /></el-icon>撤销发送</el-button>
    </template>
    <template #table>
      <el-table border :data="initialLoading ? skeletonRows : tableData" :class="{ 'table-skeleton': initialLoading }" stripe size="small" style="width:100%" row-class-name="table-row" v-loading="loading && !initialLoading" @selection-change="handleSelectionChange" @sort-change="handleSortChange">
        <el-table-column type="selection" width="40" fixed="left" />
        <el-table-column type="index" :index="(idx: number) => (pagination.page - 1) * pagination.pageSize + idx + 1" label="" width="55" align="center" fixed="left" />
        <el-table-column prop="sales_order_no" label="单据编号" min-width="200" show-overflow-tooltip fixed="left" sortable="custom">
          <template #default="{ row }">
            <span v-perm="'GET /api/v1/tenant-sales-orders/detail'" class="cell-link" @click="handleEdit(row)">{{ row.sales_order_no }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="bill_type" label="单据类型" min-width="100" show-overflow-tooltip />
        <el-table-column prop="customer_name" label="客户名称" min-width="120" show-overflow-tooltip sortable="custom" />
        <el-table-column prop="settlement_method" label="结算方式" min-width="90" show-overflow-tooltip sortable="custom" />
        <el-table-column prop="settlement_bank_name" label="结算银行" min-width="110" show-overflow-tooltip>
          <template #default="{ row }"><span :class="{ 'cell-empty': !row.settlement_bank_name }">{{ row.settlement_bank_name || '-' }}</span></template>
        </el-table-column>
        <!-- total_sales_amount 后端 list/search 白名单未包含，不支持升降序，仅展示 -->
        <el-table-column prop="total_sales_amount" label="销售金额" show-overflow-tooltip width="100" align="right" />
        <el-table-column prop="use_prepayment_amount" label="预付款" width="90" align="right">
          <template #default="{ row }"><span :class="{ 'cell-empty': row.use_prepayment_amount === '0.00' }">{{ row.use_prepayment_amount === '0.00' ? '-' : row.use_prepayment_amount }}</span></template>
        </el-table-column>
        <el-table-column prop="use_gift_amount" label="赠送" width="80" align="right">
          <template #default="{ row }"><span :class="{ 'cell-empty': row.use_gift_amount === '0.00' }">{{ row.use_gift_amount === '0.00' ? '-' : row.use_gift_amount }}</span></template>
        </el-table-column>
        <el-table-column prop="rounding_amount" label="抹零" width="80" align="right">
          <template #default="{ row }"><span :class="{ 'cell-empty': row.rounding_amount === '0.00' }">{{ row.rounding_amount === '0.00' ? '-' : row.rounding_amount }}</span></template>
        </el-table-column>
        <el-table-column prop="receivable_amount" label="应收金额" show-overflow-tooltip width="100" align="right" sortable="custom" />
        <el-table-column prop="pending_receivable_amount" label="待收金额" width="130" align="right">
          <template #header><el-tooltip :content="PENDING_AMOUNT_HEADER_TIP" placement="top"><span>待收金额 ⓘ</span></el-tooltip></template>
          <template #default="{ row }"><PendingDocumentAmount :value="row.pending_receivable_amount" :audit-status="row.audit_status" /></template>
        </el-table-column>
        <el-table-column prop="outbound_date" label="出库日期" width="110" align="center" sortable="custom" show-overflow-tooltip>
          <template #default="{ row }"><span :class="{ 'cell-empty': !row.outbound_date }">{{ row.outbound_date || '-' }}</span></template>
        </el-table-column>
        <el-table-column prop="audit_status" label="审核状态" width="100" align="center" sortable="custom">
          <template #default="{ row }">
            <el-tag :type="auditTagType(row.audit_status)" size="small">{{ auditLabel(row.audit_status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="warehouse_status_name" label="仓库状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="warehouseTagType(row.warehouse_status)" size="small">{{ row.warehouse_status_name || warehouseLabel(row.warehouse_status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_by_name" label="创建人" min-width="90" show-overflow-tooltip align="center" sortable="custom" />
        <el-table-column prop="created_at" label="创建时间" width="170" sortable="custom" show-overflow-tooltip>
          <template #default="{ row }">{{ formatTableDate(row.created_at) }}</template>
        </el-table-column>
        <el-table-column class-name="wms-table-actions" label="操作" :width="Math.max(300, Number(300) || 0)" fixed="right" align="center">
          <template #default="{ row }">
            <TableRowActions><div class="sales-order-actions">
            <el-button v-perm="'GET /api/v1/tenant-sales-orders/detail'" link type="primary" size="small" @click="handleView(row)">查看</el-button>
            <el-button v-perm="'POST /api/v1/tenant-sales-orders/update'" link type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button v-perm="'GET /api/v1/tenant-sales-orders/print/pdf'" :loading="printingId === row.sales_order_id" link type="primary" size="small" @click="handlePrintPdf(row)">打印</el-button>
            <el-button v-if="row.audit_status === 0" v-perm="'POST /api/v1/tenant-sales-orders/audit'" link type="success" size="small" @click="handleAudit(row, 1)">审核</el-button>
            <el-button v-if="row.audit_status === 1" v-perm="'POST /api/v1/tenant-sales-orders/unaudit'" link type="warning" size="small" @click="handleAudit(row, 2)">反审核</el-button>
            <el-button v-if="row.audit_status === 0" v-perm="'POST /api/v1/tenant-sales-orders/delete'" link type="danger" size="small" @click="handleDelete(row)">删除</el-button>
            <el-dropdown v-if="row.warehouse_status >= 1" trigger="click" @command="(cmd: string) => handleRowCommand(cmd, row)">
              <el-button link type="primary" size="small" aria-label="更多操作"><el-icon :size="14"><MoreFilled /></el-icon></el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <!-- 下拉项在 teleport 层，v-perm 覆盖不到，改用 v-if 判权限 -->
                  <el-dropdown-item v-if="row.warehouse_status >= 1 && row.can_cancel_send && permissionStore.hasUrlPerm('POST /api/v1/tenant-sales-orders/warehouse/cancel-send')" command="cancelSend">撤销发送</el-dropdown-item>
                  <el-dropdown-item v-if="row.warehouse_status === 1 && permissionStore.hasUrlPerm('POST /api/v1/tenant-sales-orders/warehouse/return')" command="warehouseReturn">仓库退回</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            </div></TableRowActions>
          </template>
        </el-table-column>
      </el-table>
    </template>
  </ListTemplate>

  <!-- 销售订单「本次隐藏内容」选择（PDF-EXPORT-20261124114618 批次） -->
  <PdfExportDialog
    ref="pdfDialogRef"
    v-model="pdfDialog.visible"
    kind="sales"
    :bill-id="pdfDialog.billId"
    :bill-no="pdfDialog.billNo"
    :preview-fetcher="previewSalesPdf"
    @confirm="onPdfDialogConfirm"
  />

  <!-- 审核预览弹窗 -->
  <AuditPreviewDialog
    v-model="auditPreviewDialog.visible"
    :loading="auditPreviewDialog.loading"
    :data="auditPreviewDialog.data"
    :order-count="auditPreviewDialog.orderCount"
    @confirm="handleAuditPreviewConfirm"
    @update:model-value="handleAuditDialogVisibilityChange"
  />

  <!-- 仓库退回弹窗 -->
  <el-dialog v-model="returnDialogVisible" title="仓库退回" width="400px" :close-on-click-modal="false">
    <el-form label-width="80px">
      <el-form-item label="退回原因">
        <el-input v-model="returnRemark" type="textarea" :rows="3" placeholder="请输入退回原因（必填）" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="returnDialogVisible = false">取消</el-button>
      <el-button type="primary" :disabled="!returnRemark.trim()" @click="confirmReturn">确认退回</el-button>
    </template>
  </el-dialog>

  <BatchImportDialog
    v-model="importDialogVisible"
    title="销售订单导入"
    task-type="sales-order"
    :initial-tab="importInitialTab"
    :template-url="importTemplateUrl"
    template-name="销售订单导入模板.xlsx"
    rules="明细表中的先进先出列可填写 0、1、是或否，留空默认为是。"
    :import-fn="importSalesOrders"
    @success="loadData()"
  />
  </template>
</template>

<script setup lang="ts">
import { onSearchEnter } from '@/utils/searchEnter'
import { confirmAction } from '@/utils/actionDialog'
import { showErrorDialog } from '@/utils/errorFeedback'
import { ref, reactive, onMounted, computed } from 'vue'
import { z } from 'zod'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Plus, Check, Van, Back, MoreFilled, Upload } from '@element-plus/icons-vue'
import {
  getSalesOrderListV2, searchSalesOrdersV2, deleteSalesOrderV2,
  auditSalesOrderV2, unauditSalesOrderV2, sendSalesOrderToWarehouseV2, warehouseReturnSalesOrderV2, cancelSendSalesOrderV2,
  getSalesAuditPreview, printSalesOrderPdf, importSalesOrders,
  type SalesOrderListItemV2, type SalesAuditStatus, type SalesAuditPreview,
} from '@/api'
import ListTemplate from '@/views/common/ListTemplate.vue'
import PendingDocumentAmount from '@/components/PendingDocumentAmount.vue'
import { formatPendingDocumentAmount, PENDING_AMOUNT_HEADER_TIP } from '@/utils/pendingDocumentAmount'
import { useTableSkeleton } from '@/composables/useTableSkeleton'
import BatchImportDialog from '@/views/common/BatchImportDialog.vue'
import AuditPreviewDialog from '@/views/purchase/AuditPreviewDialog.vue'
import type { AuditPreviewAggregated } from '@/api'
import { useTableSort } from '@/composables/useTableSort'
import { downloadPdf } from '@/utils/download'
import PdfExportDialog from '@/components/PdfExportDialog.vue'
import type { PdfExportSnapshot } from '@/utils/pdfExport'
import type { PdfPreviewRequest } from '@/utils/pdfPreview'
import { formatTableDate } from '@/utils/date'
import { global_opt_width } from '@/utils/data'
import { IMPORT_TEMPLATES } from '@/config/importTemplates'
import { disableFutureOrderDate, orderDateRangeShortcuts } from '@/utils/orderDateRange'
import { useAgentPage } from '@/composables/useAgentPage'
import type { WmsAgentActionDefinition, WmsAgentConfirmation } from '@/agent/types'
import { agentUiBridge } from '@/agent/runtime/agentUiBridge'
import { toUiConfirmationRequest } from '@/agent/dispatcherTool'
import { usePermissionStore } from '@/stores/permission'
import { useTradeModeStore } from '@/stores/tradeMode'
import TradeBillList from '@/views/trade/TradeBillList.vue'

const router = useRouter()
const permissionStore = usePermissionStore()
// 天心贸易模式：本页就地切换为天心销货单（后端已按模块态封锁 WMS 采购/销售接口）
const tradeModeStore = useTradeModeStore()
const isTianxinTrade = computed(() => tradeModeStore.isTianxin)
const tableData = ref<SalesOrderListItemV2[]>([])
const selectedRows = ref<SalesOrderListItemV2[]>([])
const loading = ref(false)
/** 首屏骨架：仅首次加载出骨架，翻页/切回标签页仍用遮罩 */
const { initialLoading, skeletonRows } = useTableSkeleton(loading)
/** 正在生成 PDF 的单据 ID：用于按钮 loading，同时避免并发下载被浏览器拦截 */
const printingId = ref('')
/** 销售订单「本次隐藏内容」选择框（PDF-EXPORT-20261124114618） */
const pdfDialogRef = ref<InstanceType<typeof PdfExportDialog> | null>(null)
const pdfDialog = ref<{ visible: boolean; billId: string; billNo: string }>({ visible: false, billId: '', billNo: '' })
const searchForm = reactive({ sales_order_no: '', customer_name: '', settlement_method: '', audit_status: '' as number | '', created_at: null as [string, string] | null })
const pagination = reactive({ page: 1, pageSize: 20, total: 0 })
const { sortBy, sortOrder, handleSortChange } = useTableSort(loadData)

const importDialogVisible = ref(false)
const importInitialTab = ref<'upload' | 'records'>('upload')
const importTemplateUrl = IMPORT_TEMPLATES['sales-order']

function openImport(tab: 'upload' | 'records') {
  importInitialTab.value = tab
  importDialogVisible.value = true
}

const exportColumns = [
  { key: 'sales_order_no', label: '单据编号' }, { key: 'bill_type', label: '单据类型' },
  { key: 'settlement_method', label: '结算方式' }, { key: 'customer_name', label: '客户名称' },
  { key: 'total_sales_amount', label: '销售金额' }, { key: 'receivable_amount', label: '应收金额' },
  { key: 'pending_receivable_amount', label: '待收金额' },
  { key: 'outbound_date', label: '出库日期' }, { key: 'created_at', label: '创建时间' },
]

// 仓库退回
const exportData = computed(() => tableData.value.map(row => ({
  ...row,
  pending_receivable_amount: formatPendingDocumentAmount(row.pending_receivable_amount, row.audit_status),
})))

const returnDialogVisible = ref(false)
const returnRemark = ref('')
const pendingReturnId = ref('')

const AUDIT_LABELS: Record<number, string> = { 0: '未审核', 1: '审核通过', 2: '已反审核', 3: '审核失败' }
function auditLabel(status: number) { return AUDIT_LABELS[status] || '-' }
function auditTagType(status: number) {
  if (status === 1) return 'success'
  if (status === 3) return 'danger'
  if (status === 2) return 'warning'
  return 'info'
}

const WAREHOUSE_LABELS: Record<number, string> = { 0: '未发送', 1: '已发送仓库', 2: '仓库退回', 3: '已出库完成' }
function warehouseLabel(status: number) { return WAREHOUSE_LABELS[status] || '-' }
function warehouseTagType(status: number) {
  if (status === 3) return 'success'
  if (status === 1) return 'primary'
  if (status === 2) return 'warning'
  return 'info'
}

async function loadData(signal?: AbortSignal): Promise<number> {
  loading.value = true
  try {
    const hasSearch = searchForm.sales_order_no.trim() || searchForm.customer_name.trim() || searchForm.settlement_method || searchForm.audit_status !== '' || !!(searchForm.created_at && (searchForm.created_at[0] || searchForm.created_at[1]))
    if (hasSearch) {
      const fields: string[] = []
      const values: Record<string, unknown> = {}
      if (searchForm.sales_order_no.trim()) { fields.push('sales_order_no'); values['sales_order_no'] = searchForm.sales_order_no.trim() }
      if (searchForm.customer_name.trim()) { fields.push('customer_name'); values['customer_name'] = searchForm.customer_name.trim() }
      if (searchForm.settlement_method) { fields.push('settlement_method'); values['settlement_method'] = searchForm.settlement_method }
      if (searchForm.audit_status !== '') { fields.push('audit_status'); values['audit_status'] = searchForm.audit_status }
      if (searchForm.created_at && (searchForm.created_at[0] || searchForm.created_at[1])) {
        fields.push('created_at')
        values['created_at'] = { start_time: searchForm.created_at[0] || undefined, end_time: searchForm.created_at[1] || undefined }
      }
      const res = await searchSalesOrdersV2({
        search_field: JSON.stringify(fields),
        search_value: JSON.stringify(values),
        page: pagination.page,
        page_size: pagination.pageSize,
        sort_by: sortBy.value || undefined,
        sort_order: sortOrder.value || undefined,
      }, { signal })
      tableData.value = res.data.sales_orders || []
      pagination.total = res.data.total ?? 0
    } else {
      const res = await getSalesOrderListV2({
        page: pagination.page,
        page_size: pagination.pageSize,
        sort_by: sortBy.value || undefined,
        sort_order: sortOrder.value || undefined,
      }, { signal })
      tableData.value = res.data.sales_orders || []
      pagination.total = res.data.total ?? 0
    }
    return pagination.total
  } catch (error) {
    if (signal?.aborted) throw signal.reason
    tableData.value = []
    pagination.total = 0
    if (signal) throw error
    return 0
  } finally {
    loading.value = false
  }
}

function handleSearch() { pagination.page = 1; loadData() }
function handleReset() {
  Object.assign(searchForm, { sales_order_no: '', customer_name: '', settlement_method: '', audit_status: '', created_at: null })
  handleSearch()
}
function handleSelectionChange(rows: SalesOrderListItemV2[]) { selectedRows.value = rows }
function handleAdd() { router.push({ path: '/common/add', query: { type: 'salesOrder' } }) }
function handleEdit(row: SalesOrderListItemV2) {
  sessionStorage.setItem('editData:salesOrder', JSON.stringify(row))
  router.push({ path: '/common/add', query: { type: 'salesOrder', id: row.sales_order_id, mode: 'edit' } })
}
// 查看态：复用 AddTemplate 的只读渲染（readonly=1），表单全部禁用、可看图片/附件
function handleView(row: SalesOrderListItemV2) {
  sessionStorage.setItem('editData:salesOrder', JSON.stringify(row))
  router.push({ path: '/common/add', query: { type: 'salesOrder', id: row.sales_order_id, mode: 'edit', readonly: '1' } })
}

/**
 * 打印销售订单：先弹「本次隐藏内容」选择框，确认后生成 PDF 并下载。
 * 文件名由快照决定：未隐藏单号时 `销售订单_{sales_order_no}.pdf`；
 * 隐藏 document.order_no 时固定 `销售订单.pdf`（不可回填单号/ID）。
 */
async function handlePrintPdf(row: SalesOrderListItemV2) {
  if (!row.sales_order_id || printingId.value) return
  pdfDialog.value = { visible: true, billId: row.sales_order_id, billNo: row.sales_order_no || '' }
}

/** 弹窗左侧预览取数：与下载走同一接口、同一组参数 */
function previewSalesPdf(req: PdfPreviewRequest): Promise<Blob> {
  return printSalesOrderPdf(req.billId, {
    hide_fields: req.hideFields,
    hide_sections: req.hideSections,
  })
}

/** 弹窗确认：用不可变快照发请求并保存 */
async function onPdfDialogConfirm(snapshot: PdfExportSnapshot) {
  const dialog = pdfDialogRef.value
  dialog?.startSubmitting()
  printingId.value = snapshot.billId
  try {
    await downloadPdf({
      request: () => printSalesOrderPdf(snapshot.billId, {
        hide_fields: snapshot.hideFields,
        hide_sections: snapshot.hideSections,
      }),
      fileName: snapshot.fileName,
      successMessage: '销售订单已开始下载'
    })
    pdfDialog.value.visible = false
  } catch {
    /* downloadPdf 已提示后端错误文案；保留弹窗让用户调整选项后重试 */
  } finally {
    printingId.value = ''
    pdfDialogRef.value?.finish()
  }
}

async function handleDelete(row: SalesOrderListItemV2) {
  try {
    await confirmAction(`确认删除销售订单「${row.sales_order_no}」？`, '提示', { confirmButtonText: '确认删除', type: 'warning' })
    await deleteSalesOrderV2(row.sales_order_id)
    ElMessage.success('删除成功')
    loadData()
  } catch {}
}

// 审核预览弹窗状态
const auditPreviewDialog = reactive<{
  visible: boolean
  loading: boolean
  submitting: boolean
  data: AuditPreviewAggregated | null
  orderCount: number
  ids: string[]
  agentConfirmationId: string
}>({ visible: false, loading: false, submitting: false, data: null, orderCount: 0, ids: [], agentConfirmationId: '' })

function aggregateSalesAuditPreview(items: SalesAuditPreview[]): AuditPreviewAggregated {
  const sum = (key: keyof SalesAuditPreview) =>
    items.reduce((acc, item) => {
      const val = (item as any)[key]
      return acc + (typeof val === 'string' ? Number(val) || 0 : Number(val) || 0)
    }, 0).toFixed(4)
  return {
    has_gift_overflow: items.some(i => i.has_gift_overflow),
    gift_overflow_amount: sum('gift_overflow_amount'),
    requested_gift_amount: sum('requested_gift_amount'),
    actual_gift_amount: sum('actual_gift_amount'),
    has_prepayment_overflow: items.some(i => i.has_prepayment_overflow),
    prepayment_overflow_amount: sum('prepayment_overflow_amount'),
    requested_prepayment_amount: sum('requested_prepayment_amount'),
    actual_prepayment_amount: sum('actual_prepayment_amount'),
  }
}

async function openAuditPreview(ids: string[]) {
  auditPreviewDialog.ids = ids
  auditPreviewDialog.orderCount = ids.length
  auditPreviewDialog.data = null
  auditPreviewDialog.visible = true
  auditPreviewDialog.loading = true
  try {
    const res = await getSalesAuditPreview(ids)
    auditPreviewDialog.data = aggregateSalesAuditPreview(res.data.items)
  } catch {
    showErrorDialog('审核预检失败')
    auditPreviewDialog.visible = false
  } finally {
    auditPreviewDialog.loading = false
  }
}

async function handleAuditPreviewConfirm() {
  if (auditPreviewDialog.agentConfirmationId) {
    agentUiBridge.resolveConfirmation(auditPreviewDialog.agentConfirmationId, true)
    return
  }
  if (auditPreviewDialog.submitting) return
  auditPreviewDialog.submitting = true
  try {
    await auditSalesOrderV2(auditPreviewDialog.ids, 1)
    ElMessage.success('审核成功')
    auditPreviewDialog.visible = false
    loadData()
  } catch {
    showErrorDialog('审核失败')
  } finally {
    auditPreviewDialog.submitting = false
  }
}

function handleAuditDialogVisibilityChange(visible: boolean) {
  if (!visible && auditPreviewDialog.agentConfirmationId) {
    agentUiBridge.resolveConfirmation(auditPreviewDialog.agentConfirmationId, false)
  }
}

async function handleAudit(row: SalesOrderListItemV2, targetStatus: SalesAuditStatus) {
  if (targetStatus === 1) {
    await openAuditPreview([row.sales_order_id])
    return
  }
  const actionMap: Record<number, string> = { 2: '反审核', 0: '重置待审核', 3: '审核失败' }
  try {
    await confirmAction(`确认将订单「${row.sales_order_no}」设为${actionMap[targetStatus]}？`, '审核确认', { type: 'warning' })
    if (targetStatus === 2) {
      await unauditSalesOrderV2(row.sales_order_id)
    } else {
      await auditSalesOrderV2(row.sales_order_id, targetStatus)
    }
    ElMessage.success(`${actionMap[targetStatus]}成功`)
    loadData()
  } catch {}
}

async function handleBatchAudit(targetStatus: SalesAuditStatus) {
  const ids = selectedRows.value.filter(r => r.audit_status === 0).map(r => r.sales_order_id)
  if (!ids.length) { ElMessage.warning('请选择未审核的订单'); return }
  await openAuditPreview(ids)
}

async function handleBatchSendWarehouse() {
  const ids = selectedRows.value.filter(r => r.audit_status === 1 && r.warehouse_status === 0).map(r => r.sales_order_id)
  if (!ids.length) { ElMessage.warning('请选择已审核且未发送仓库的订单'); return }
  try {
    await confirmAction(`确认将 ${ids.length} 个订单发送仓库？`, '发送仓库', { type: 'warning' })
    await sendSalesOrderToWarehouseV2(ids)
    ElMessage.success('发送仓库成功')
    loadData()
  } catch {}
}

function handleRowCommand(command: string, row: SalesOrderListItemV2) {
  if (command === 'cancelSend') handleCancelSend(row)
  if (command === 'warehouseReturn') { pendingReturnId.value = row.sales_order_id; returnRemark.value = ''; returnDialogVisible.value = true }
}

async function handleCancelSend(row: SalesOrderListItemV2) {
  try {
    await confirmAction(`确认撤销发送仓库「${row.sales_order_no}」？`, '撤销发送', { type: 'warning' })
    await cancelSendSalesOrderV2([row.sales_order_id])
    ElMessage.success('撤销成功')
    loadData()
  } catch {}
}

async function confirmReturn() {
  try {
    await warehouseReturnSalesOrderV2(pendingReturnId.value, returnRemark.value.trim())
    ElMessage.success('退回成功')
    returnDialogVisible.value = false
    loadData()
  } catch {}
}

async function handleBatchCancelSend() {
  const ids = selectedRows.value.filter(r => r.can_cancel_send).map(r => r.sales_order_id)
  if (!ids.length) { showErrorDialog('没有可撤销发送的订单（需已发送仓库且未出库）'); return }
  try {
    await confirmAction(`确认撤销发送 ${ids.length} 个订单？`, '撤销发送', { type: 'warning' })
    await cancelSendSalesOrderV2(ids)
    ElMessage.success('撤销成功')
    loadData()
  } catch {}
}

const salesOrderSearchSchema = z.object({
  salesOrderNo: z.string().trim().optional(),
  customerName: z.string().trim().optional(),
  settlementMethod: z.string().trim().optional(),
  auditStatus: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional(),
  createdStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  createdEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.number().int().positive().optional(),
})

const salesOrderAuditSchema = z.object({
  salesOrderId: z.string().min(1),
  salesOrderNo: z.string().min(1),
})

const salesOrderSearchAction = {
  id: 'sales-order.search',
  title: '查询销售订单',
  description: '按订单号、客户、结算方式、审核状态和创建日期查询销售订单。',
  inputSchema: salesOrderSearchSchema,
  inputGuide:
    'salesOrderNo?: string, customerName?: string, settlementMethod?: string, auditStatus?: 0|1|2|3, createdStart?: YYYY-MM-DD, createdEnd?: YYYY-MM-DD, page?: positive integer',
  risk: 'read',
  confirmation: 'none',
  execute: async (input, context) => {
    Object.assign(searchForm, {
      sales_order_no: input.salesOrderNo ?? '',
      customer_name: input.customerName ?? '',
      settlement_method: input.settlementMethod ?? '',
      audit_status: input.auditStatus ?? '',
      created_at:
        input.createdStart || input.createdEnd
          ? [input.createdStart ?? '', input.createdEnd ?? '']
          : null,
    })
    pagination.page = input.page ?? 1
    const total = await loadData(context.signal)
    return { total, visible: tableData.value.length }
  },
  summarizeResult: ({ total, visible }) =>
    `销售订单查询完成，共 ${total} 条，当前页显示 ${visible} 条。`,
} satisfies WmsAgentActionDefinition<z.infer<typeof salesOrderSearchSchema>, { total: number; visible: number }>

const salesOrderAuditAction = {
  id: 'sales-order.audit-approve',
  title: '审核通过销售订单',
  description: '将当前页面中一张未审核销售订单变更为审核通过，必须预检并等待用户确认。',
  inputSchema: salesOrderAuditSchema,
  inputGuide: 'salesOrderId: string, salesOrderNo: string；必须同时匹配当前表格中的同一张未审核订单',
  risk: 'state-change',
  confirmation: 'preview',
  prepareConfirmation: async (input, context): Promise<WmsAgentConfirmation> => {
    const row = tableData.value.find((item) => item.sales_order_id === input.salesOrderId)
    if (!row || row.sales_order_no !== input.salesOrderNo) {
      throw new Error('目标订单不在当前页面，或订单 ID 与编号不匹配')
    }
    if (row.audit_status !== 0) {
      throw new Error(`订单 ${row.sales_order_no} 当前不是未审核状态`)
    }

    const response = await getSalesAuditPreview([row.sales_order_id], { signal: context.signal })
    const preview = aggregateSalesAuditPreview(response.data.items)
    return {
      title: `确认审核订单 ${row.sales_order_no}`,
      summary: '审核通过后将更新订单状态，并按预检结果处理赠送金额与预付款。',
      details: [
        { label: '订单编号', value: row.sales_order_no },
        { label: '客户', value: row.customer_name || '-' },
        { label: '当前状态', value: '未审核' },
        { label: '目标状态', value: '审核通过' },
      ],
      uiPayload: { preview, salesOrderId: row.sales_order_id },
    }
  },
  requestConfirmation: async (confirmation, context) => {
    const payload = confirmation.uiPayload as {
      preview: AuditPreviewAggregated
      salesOrderId: string
    }
    const request = toUiConfirmationRequest(confirmation, context, 'sales-order.audit-approve')
    return agentUiBridge.requestConfirmation(request, context.signal, {
      onOpen: () => {
        auditPreviewDialog.ids = [payload.salesOrderId]
        auditPreviewDialog.orderCount = 1
        auditPreviewDialog.data = payload.preview
        auditPreviewDialog.loading = false
        auditPreviewDialog.submitting = false
        auditPreviewDialog.agentConfirmationId = request.confirmationId
        auditPreviewDialog.visible = true
      },
      onSettled: () => {
        auditPreviewDialog.agentConfirmationId = ''
        auditPreviewDialog.visible = false
      },
    })
  },
  execute: async (input, context) => {
    const response = await auditSalesOrderV2(input.salesOrderId, 1, { signal: context.signal })
    return response.data.updated_count
  },
  onSuccess: async (_result, _input, context) => {
    ElMessage.success('审核成功')
    await loadData(context.signal)
  },
  summarizeResult: (updatedCount) => `销售订单审核完成，成功更新 ${updatedCount} 张订单。`,
} satisfies WmsAgentActionDefinition<z.infer<typeof salesOrderAuditSchema>, number>

// AI 助手页面注册：与采购侧（PurchaseGenericList 按场景条件注册）同款——
// 天心贸易模式下本页渲染的是天心销货单，不再注册 WMS「销售订单」页面与动作，
// 避免助手给出必然 403 的 WMS 动作（如审核 /tenant-sales-orders/audit）
if (!isTianxinTrade.value) {
  useAgentPage(
    {
      id: 'sales.order.list',
      title: '销售订单',
      routePath: '/sales/order',
      description: '销售订单查询与单张审核页面。审核只允许从未审核变更为审核通过。',
      getContext: () => ({
        visibleOrders: tableData.value.map((row) => ({
          salesOrderId: row.sales_order_id,
          salesOrderNo: row.sales_order_no,
          auditStatus: row.audit_status,
        })),
      }),
    },
    [salesOrderSearchAction, salesOrderAuditAction],
  )
}

onMounted(() => {
  // 天心模式下本页渲染天心销货单（TradeBillList 自行加载），不再拉 WMS 销售订单
  if (!isTianxinTrade.value) loadData()
})
</script>

<style scoped>
.cell-empty { color: var(--text-tertiary); }
/* 独立布局按钮，避免单元格的单行省略号伪装成更多按钮。 */
.sales-order-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.sales-order-actions > :deep(.el-button),
.sales-order-actions > :deep(.el-dropdown) {
  flex: 0 0 auto;
  margin: 0;
}
</style>
