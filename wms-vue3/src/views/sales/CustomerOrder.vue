<template>
  <ListTemplate
    title="客户订货单"
    v-model:page="pagination.page"
    v-model:page-size="pagination.pageSize"
    :total="pagination.total"
    @page-change="loadData"
    @add="handleAdd"
    :show-export="true"
    :export-columns="exportColumns"
    :export-data="tableData"
    export-file-name="客户订货单"
  >
    <template #search>
      <el-form :model="searchForm" inline size="default">
        <el-form-item label="订货单号"><el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.order_no" placeholder="请输入" clearable style="width:140px" /></el-form-item>
        <el-form-item label="客户名称"><el-input @keydown.enter="onSearchEnter($event, handleSearch)" v-model="searchForm.customer_name" placeholder="请输入" clearable style="width:140px" /></el-form-item>
        <el-form-item label="审核状态">
          <el-select v-model="searchForm.audit_status" placeholder="请选择" clearable style="width:100px">
            <el-option label="待审核" :value="0" />
            <el-option label="审核通过" :value="1" />
            <el-option label="已反审核" :value="2" />
            <el-option label="审核失败" :value="3" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </template>
    <template #actions>
      <el-button v-perm="'POST /api/v1/tenant-customer-orders/create'" type="primary" @click="handleAdd"><el-icon><Plus /></el-icon>新增订货单</el-button>
      <el-button v-perm="'POST /api/v1/tenant-customer-orders/audit'" :disabled="!selectedRows.length" @click="handleBatchAudit"><el-icon><Check /></el-icon>批量审核</el-button>
    </template>
    <template #table>
      <el-table border :data="initialLoading ? skeletonRows : tableData" :class="{ 'table-skeleton': initialLoading }" stripe size="small" style="width:100%" row-class-name="table-row" v-loading="loading && !initialLoading" @selection-change="handleSelectionChange">
        <el-table-column type="selection" width="40" fixed="left" />
        <el-table-column type="index" :index="(idx: number) => (pagination.page - 1) * pagination.pageSize + idx + 1" label="" width="55" align="center" fixed="left" />
        <el-table-column prop="order_no" label="订货单号" min-width="200" show-overflow-tooltip fixed="left">
          <template #default="{ row }">
            <span v-perm="'GET /api/v1/tenant-customer-orders/detail'" class="cell-link" @click="handleEdit(row)">{{ row.order_no }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="customer_name" label="客户名称" min-width="140" show-overflow-tooltip />
        <el-table-column prop="audit_status" label="审核状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="auditTagType(row.audit_status)" size="small">{{ auditLabel(row.audit_status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_by_name" label="创建人" min-width="90" show-overflow-tooltip align="center" />
        <el-table-column prop="created_at" label="创建时间" width="170" show-overflow-tooltip>
          <template #default="{ row }">{{ formatTableDate(row.created_at) }}</template>
        </el-table-column>
        <el-table-column class-name="wms-table-actions" label="操作" :width="Math.max(300, Number(240) || 0)" fixed="right" align="center">
          <template #default="{ row }">
            <TableRowActions><div class="action-btns">
              <el-button v-perm="'POST /api/v1/tenant-customer-orders/update'" link type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
              <el-button v-perm="'GET /api/v1/tenant-customer-orders/detail'" link type="primary" size="small" @click="openDetail(row)">详情</el-button>
              <el-button v-perm="'GET /api/v1/tenant-customer-orders/print/pdf'" :loading="printingId === row.customer_order_id" link type="primary" size="small" @click="handlePrintPdf(row)">打印</el-button>
              <el-button v-if="row.audit_status === 0" v-perm="'POST /api/v1/tenant-customer-orders/audit'" link type="success" size="small" @click="handleAudit(row, 1)">审核</el-button>
              <el-button v-if="row.audit_status === 1" v-perm="'POST /api/v1/tenant-customer-orders/unaudit'" link type="warning" size="small" @click="handleAudit(row, 2)">反审核</el-button>
              <el-button v-if="row.audit_status === 2 || row.audit_status === 3" v-perm="'POST /api/v1/tenant-customer-orders/audit'" link type="info" size="small" @click="handleAudit(row, 0)">重置</el-button>
              <el-button v-if="row.audit_status !== 1" v-perm="'POST /api/v1/tenant-customer-orders/delete'" link type="danger" size="small" @click="handleDelete(row)">删除</el-button>
            </div></TableRowActions>
          </template>
        </el-table-column>
      </el-table>
    </template>
  </ListTemplate>

  <!-- 详情弹窗 -->
  <el-dialog v-model="detail.visible" title="客户订货单详情" width="1000px" destroy-on-close>
    <el-descriptions :column="3" border>
      <el-descriptions-item label="订货单号">{{ detail.order?.order_no }}</el-descriptions-item>
      <el-descriptions-item label="客户">{{ detail.order?.customer_name }}</el-descriptions-item>
      <el-descriptions-item label="审核状态">{{ auditLabel(detail.order?.audit_status) }}</el-descriptions-item>
      <el-descriptions-item label="备注" :span="3">{{ detail.order?.remark || '-' }}</el-descriptions-item>
      <el-descriptions-item label="图片" :span="3">
        <el-link v-for="f in detail.order?.images || []" :key="f.file_url" :href="f.file_url" target="_blank">{{ f.file_name }}&nbsp;</el-link>
        <span v-if="!detail.order?.images?.length">-</span>
      </el-descriptions-item>
      <el-descriptions-item label="附件" :span="3">
        <el-link v-for="f in detail.order?.attachments || []" :key="f.file_url" :href="f.file_url" target="_blank">{{ f.file_name }}&nbsp;</el-link>
        <span v-if="!detail.order?.attachments?.length">-</span>
      </el-descriptions-item>
    </el-descriptions>
    <el-table :data="detail.order?.items || []" border style="margin-top:16px">
      <el-table-column prop="product_code" label="产品编号" />
      <el-table-column prop="product_name" label="产品名称" min-width="180" />
      <el-table-column prop="unit_name" label="单位" />
      <el-table-column prop="qty" label="数量" />
      <el-table-column prop="project_name" label="项目" />
      <el-table-column prop="line_remark" label="明细备注" />
    </el-table>
    <template #footer>
      <el-button @click="detail.visible = false">关闭</el-button>
      <el-button
        v-if="detail.order"
        v-perm="'GET /api/v1/tenant-customer-orders/print/pdf'"
        type="primary"
        :loading="printingId === detail.order.customer_order_id"
        @click="handlePrintPdf(detail.order)"
      >
        <el-icon><Printer /></el-icon>下载 PDF
      </el-button>
    </template>
  </el-dialog>

  <!-- 客户订货单「本次隐藏内容」选择（PDF-EXPORT-20261124114618 批次）
       列表行打印与详情弹窗「下载 PDF」两个入口共用，避免详情入口漏掉本次隐藏能力 -->
  <PdfExportDialog
    ref="pdfDialogRef"
    v-model="pdfDialog.visible"
    kind="customerOrder"
    :bill-id="pdfDialog.billId"
    :bill-no="pdfDialog.billNo"
    :preview-fetcher="previewCustomerOrderPdf"
    @confirm="onPdfDialogConfirm"
  />
</template>

<script setup lang="ts">
import { onSearchEnter } from '@/utils/searchEnter'
import { confirmAction } from '@/utils/actionDialog'
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Plus, Check, Printer } from '@element-plus/icons-vue'
import ListTemplate from '@/views/common/ListTemplate.vue'
import { useTableSkeleton } from '@/composables/useTableSkeleton'
import { getCustomerOrderList, searchCustomerOrders, deleteCustomerOrder, auditCustomerOrder, unauditCustomerOrder, getCustomerOrderDetail, printCustomerOrderPdf, type CustomerOrder } from '@/api/modules/customerOrder'
import { downloadPdf } from '@/utils/download'
import PdfExportDialog from '@/components/PdfExportDialog.vue'
import type { PdfExportSnapshot } from '@/utils/pdfExport'
import type { PdfPreviewRequest } from '@/utils/pdfPreview'
import { formatTableDate } from '@/utils/date'

const router = useRouter()
const tableData = ref<CustomerOrder[]>([])
const selectedRows = ref<CustomerOrder[]>([])
const loading = ref(false)
/** 首屏骨架：仅首次加载出骨架，翻页/切回标签页仍用遮罩 */
const { initialLoading, skeletonRows } = useTableSkeleton(loading)
const searchForm = reactive({ order_no: '', customer_name: '', audit_status: '' as number | '' })
const pagination = reactive({ page: 1, pageSize: 20, total: 0 })
const detail = reactive<{ visible: boolean; order: CustomerOrder | null }>({ visible: false, order: null })
/** 正在生成 PDF 的单据 ID：用于按钮 loading，同时避免并发下载被浏览器拦截 */
const printingId = ref('')
/** 客户订货单「本次隐藏内容」选择框（列表行 + 详情弹窗两入口共用） */
const pdfDialogRef = ref<InstanceType<typeof PdfExportDialog> | null>(null)
const pdfDialog = ref<{ visible: boolean; billId: string; billNo: string }>({ visible: false, billId: '', billNo: '' })

const exportColumns = [
  { key: 'order_no', label: '订货单号' },
  { key: 'customer_name', label: '客户名称' },
  { key: 'created_by_name', label: '创建人' },
  { key: 'created_at', label: '创建时间' },
]

const AUDIT_LABELS: Record<number, string> = { 0: '待审核', 1: '审核通过', 2: '已反审核', 3: '审核失败' }
function auditLabel(status?: number) {
  return status === undefined || status === null ? '-' : (AUDIT_LABELS[status] || '-')
}
function auditTagType(status: number) {
  if (status === 1) return 'success'
  if (status === 3) return 'danger'
  if (status === 2) return 'warning'
  return 'info'
}

async function loadData() {
  loading.value = true
  try {
    const has = searchForm.order_no.trim() || searchForm.customer_name.trim() || searchForm.audit_status !== ''
    const params: Record<string, unknown> = { page: pagination.page, page_size: pagination.pageSize }
    if (has) {
      const fields: string[] = []
      const values: Record<string, unknown> = {}
      if (searchForm.order_no.trim()) { fields.push('order_no'); values.order_no = searchForm.order_no.trim() }
      if (searchForm.customer_name.trim()) { fields.push('customer_name'); values.customer_name = searchForm.customer_name.trim() }
      if (searchForm.audit_status !== '') { fields.push('audit_status'); values.audit_status = searchForm.audit_status }
      params.search_field = JSON.stringify(fields)
      params.search_value = JSON.stringify(values)
    }
    const res = has ? await searchCustomerOrders(params) : await getCustomerOrderList(params)
    tableData.value = res.data.customer_orders || []
    pagination.total = res.data.total || 0
  } catch {
    tableData.value = []
    pagination.total = 0
  } finally {
    loading.value = false
  }
}

function handleSearch() { pagination.page = 1; loadData() }
function handleReset() { Object.assign(searchForm, { order_no: '', customer_name: '', audit_status: '' }); handleSearch() }
function handleSelectionChange(rows: CustomerOrder[]) { selectedRows.value = rows }
function handleAdd() { router.push('/sales/customer-order/create') }
function handleEdit(row: CustomerOrder) { router.push({ path: '/sales/customer-order/create', query: { mode: 'edit', id: row.customer_order_id } }) }

async function handleDelete(row: CustomerOrder) {
  try {
    await confirmAction(`确认删除客户订货单「${row.order_no}」？`, '提示', { confirmButtonText: '确认删除', type: 'warning' })
    await deleteCustomerOrder(row.customer_order_id)
    ElMessage.success('删除成功')
    loadData()
  } catch {}
}

async function openDetail(row: CustomerOrder) {
  try {
    const r = await getCustomerOrderDetail(row.customer_order_id)
    detail.order = r.data
    detail.visible = true
  } catch {}
}

/**
 * 打印客户订货单：生成 PDF 并下载（列表行与详情弹窗共用）。
 * 文件名与后端 Content-Disposition 规则一致（客户订货单_{order_no}.pdf）。
 */
/**
 * 打印客户订货单：先弹「本次隐藏内容」选择框，确认后生成 PDF 并下载。
 * 列表行与详情弹窗两个入口共用本函数（CUS-10 要求两处都支持本次隐藏）。
 * 文件名由快照决定：未隐藏单号时 `客户订货单_{order_no}.pdf`；
 * 隐藏 document.order_no 时固定 `客户订货单.pdf`（不可回填单号/ID）。
 */
async function handlePrintPdf(row: CustomerOrder) {
  if (!row.customer_order_id || printingId.value) return
  pdfDialog.value = { visible: true, billId: row.customer_order_id, billNo: row.order_no || '' }
}

/** 弹窗左侧预览取数：与下载走同一接口、同一组参数 */
function previewCustomerOrderPdf(req: PdfPreviewRequest): Promise<Blob> {
  return printCustomerOrderPdf(req.billId, {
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
      request: () => printCustomerOrderPdf(snapshot.billId, {
        hide_fields: snapshot.hideFields,
        hide_sections: snapshot.hideSections,
      }),
      fileName: snapshot.fileName,
      successMessage: '客户订货单已开始下载'
    })
    pdfDialog.value.visible = false
  } catch {
    /* downloadPdf 已提示后端错误文案；保留弹窗让用户调整选项后重试 */
  } finally {
    printingId.value = ''
    pdfDialogRef.value?.finish()
  }
}

const AUDIT_ACTIONS: Record<number, string> = { 0: '重置', 1: '审核', 2: '反审核', 3: '审核失败' }
async function handleAudit(row: CustomerOrder, status: 0 | 1 | 2 | 3) {
  const action = AUDIT_ACTIONS[status] || '操作'
  try {
    await confirmAction(`确认${action} ${row.order_no}？`, '提示', { type: 'warning' })
    if (status === 2) {
      await unauditCustomerOrder([row.customer_order_id])
    } else {
      await auditCustomerOrder([row.customer_order_id], status)
    }
  } catch { return }
  ElMessage.success(`${action}成功`)
  loadData()
}

async function handleBatchAudit() {
  const pending = selectedRows.value.filter(r => r.audit_status === 0)
  if (!pending.length) { ElMessage.warning('请选择待审核（状态为待审核）的订货单'); return }
  const skipped = selectedRows.value.length - pending.length
  try {
    await confirmAction(`确认审核选中的 ${pending.length} 张待审核订货单${skipped ? `（另有 ${skipped} 张非待审核已跳过）` : ''}？`, '批量审核', { type: 'warning' })
    await auditCustomerOrder(pending.map(r => r.customer_order_id), 1)
  } catch { return }
  ElMessage.success('批量审核成功')
  loadData()
}

onMounted(loadData)
</script>

<style scoped>
.cell-empty { color: var(--text-tertiary); }
/* 操作列按钮紧凑排列，避免按钮过多时被截断成省略号 */
.action-btns { display: inline-flex; align-items: center; white-space: nowrap; }
.action-btns .el-button + .el-button { margin-left: 6px; }
</style>
