<template>
  <div v-loading="loading" class="merge-package-detail">
    <div class="page-header">
      <el-button link type="primary" @click="goBack">
        <el-icon><ArrowLeft /></el-icon>返回
      </el-button>
      <h3 class="page-title">合包详情</h3>
      <span v-if="barcodeCode" class="page-bill-no">{{ barcodeCode }}</span>
      <div class="detail-actions">
        <!-- 扫码枪域端点暂未在网站权限字典登记（后端双注册 SQL 落地前不加 v-perm） -->
        <el-button
          type="primary"
          :disabled="!detail && !listItem"
          @click="printOpen = true"
        >
          <el-icon><Printer /></el-icon>补打
        </el-button>
      </div>
    </div>

    <el-alert
      v-if="loadError"
      :title="loadError"
      type="error"
      :closable="false"
      show-icon
      class="section-card"
    />

    <!-- 基本信息：详情接口为主，缺失时由列表行数据补齐 -->
    <el-card v-if="detail || listItem" shadow="never" class="section-card summary-card">
      <template #header><h4 class="summary-heading">基本信息</h4></template>
      <dl class="summary-grid">
        <div class="summary-field">
          <dt>合包条码</dt>
          <dd class="summary-key">{{ barcodeCode || '-' }}</dd>
        </div>
        <div class="summary-field">
          <dt>产品编码</dt>
          <dd>{{ field('product_code') || '-' }}</dd>
        </div>
        <div class="summary-field">
          <dt>产品名称</dt>
          <dd class="summary-key">{{ field('product_name') || '-' }}</dd>
        </div>
        <div class="summary-field"><dt>货号</dt><dd>{{ productItemNo || '-' }}</dd></div>
        <div class="summary-field"><dt>规格</dt><dd>{{ specification || '-' }}</dd></div>
        <div class="summary-field"><dt>颜色</dt><dd>{{ color || '-' }}</dd></div>
        <div class="summary-field"><dt>单位</dt><dd>{{ unitName || '-' }}</dd></div>
        <div class="summary-field">
          <dt>合包数量</dt>
          <dd><span class="summary-count">{{ formatQty(mergeQty) }}</span>{{ unitName ? ` ${unitName}` : '' }}</dd>
        </div>
        <div class="summary-field"><dt>合包ID</dt><dd class="id-mono">{{ mergePackageId }}</dd></div>
      </dl>
    </el-card>

    <!-- 状态与打印：仓库状态/条码有效性来自详情，打印统计来自列表行 -->
    <el-card v-if="detail || listItem" shadow="never" class="section-card summary-card">
      <template #header><h4 class="summary-heading">状态与打印</h4></template>
      <dl class="summary-grid">
        <div class="summary-field">
          <dt>仓库状态</dt>
          <dd><el-tag :type="warehouseStatusTagType" class="summary-status">{{ warehouseStatusText }}</el-tag></dd>
        </div>
        <div class="summary-field">
          <dt>条码状态</dt>
          <dd>
            <el-tag :type="isBarcodeInvalid ? 'danger' : 'success'" class="summary-status">
              {{ isBarcodeInvalid ? '已失效' : '有效' }}
            </el-tag>
            <span v-if="invalidReason" class="invalid-reason">（{{ invalidReason }}）</span>
          </dd>
        </div>
        <div class="summary-field">
          <dt>已打印次数</dt>
          <dd><span class="summary-count">{{ listItem ? formatQty(listItem.printed_qty) : '-' }}</span></dd>
        </div>
        <div class="summary-field">
          <dt>最近打印时间</dt>
          <dd class="summary-time">{{ formatDateTime(listItem?.print_time) }}</dd>
        </div>
        <div class="summary-field">
          <dt>最近入库时间</dt>
          <dd class="summary-time">{{ formatDateTime(detail?.last_inbound_time ?? listItem?.last_inbound_time) }}</dd>
        </div>
        <div class="summary-field">
          <dt>创建时间</dt>
          <dd class="summary-time">{{ formatDateTime(detail?.created_at || listItem?.created_at) }}</dd>
        </div>
        <div class="summary-field summary-field--full">
          <dt>创建人</dt>
          <dd>{{ detail?.created_by_name || listItem?.created_by_name || '-' }}</dd>
        </div>
      </dl>
    </el-card>

    <div v-if="detail || listItem" class="tracking">
      <div class="tracking-overview" :class="{ 'tracking-overview--source-only': !detail }">
        <section v-if="detail" class="tracking-card">
          <h4 class="tracking-heading">
            <el-icon class="tracking-icon tracking-icon--location" aria-hidden="true"><Location /></el-icon>
            当前位置
          </h4>
          <div v-if="position" class="location-summary">
            <div class="location-main">
              <span class="tracking-label">位置编码</span>
              <strong class="tracking-code">{{ position.position_code || '-' }}</strong>
            </div>
            <dl class="tracking-fields">
              <div><dt>货位</dt><dd>{{ position.location_name || '-' }}</dd></div>
              <div><dt>层 / 位</dt><dd>{{ position.floor_no }} 层 / {{ position.position_no }} 位</dd></div>
              <div>
                <dt>绑定塑料盒</dt>
                <dd>{{ position.is_bound_plastic_box && position.bound_plastic_box_info ? boundPlasticBoxLabel : '未绑定' }}</dd>
              </div>
            </dl>
          </div>
          <div v-else class="tracking-empty">
            <strong>未绑定库位</strong>
            <p>{{ warehouseStatus === 'OUTBOUND' ? '合包已出库，当前没有库位绑定。' : '当前没有可用的库位信息。' }}</p>
          </div>
        </section>

        <section class="tracking-card">
          <h4 class="tracking-heading">
            <el-icon class="tracking-icon" aria-hidden="true"><Document /></el-icon>
            来源
          </h4>
          <dl class="tracking-fields tracking-fields--source">
            <div><dt>来源类型</dt><dd>{{ sourceTypeText === '-' ? '暂无来源类型' : sourceTypeText }}</dd></div>
            <div v-if="sourceName"><dt>来源名称</dt><dd>{{ sourceName }}</dd></div>
          </dl>
        </section>
      </div>

      <div class="tracking-records">
        <section class="tracking-card">
          <h4 class="tracking-heading">
            <el-icon class="tracking-icon tracking-icon--flow" aria-hidden="true"><Download /></el-icon>
            最近入库记录
          </h4>
          <ul v-if="inboundTraces.length" class="tracking-list" role="list">
            <li v-for="trace in inboundTraces" :key="`${trace.inbound_type}:${trace.inbound_biz_item_id}`" class="tracking-record">
              <div class="tracking-record-heading">
                <div>
                  <span class="tracking-label">入库单号</span>
                  <strong v-if="trace.inbound_doc_no" class="tracking-code">{{ trace.inbound_doc_no }}</strong>
                  <strong v-else>来源单据记录缺失</strong>
                </div>
                <el-tag v-if="trace.inbound_type" type="info" size="small">
                  {{ MERGE_INBOUND_TYPE_TEXT[trace.inbound_type] || '未知类型' }}
                </el-tag>
              </div>
              <dl class="tracking-fields">
                <div><dt>入库明细编号</dt><dd>{{ trace.inbound_item_no || '-' }}</dd></div>
                <div><dt>关联订单/制令单号</dt><dd>{{ trace.inbound_order_no || '-' }}</dd></div>
                <div><dt>往来单位</dt><dd>{{ trace.inbound_partner_name || '-' }}</dd></div>
              </dl>
            </li>
          </ul>
          <div v-else class="tracking-empty">
            <strong>暂无可追溯的入库单据</strong>
          </div>
        </section>

        <section class="tracking-card">
          <h4 class="tracking-heading">
            <el-icon class="tracking-icon tracking-icon--flow" aria-hidden="true"><Upload /></el-icon>
            最近出库记录
          </h4>
          <div v-if="hasOutboundTrace" class="tracking-record">
            <div class="tracking-record-heading">
              <div>
                <span class="tracking-label">出库单号</span>
                <strong v-if="outboundTrace?.outbound_doc_no" class="tracking-code">{{ outboundTrace.outbound_doc_no }}</strong>
                <strong v-else>来源单据记录缺失</strong>
              </div>
              <el-tag v-if="outboundTypeText !== '-'" type="info" size="small">{{ outboundTypeText }}</el-tag>
            </div>
            <dl class="tracking-fields">
              <div><dt>出库明细编号</dt><dd>{{ outboundTrace?.outbound_item_no || '-' }}</dd></div>
              <div><dt>往来单位</dt><dd>{{ outboundTrace?.outbound_partner_name || '-' }}</dd></div>
            </dl>
          </div>
          <div v-else class="tracking-empty">
            <strong>{{ warehouseStatus === 'OUTBOUND' ? '已出库，来源单据记录缺失' : '尚未出库' }}</strong>
          </div>
        </section>
      </div>
    </div>

    <!-- 补打：单条直打（预览/打印） -->
    <PrintLabelDialog v-model="printOpen" kind="mergePackage" :rows="printRows" @printed="loadDetail" />
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Document, Download, Location, Printer, Upload } from '@element-plus/icons-vue'
import PrintLabelDialog from '@/components/PrintLabelDialog.vue'
import { formatPlasticBoxName } from '@/utils/plasticBoxDisplay'
import { resolveInboundTraces } from '@/utils/mergePackageInboundTraces'
import { resolveOutboundTrace, hasOutboundTrace as traceExists } from '@/utils/mergePackageOutboundTrace'
import {
  MERGE_INBOUND_TYPE_TEXT,
  MERGE_OUTBOUND_TYPE_TEXT,
  MERGE_SOURCE_TYPE_TEXT,
  MERGE_WAREHOUSE_STATUS_TEXT,
  getMergePackageDetail,
  searchMergePackages,
  type MergePackageDetailResponse,
  type MergePackageListItem,
} from '@/api/modules/scannerMergePackage'

const route = useRoute()
const router = useRouter()

const mergePackageId = computed(() => String(route.params.mergePackageId || ''))

const loading = ref(false)
const loadError = ref('')
const detail = ref<MergePackageDetailResponse | null>(null)
/** 列表行补打印统计，并兼容旧版详情缺失的追溯字段。 */
const listItem = ref<MergePackageListItem | null>(null)

/* —— 字段取值：详情优先、列表行兜底 —— */

function field(key: 'product_code' | 'product_name'): string {
  return (detail.value?.[key] || listItem.value?.[key] || '') as string
}

const barcodeCode = computed(() => detail.value?.barcode_code || listItem.value?.barcode_code || '')
const productItemNo = computed(() => detail.value?.product_item_no || listItem.value?.product_item_no || '')
const specification = computed(() => detail.value?.specification || listItem.value?.product_specification || '')
const color = computed(() => detail.value?.color || listItem.value?.product_color || '')
const unitName = computed(() => detail.value?.unit_name || listItem.value?.unit_name || '')
const mergeQty = computed(() => detail.value?.merge_qty ?? listItem.value?.merge_qty ?? null)

const position = computed(() => detail.value?.current_position_info || null)

/** 绑定塑料盒展示文本：只显示名称（box_name），名称缺失时才回退编码 */
const boundPlasticBoxLabel = computed(() => {
  const box = position.value?.bound_plastic_box_info
  return box ? formatPlasticBoxName(box.box_code, box.box_name) : ''
})

const warehouseStatus = computed(() => detail.value?.warehouse_status || listItem.value?.warehouse_status || '')
const warehouseStatusText = computed(
  () => detail.value?.warehouse_status_desc
    || listItem.value?.warehouse_status_desc
    || MERGE_WAREHOUSE_STATUS_TEXT[warehouseStatus.value]
    || '-',
)
const warehouseStatusTagType = computed<'info' | 'success' | 'warning'>(() => {
  if (warehouseStatus.value === 'INBOUND') return 'success'
  if (warehouseStatus.value === 'OUTBOUND') return 'warning'
  return 'info'
})

const isBarcodeInvalid = computed(
  () => detail.value?.barcode_status === 'INVALID' || listItem.value?.barcode_status === 'INVALID',
)
const invalidReason = computed(() => detail.value?.invalid_reason || listItem.value?.invalid_reason || '')

const sourceTypeText = computed(() => {
  const type = detail.value?.source_type || listItem.value?.source_type || ''
  return type ? (MERGE_SOURCE_TYPE_TEXT[type] || type) : '-'
})
const sourceName = computed(() => detail.value?.source_name || listItem.value?.source_name || '')

const inboundTraces = computed(() => resolveInboundTraces(detail.value, listItem.value))

const outboundTrace = computed(() => resolveOutboundTrace(detail.value, listItem.value))
const outboundTypeText = computed(() => {
  const type = outboundTrace.value?.outbound_type || ''
  return type ? (MERGE_OUTBOUND_TYPE_TEXT[type] || '未知类型') : '-'
})
const hasOutboundTrace = computed(() => traceExists(outboundTrace.value))

/* —— 补打（单条直打） —— */

const printOpen = ref(false)
const printRows = computed(() => {
  if (!mergePackageId.value) return []
  return [{ id: mergePackageId.value, title: field('product_name') || barcodeCode.value, subtitle: barcodeCode.value }]
})

/* —— 数据加载：详情 + 按业务ID精确搜索列表行，两接口独立降级 —— */

async function loadDetail() {
  if (!mergePackageId.value) {
    loadError.value = '缺少合包ID参数，请从合包管理列表进入'
    return
  }
  loading.value = true
  loadError.value = ''
  try {
    // detail 提供位置链与追溯；列表补充打印统计及旧版详情缺失字段。
    // 任一失败不拖垮另一个（allSettled），两者全挂才报错。
    const [detailRes, listRes] = await Promise.allSettled([
      getMergePackageDetail(mergePackageId.value),
      searchMergePackages(mergePackageId.value, { page: 1, page_size: 10 }),
    ])
    detail.value = detailRes.status === 'fulfilled' ? detailRes.value : null
    listItem.value = null
    if (listRes.status === 'fulfilled') {
      // keyword 是 LIKE 匹配，须精确取回本条，避免同前缀业务ID串数据
      listItem.value = listRes.value.list.find((item) => item.merge_package_id === mergePackageId.value) || null
    }
    if (!detail.value && !listItem.value) {
      const reason = detailRes.status === 'rejected' && detailRes.reason instanceof Error
        ? detailRes.reason.message
        : '合包条码不存在或已被删除'
      loadError.value = `合包详情加载失败：${reason}`
    }
  } finally {
    loading.value = false
  }
}

function goBack() {
  router.push('/warehouse/merge-package')
}

function formatQty(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-'
  const n = Number(value)
  return Number.isFinite(n) ? String(n) : String(value)
}

/** ISO 8601 → 'YYYY-MM-DD HH:mm:ss'（本地展示，不做时区换算） */
function formatDateTime(value?: string | null): string {
  if (!value) return '-'
  return value.replace('T', ' ').slice(0, 19)
}

let skipFirstActivate = true
onMounted(loadDetail)
onActivated(() => {
  // keep-alive 重新激活时刷新（打印次数可能变化）；首次挂载跳过避免双请求
  if (skipFirstActivate) {
    skipFirstActivate = false
    return
  }
  loadDetail()
})
</script>

<style scoped>
.merge-package-detail { padding: var(--space-panel, 16px); }
.page-header { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.page-title { margin: 0; font-size: var(--font-h3, 18px); font-weight: 700; color: var(--text-primary); }
.page-bill-no { color: var(--text-secondary); font-size: 14px; }
.detail-actions { margin-left: auto; }
.section-card { margin-bottom: 16px; }
.summary-card {
  container-type: inline-size;
}

.summary-card :deep(.el-card__header) {
  border-color: var(--border-color);
}

.summary-heading {
  margin: 0;
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 700;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1px;
  margin: 0;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
  background: var(--border-color);
  overflow: hidden;
}

.summary-field {
  min-width: 0;
  padding: 12px 16px;
  background: var(--bg-page);
  overflow-wrap: anywhere;
}

.summary-field--full {
  grid-column: 1 / -1;
}

.summary-field dt {
  margin-bottom: 4px;
  color: var(--el-text-color-regular);
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
}

.summary-field dd {
  margin: 0;
  color: var(--text-primary);
  font-size: 17px;
  line-height: 1.45;
}

.summary-key,
.summary-count {
  font-weight: 700;
}

.summary-count {
  font-size: 20px;
}

.summary-count,
.summary-time {
  font-variant-numeric: tabular-nums;
}

.summary-field .id-mono {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 15px;
}

.summary-status {
  height: auto;
  min-height: 28px;
  max-width: 100%;
  padding: 3px 10px;
  font-size: 15px;
  line-height: 1.4;
  white-space: normal;
}

.invalid-reason {
  display: block;
  margin-top: 4px;
  color: var(--danger);
  font-size: 15px;
}

@container (max-width: 800px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@container (max-width: 480px) {
  .summary-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.tracking,
.tracking-overview,
.tracking-records {
  display: grid;
  gap: 16px;
}

.tracking {
  container-type: inline-size;
}

.tracking-overview {
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
}

.tracking-overview--source-only {
  grid-template-columns: minmax(0, 1fr);
}

.tracking-records {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.tracking-card {
  min-width: 0;
  padding: var(--space-panel, 16px);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  background: var(--bg-white);
  color: var(--text-primary);
  overflow-wrap: anywhere;
}

.tracking-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 14px;
  font-size: 15px;
  font-weight: 650;
}

.tracking-icon {
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  border-radius: var(--radius-xs);
  background: var(--bg-hover);
  color: var(--text-primary);
  font-size: 16px;
}

.tracking-icon--location {
  background: var(--primary-bg);
  color: var(--text-primary);
  box-shadow: inset 0 0 0 1px var(--primary-border);
}

.tracking-icon--flow {
  background: var(--primary-bg);
}

.location-summary,
.tracking-record,
.tracking-empty {
  padding: 12px 14px;
  border-radius: var(--radius-sm);
}

.location-summary {
  border-inline-start: 3px solid var(--primary);
  background: var(--primary-bg);
}

.location-main {
  margin-bottom: 12px;
}

.tracking-label,
.tracking-fields dt {
  display: block;
  margin-bottom: 4px;
  color: var(--el-text-color-regular, var(--text-secondary));
  font-size: 12px;
}

.tracking-code {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 15px;
}

.location-main .tracking-code {
  font-size: 19px;
}

.tracking-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 118px), 1fr));
  gap: 10px 16px;
  margin: 0;
}

.tracking-fields--source {
  grid-template-columns: minmax(0, 1fr);
  padding: 2px 0 0;
}

.tracking-fields--source dd {
  font-size: 15px;
}

.tracking-fields dd {
  margin: 0;
  font-weight: 600;
}

.tracking-list {
  display: grid;
  gap: 8px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.tracking-record {
  border: 1px solid var(--border-color);
}

.tracking-record-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px 12px;
  margin-bottom: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border-color);
}

.tracking-record-heading > div {
  min-width: 0;
}

.tracking-empty {
  border: 1px dashed var(--border-color);
  background: var(--bg-hover);
}

.tracking-empty strong {
  font-size: 14px;
}

.tracking-empty p {
  margin: 4px 0 0;
  color: var(--el-text-color-regular, var(--text-secondary));
  font-size: 12px;
}

@container (max-width: 700px) {
  .tracking-overview,
  .tracking-records {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
