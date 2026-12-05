<template>
  <ListTemplate title="供应商预存款" :show-add="false" v-model:page="pagination.page" v-model:page-size="pagination.pageSize" :total="pagination.total" @page-change="loadData">
    <template #search>
      <el-form :model="search" inline>
        <el-form-item label="供应商"><el-input v-model="search.supplier_name" :disabled="!allowed('prepayment-summary/search')" clearable placeholder="请输入供应商名称" @keydown.enter="onSearchEnter($event, handleSearch)" /></el-form-item>
        <el-form-item label="供应商编码"><el-input v-model="search.supplier_code" :disabled="!allowed('prepayment-summary/search')" clearable placeholder="请输入供应商编码" @keydown.enter="onSearchEnter($event, handleSearch)" /></el-form-item>
        <el-form-item><el-button type="primary" @click="handleSearch">查询</el-button><el-button @click="resetSearch">重置</el-button></el-form-item>
      </el-form>
    </template>
    <template #table>
      <el-alert v-if="fields.hiddenPaths.value.length" title="部分信息受角色权限限制，已隐藏" type="info" :closable="false" />
      <el-alert v-if="failed" title="预存款数据加载失败，请重试" type="warning" :closable="false"><el-button link type="primary" @click="loadData">重新加载</el-button></el-alert>
      <div class="balance-totals">
        <div v-for="metric in visibleMetrics" :key="metric.key" class="balance-total"><span>{{ metric.label }}</span><strong>{{ money(summary[metric.key]) }}</strong></div>
      </div>
      <p class="balance-note">预存款使用统一账户余额，金额单位为元。汇总不随分页变化。</p>
      <el-table ref="tableRef" :data="rows" v-loading="loading" border stripe @sort-change="sort.handleSortChange">
        <el-table-column v-for="column in visibleColumns" :key="column.key" :prop="column.key" :label="column.label" :sortable="column.sortable ? 'custom' : false" :align="column.money ? 'right' : undefined" :min-width="column.money ? 200 : column.key === 'supplier_name' ? 180 : 120" show-overflow-tooltip>
          <template #default="{ row }">{{ column.money ? money(row[column.key]) : column.key === 'is_monthly_settlement' ? (Number(row[column.key]) === 1 ? '是' : '否') : row[column.key] ?? '-' }}</template>
        </el-table-column>
        <el-table-column class-name="wms-table-actions" v-if="canCreate || canLogs || canUsage" label="操作" width="420" fixed="right" align="center">
          <template #default="{ row }"><TableRowActions><el-button v-if="canCreate" :disabled="!row.supplier_id" link type="primary" @click="handleCreatePrepayment(row)">新增预存款</el-button><el-button v-if="canLogs" link type="primary" @click="openDetail(row, 'logs')">变动流水</el-button><el-button v-if="canUsage" link type="primary" @click="openDetail(row, 'usage')">使用明细</el-button></TableRowActions></template>
        </el-table-column>
      </el-table>
    </template>
  </ListTemplate>
  <el-dialog v-model="detailVisible" :title="`${supplierName || '供应商'} · 预存款明细`" width="min(1200px, 95vw)" :close-on-click-modal="false" @closed="clearDetail">
    <el-tabs v-model="detailTab" @tab-change="changeTab">
      <el-tab-pane v-if="canLogs" name="logs" label="变动流水" />
      <el-tab-pane v-if="canUsage" name="usage" label="使用明细" />
    </el-tabs>
    <el-alert v-if="detailFields.hiddenPaths.value.length" title="部分信息受角色权限限制，已隐藏" type="info" :closable="false" />
    <el-alert v-if="detailFailed" title="明细加载失败，请重试" type="warning" :closable="false"><el-button link type="primary" @click="loadDetail">重新加载</el-button></el-alert>
    <p v-if="detailTab === 'usage' && detailFields.confirmed.value && detailFields.canView('supplier_summary.prepayment_amount')">当前预存款余额：<strong>{{ money(detailSummary.prepayment_amount) }}</strong></p>
    <el-form v-if="detailTab === 'logs' && canSearchLogs" :model="detailSearch" inline class="detail-search">
      <el-form-item label="单据编号"><el-input v-model="detailSearch.biz_no" clearable style="width:150px" @keydown.enter="onSearchEnter($event, searchDetail)" /></el-form-item>
      <el-form-item label="变动类型"><el-select v-model="detailSearch.record_type" clearable placeholder="全部" style="width:120px"><el-option label="增加／退回" value="ADD" /><el-option label="使用" value="USE" /></el-select></el-form-item>
      <el-form-item label="日期"><el-date-picker v-model="dates" type="daterange" value-format="YYYY-MM-DD" start-placeholder="开始日期" end-placeholder="结束日期" style="width:240px" /></el-form-item>
      <el-form-item><el-button type="primary" @click="searchDetail">查询</el-button><el-button @click="resetDetailSearch">重置</el-button></el-form-item>
    </el-form>
    <el-table :data="detailRows" v-loading="detailLoading" border stripe size="small" @sort-change="sortDetail">
      <el-table-column prop="biz_no" label="单据编号" min-width="160" show-overflow-tooltip />
      <el-table-column label="业务类型" min-width="160" show-overflow-tooltip><template #default="{ row }">{{ businessLabel(row.biz_type) }}</template></el-table-column>
      <el-table-column label="变动类型" width="120"><template #default="{ row }"><el-tag :type="row.record_type === 'ADD' ? 'success' : 'info'" size="small">{{ row.record_type === 'ADD' ? '增加／退回' : row.record_type === 'USE' ? '使用' : row.record_type || '-' }}</el-tag></template></el-table-column>
      <el-table-column v-for="column in visibleDetailAmounts" :key="column.key" :prop="column.key" :label="column.label" :sortable="column.key === 'amount' ? 'custom' : false" width="140" align="right"><template #default="{ row }">{{ money(row[column.key]) }}</template></el-table-column>
      <el-table-column prop="remark" label="备注" min-width="160" show-overflow-tooltip />
      <el-table-column prop="created_by_name" label="操作人" width="110" show-overflow-tooltip />
      <el-table-column prop="created_at" label="时间" width="190" show-overflow-tooltip><template #default="{ row }">{{ formatTableDate(row.created_at) }}</template></el-table-column>
    </el-table>
    <el-pagination v-model:current-page="detailPage.page" v-model:page-size="detailPage.pageSize" :total="detailPage.total" :page-sizes="[10, 20, 50, 100]" layout="total, sizes, prev, pager, next" @size-change="searchDetail" @current-change="loadDetail" class="detail-pagination" />
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onActivated, onDeactivated, onMounted, reactive, ref, watch } from 'vue'
import { getSupplierPrepaymentSummaryList, searchSupplierPrepaymentSummary, getSupplierPrepaymentLogList, searchSupplierPrepaymentLogs, getSupplierPrepaymentUsage } from '@/api'
import { useRouter } from 'vue-router'
import { preparePartnerPrepaymentDraft } from '@/utils/partnerPrepaymentDraft'
import ListTemplate from '@/views/common/ListTemplate.vue'
import { usePermissionStore } from '@/stores/permission'
import { useSensitiveFields } from '@/composables/useSensitiveFields'
import { useTableSort } from '@/composables/useTableSort'
import { buildSearchParams } from '@/utils/data'
import { formatTableDate } from '@/utils/date'
import { onSearchEnter } from '@/utils/searchEnter'

defineOptions({ name: 'SupplierPrepayment' })
type Row = Record<string, any>
const base = '/tenant-suppliers/'
const permission = usePermissionStore()
const router = useRouter()
const canCreate = computed(() => permission.hasUrlPerm('POST /api/v1/tenant-finance/prepayment-orders/create'))
function handleCreatePrepayment(row: Row) {
  if (!canCreate.value) return
  const target = preparePartnerPrepaymentDraft('supplier', row)
  if (target) void router.push(target)
}
const allowed = (path: string) => permission.hasUrlPerm(`GET /api/v1${base}${path}`)
const canLogs = computed(() => allowed('prepayment-logs/query') || allowed('prepayment-logs/search'))
const canSearchLogs = computed(() => allowed('prepayment-logs/search'))
const canUsage = computed(() => allowed('prepayment-usage/list'))
const session = localStorage.getItem('token')
const loading = ref(false), failed = ref(false), tableRef = ref<any>()
const rows = ref<Row[]>([]), summary = ref<Row>({})
const pagination = reactive({ page: 1, pageSize: 20, total: 0 })
const search = reactive({ supplier_name: '', supplier_code: '' })
const params = computed(() => buildSearchParams(search))
const searching = computed(() => params.value.search_field !== '[]' || !allowed('prepayment-summary/query'))
const path = computed(() => base + (searching.value ? 'prepayment-summary/search' : 'prepayment-summary/query'))
const fields = useSensitiveFields({ interfacePath: () => path.value })
const sort = useTableSort(loadData, key => key !== 'prepayment_amount' || fields.canView('items[].prepayment_amount'))
const columns = [
  { key: 'supplier_name', label: '供应商', sortable: true }, { key: 'area_name', label: '所属地区' },
  { key: 'prepayment_amount', label: '预存款余额', money: true, sortable: true },
  { key: 'is_monthly_settlement', label: '月结' }, { key: 'monthly_days', label: '月结天数' }, { key: 'settlement_day', label: '结算日' },
]
const metrics = [
  { key: 'global_remaining_prepayment_amount', label: '剩余预存款' },
  { key: 'global_cumulative_added_prepayment_amount', label: '累计新增金额' },
  { key: 'global_cumulative_used_prepayment_amount', label: '累计使用金额' },
]
const visibleColumns = computed(() => columns.filter(column => (!column.money || fields.confirmed.value) && fields.canView(`items[].${column.key}`)))
const visibleMetrics = computed(() => metrics.filter(metric => fields.confirmed.value && fields.canView(metric.key)))
let sequence = 0, detailSequence = 0
function money(value: unknown): string {
  if (value == null || String(value).trim() === '' || !Number.isFinite(Number(value))) return '-'
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function businessLabel(value: string): string {
  return ({ PREPAYMENT_ORDER_CREATE: '预付款单新增', PREPAYMENT_ORDER_UPDATE: '预付款单修改', PREPAYMENT_ORDER_VOID: '预付款单作废', PURCHASE_ORDER_AUDIT: '采购订单审核', PURCHASE_ORDER_UNAUDIT: '采购订单反审核' } as Record<string, string>)[value] || value || '-'
}
async function loadData() {
  const current = ++sequence
  loading.value = true; failed.value = false
  try {
    if (!allowed(searching.value ? 'prepayment-summary/search' : 'prepayment-summary/query')) throw new Error('没有查询权限')
    await fields.refresh()
    if (current !== sequence || session !== localStorage.getItem('token')) return
    if (sort.clearRestrictedSort()) tableRef.value?.clearSort()
    const paging = { page: pagination.page, page_size: pagination.pageSize, sort_by: sort.sortBy.value || undefined, sort_order: sort.sortOrder.value || undefined }
    const filters = params.value.search_field === '[]' ? { search_field: '["supplier_name"]', search_value: '{"supplier_name":""}' } : params.value
    const response = searching.value ? await searchSupplierPrepaymentSummary({ ...paging, ...filters }) : await getSupplierPrepaymentSummaryList(paging)
    if (current !== sequence || session !== localStorage.getItem('token')) return
    fields.setResponse(response.data)
    if (sort.clearRestrictedSort()) { tableRef.value?.clearSort(); void loadData(); return }
    const safe = fields.sanitizeOutput(response.data)
    rows.value = safe.items || []; summary.value = safe
    pagination.total = safe.total ?? 0; pagination.pageSize = safe.page_size ?? pagination.pageSize
  } catch {
    if (current !== sequence) return
    rows.value = []; summary.value = {}; pagination.total = 0; failed.value = true
  } finally { if (current === sequence) loading.value = false }
}
function handleSearch() { pagination.page = 1; void loadData() }
function resetSearch() { Object.assign(search, { supplier_name: '', supplier_code: '' }); handleSearch() }
const detailVisible = ref(false), detailTab = ref<'logs' | 'usage'>('logs')
const supplierId = ref(''), supplierName = ref(''), detailRows = ref<Row[]>([]), detailSummary = ref<Row>({})
const detailLoading = ref(false), detailFailed = ref(false)
const detailPage = reactive({ page: 1, pageSize: 20, total: 0 })
const detailSearch = reactive({ biz_no: '', record_type: '' })
const dates = ref<[string, string] | null>(null)
const detailSort = reactive({ sort_by: '', sort_order: '' })
const logParams = computed(() => buildSearchParams({ ...detailSearch, start_time: dates.value?.[0] ? `${dates.value[0]}T00:00:00` : undefined, end_time: dates.value?.[1] ? `${dates.value[1]}T23:59:59.999999` : undefined }))
const searchLogs = computed(() => logParams.value.search_field !== '[]' || !allowed('prepayment-logs/query'))
const detailPath = computed(() => base + (detailTab.value === 'usage' ? 'prepayment-usage/list' : searchLogs.value ? 'prepayment-logs/search' : 'prepayment-logs/query'))
const detailFields = useSensitiveFields({ interfacePath: () => detailPath.value, enabled: () => detailVisible.value })
const detailAmounts = [{ key: 'amount', label: '变动金额' }, { key: 'before_amount', label: '变动前余额' }, { key: 'after_amount', label: '变动后余额' }]
const visibleDetailAmounts = computed(() => detailAmounts.filter(column => detailFields.confirmed.value && detailFields.canView(`items[].${column.key}`)))
function openDetail(row: Row, tab: 'logs' | 'usage') {
  if (tab === 'logs' ? !canLogs.value : !canUsage.value) return
  detailSequence++; detailRows.value = []; detailSummary.value = {}
  supplierId.value = String(row.supplier_id); supplierName.value = String(row.supplier_name || '')
  detailTab.value = tab; detailPage.page = 1; detailPage.total = 0
  Object.assign(detailSearch, { biz_no: '', record_type: '' }); dates.value = null
  Object.assign(detailSort, { sort_by: '', sort_order: '' })
  detailVisible.value = true; void loadDetail()
}
async function loadDetail() {
  if (!detailVisible.value || !supplierId.value) return
  const current = ++detailSequence, id = supplierId.value
  detailLoading.value = true; detailFailed.value = false
  try {
    const endpoint = detailPath.value.slice(base.length)
    if (!allowed(endpoint)) throw new Error('没有明细查询权限')
    await detailFields.refresh()
    if (detailSort.sort_by === 'amount' && (!detailFields.confirmed.value || !detailFields.canView('items[].amount'))) Object.assign(detailSort, { sort_by: '', sort_order: '' })
    if (current !== detailSequence || !detailVisible.value || session !== localStorage.getItem('token')) return
    const paging = { supplier_id: id, page: detailPage.page, page_size: detailPage.pageSize, sort_by: detailSort.sort_by || undefined, sort_order: detailSort.sort_order || undefined }
    const filters = logParams.value.search_field === '[]' ? { search_field: '["biz_no"]', search_value: '{"biz_no":""}' } : logParams.value
    const response = detailTab.value === 'usage' ? await getSupplierPrepaymentUsage(paging) : searchLogs.value ? await searchSupplierPrepaymentLogs({ ...paging, ...filters }) : await getSupplierPrepaymentLogList(paging)
    if (current !== detailSequence || !detailVisible.value || id !== supplierId.value || session !== localStorage.getItem('token')) return
    detailFields.setResponse(response.data)
    const safe: Row = detailFields.sanitizeOutput(response.data)
    detailRows.value = safe.items || []; detailSummary.value = 'supplier_summary' in safe ? safe.supplier_summary : {}
    detailPage.total = safe.total ?? 0; detailPage.pageSize = safe.page_size ?? detailPage.pageSize
  } catch {
    if (current !== detailSequence) return
    detailRows.value = []; detailSummary.value = {}; detailPage.total = 0; detailFailed.value = true
  } finally { if (current === detailSequence) detailLoading.value = false }
}
function searchDetail() { detailPage.page = 1; void loadDetail() }
function resetDetailSearch() { Object.assign(detailSearch, { biz_no: '', record_type: '' }); dates.value = null; searchDetail() }
function changeTab() { detailRows.value = []; detailSummary.value = {}; Object.assign(detailSort, { sort_by: '', sort_order: '' }); searchDetail() }
function sortDetail(event: { prop: string; order: string | null }) { detailSort.sort_by = event.order ? event.prop : ''; detailSort.sort_order = event.order === 'ascending' ? 'ASC' : event.order === 'descending' ? 'DESC' : ''; searchDetail() }
function clearDetail() { detailSequence++; detailRows.value = []; detailSummary.value = {}; detailLoading.value = false }
watch(detailVisible, visible => { if (!visible) clearDetail() })
watch([canLogs, canUsage], () => { if (detailVisible.value && (detailTab.value === 'logs' ? !canLogs.value : !canUsage.value)) { detailVisible.value = false; clearDetail() } })
onMounted(loadData)
let first = true
onActivated(() => { if (first) { first = false; return }; void loadData() })
onDeactivated(() => { sequence++; clearDetail(); loading.value = false; detailVisible.value = false })
</script>

<style scoped>
.balance-totals { display: flex; flex-wrap: wrap; gap: 16px; margin: 16px 0 8px; }
.balance-total { min-width: 180px; padding: 14px 20px; border: 1px solid var(--border-color); border-radius: 8px; display: flex; flex-direction: column; gap: 8px; }
.balance-total span, .balance-note { color: var(--text-secondary); font-size: 13px; }
.balance-total strong { font-size: 22px; color: var(--text-primary); }
.balance-note { margin-bottom: 14px; }
.detail-search { margin-bottom: 12px; }
.detail-search :deep(.el-form-item) { margin-bottom: 8px; }
.detail-pagination { justify-content: flex-end; margin-top: 16px; flex-wrap: wrap; }
</style>
