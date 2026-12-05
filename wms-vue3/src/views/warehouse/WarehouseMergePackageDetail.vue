<template>
  <div class="merge-package-detail" :aria-busy="loading">
    <div class="page-header">
      <el-button link type="primary" @click="goBack">
        <el-icon><ArrowLeft /></el-icon>返回
      </el-button>
      <h3 class="page-title">合包详情</h3>
      <span v-if="barcodeCode" class="page-bill-no">{{ barcodeCode }}</span>
      <div class="detail-actions">
        <el-button :loading="loading" @click="loadDetail">刷新</el-button>
        <!-- 扫码枪域端点暂未在网站权限字典登记（后端双注册 SQL 落地前不加 v-perm） -->
        <el-button
          type="primary"
          :disabled="!record || warehouseStatus === 'CONVERTED_TO_SIMPLE'"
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

    <el-skeleton v-if="loading && !record" :rows="5" animated class="section-card" />
    <el-alert v-if="partialError" :title="partialError" type="warning" :closable="false" show-icon class="section-card" />
    <el-card v-if="detail || listItem" shadow="never" class="section-card summary-card">
      <template #header><h4 class="summary-heading">合包概况</h4></template>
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
        <div class="summary-field"><dt>长度</dt><dd>{{ lengthLabel }}</dd></div>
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
            <el-tag :type="barcodeStatus === 'INVALID' ? 'danger' : barcodeStatus === 'VALID' ? 'success' : 'info'" class="summary-status">
              {{ barcodeStatus === 'INVALID' ? '已失效' : barcodeStatus === 'VALID' ? '有效' : '暂无状态' }}
            </el-tag>
            <span v-if="invalidReason" class="invalid-reason">（{{ invalidReason }}）</span>
          </dd>
        </div>
        <div class="summary-field">
          <dt>已打印次数</dt>
          <dd><span class="summary-count">{{ listLoading ? '加载中' : listItem ? formatQty(listItem.printed_qty) : '暂不可用' }}</span></dd>
        </div>
        <div class="summary-field">
          <dt>最近打印时间</dt>
          <dd class="summary-time">{{ listLoading ? '加载中' : listItem ? formatDateTime(listItem.print_time) : '暂不可用' }}</dd>
        </div>
        <div class="summary-field">
          <dt>最近入库时间</dt>
          <dd class="summary-time">{{ formatDateTime(record?.last_inbound_time) }}</dd>
        </div>
        <div class="summary-field">
          <dt>创建时间</dt>
          <dd class="summary-time">{{ formatDateTime(record?.created_at) }}</dd>
        </div>
        <div class="summary-field summary-field--full">
          <dt>创建人</dt>
          <dd>{{ record?.created_by_name || '—' }}</dd>
        </div>
      </dl>
    </el-card>

    <div v-if="record" :key="mergePackageId" class="tracking">
      <div class="tracking-overview">
        <MergePackageSourceCard :record="record" />
        <MergePackagePositionCard :position="detail?.current_position_info || null" :warehouse-status="warehouseStatus" />
      </div>
      <div class="tracking-records">
        <MergePackageMovementCard direction="inbound" :movement="inboundMovement" :last-inbound-time="record?.last_inbound_time" />
        <MergePackageMovementCard direction="outbound" :movement="outboundMovement" />
      </div>
    </div>
    <MergePackageHistoryPanel v-if="mergePackageId" :key="mergePackageId" :merge-package-id="mergePackageId" :refresh-key="refreshKey" :history-complete="record?.history_complete" />

    <!-- 补打：单条直打（预览/打印） -->
    <PrintLabelDialog v-model="printOpen" kind="mergePackage" :rows="printRows" @printed="loadDetail" />
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Printer } from '@element-plus/icons-vue'
import PrintLabelDialog from '@/components/PrintLabelDialog.vue'
import MergePackageSourceCard from './components/MergePackageSourceCard.vue'
import MergePackagePositionCard from './components/MergePackagePositionCard.vue'
import MergePackageMovementCard from './components/MergePackageMovementCard.vue'
import MergePackageHistoryPanel from './components/MergePackageHistoryPanel.vue'
import { formatMergeQuantity as formatQty, mergeDateTime as formatDateTime, mergeLengthLabel, resolvePackageMovement } from '@/utils/mergePackageDetail'
import { MERGE_WAREHOUSE_STATUS_TEXT, getMergePackageDetail, searchMergePackages, type MergePackageDetailResponse, type MergePackageListItem } from '@/api/modules/scannerMergePackage'

const route = useRoute()
const router = useRouter()
const mergePackageId = computed(() => String(route.params.mergePackageId || ''))
const loading = ref(false)
const listLoading = ref(false)
const loadError = ref('')
const partialError = ref('')
const detail = ref<MergePackageDetailResponse | null>(null)
const listItem = ref<MergePackageListItem | null>(null)
// 详情已提供的空值/空数组具有权威性，不能按字段用 || 复活列表中的业务引用。
const record = computed(() => detail.value || listItem.value)
const barcodeCode = computed(() => record.value?.barcode_code || '')
const productItemNo = computed(() => record.value?.product_item_no || '')
const specification = computed(() => detail.value ? detail.value.specification : listItem.value?.product_specification)
const color = computed(() => detail.value ? detail.value.color : listItem.value?.product_color)
const unitName = computed(() => record.value?.unit_name || '')
const mergeQty = computed(() => record.value?.merge_qty)
const lengthLabel = computed(() => mergeLengthLabel(record.value))
const warehouseStatus = computed(() => record.value?.warehouse_status || '')
const warehouseStatusText = computed(() => record.value?.warehouse_status_desc || MERGE_WAREHOUSE_STATUS_TEXT[warehouseStatus.value] || '暂无状态')
const warehouseStatusTagType = computed<'info' | 'success' | 'warning'>(() => warehouseStatus.value === 'INBOUND' ? 'success' : warehouseStatus.value === 'OUTBOUND' ? 'warning' : 'info')
const barcodeStatus = computed(() => record.value?.barcode_status)
const invalidReason = computed(() => record.value?.invalid_reason)
const inboundMovement = computed(() => resolvePackageMovement(detail.value, listItem.value, 'inbound'))
const outboundMovement = computed(() => resolvePackageMovement(detail.value, listItem.value, 'outbound'))
const printOpen = ref(false)
const refreshKey = ref(0)
const printRows = computed(() => mergePackageId.value ? [{ id: mergePackageId.value, title: field('product_name') || barcodeCode.value, subtitle: barcodeCode.value }] : [])
function field(key: 'product_code' | 'product_name'): string { return record.value?.[key] || '' }
let requestVersion = 0
let loadedId = ''

async function loadDetail() {
  const id = mergePackageId.value
  const version = ++requestVersion
  if (loadedId !== id) {
    detail.value = null; listItem.value = null; printOpen.value = false; loadedId = id
  }
  refreshKey.value++
  loadError.value = ''; partialError.value = ''
  if (!id) { loading.value = false; listLoading.value = false; loadError.value = '缺少合包ID参数，请从合包管理列表进入'; return }
  loading.value = true; listLoading.value = true
  const current = () => version === requestVersion && id === mergePackageId.value
  // 两接口就绪后各自立即呈现，历史由独立组件并行加载。
  const [detailResult] = await Promise.allSettled([
    getMergePackageDetail(id, true).then(response => { if (current()) detail.value = response })
      .catch(error => { if (current()) detail.value = null; throw error }),
    searchMergePackages(id, { page: 1, page_size: 10 }, true).then(response => {
      if (current()) listItem.value = response.list.find(item => item.merge_package_id === id) || null
    }).catch(error => { if (current()) listItem.value = null; throw error })
      .finally(() => { if (current()) listLoading.value = false }),
  ])
  if (!current()) return
  loading.value = false
  if (!record.value) {
    const message = detailResult.status === 'rejected' && detailResult.reason instanceof Error ? detailResult.reason.message : '合包不存在或暂无查看权限'
    loadError.value = `合包详情加载失败：${message}`
  } else if (!detail.value) partialError.value = '详情暂不可用，当前显示列表摘要；位置信息需重试加载。'
}
function goBack() { router.push('/warehouse/merge-package') }
watch(mergePackageId, loadDetail, { immediate: true })
let firstActivation = true
onActivated(() => {
  if (firstActivation) { firstActivation = false; return }
  loadDetail()
})
onDeactivated(() => { requestVersion++; loading.value = false; listLoading.value = false })
onBeforeUnmount(() => { requestVersion++ })
</script>

<style scoped>
.merge-package-detail { padding: var(--space-panel, 16px); }
.page-header { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.page-title { margin: 0; font-size: var(--font-h3, 18px); font-weight: 700; color: var(--text-primary); }
.page-bill-no { color: var(--text-primary); font-family: var(--font-mono, ui-monospace, monospace); font-size: 17px; font-weight: 650; overflow-wrap: anywhere; }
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
  margin-bottom: 6px;
  color: var(--el-text-color-regular);
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
}

.summary-field dd {
  margin: 0;
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 600;
  line-height: 1.55;
}

.summary-key,
.summary-count {
  font-weight: 700;
}

.summary-count {
  font-size: 22px;
}

.summary-count,
.summary-time {
  font-variant-numeric: tabular-nums;
}

.summary-field .id-mono {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 16px;
}

.summary-status {
  color: var(--text-primary) !important;
  font-weight: 650;
  height: auto;
  min-height: 28px;
  max-width: 100%;
  padding: 3px 10px;
  font-size: 16px;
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

.tracking { display: grid; gap: 16px; container-type: inline-size; }
.tracking-overview, .tracking-records { display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.page-header { flex-wrap: wrap; }
.detail-actions { display: flex; gap: 8px; }
@container (max-width: 700px) {
  .tracking-overview, .tracking-records { grid-template-columns: minmax(0, 1fr); }
}
</style>
<style src="./components/mergePackageDetail.scss" lang="scss"></style>
