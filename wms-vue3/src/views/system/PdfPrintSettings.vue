<template>
  <div class="pdf-settings-page">
    <header class="settings-header">
      <div><h2>打印设置</h2><p>为公司统一设置订单与财务共十一类单据的默认显示字段。</p></div>
      <el-tag effect="plain">公司共用</el-tag>
    </header>
    <div class="group-switcher" role="tablist" aria-label="单据分类">
      <button
        v-for="group in groups"
        :key="group.key"
        type="button"
        role="tab"
        class="group-pill"
        :class="{ 'is-active': activeGroup === group.key }"
        :aria-selected="activeGroup === group.key"
        :disabled="saving"
        @click="selectGroup(group.key)"
      >
        <span>{{ group.label }}</span>
        <span class="group-count">{{ group.kinds.length }}</span>
        <span v-if="groupDirty(group.key)" class="unsaved-dot" aria-label="该分类有未保存修改" />
      </button>
    </div>
    <el-tabs v-model="activeKind" class="document-tabs">
      <el-tab-pane v-for="kind in visibleKinds" :key="kind" :name="kind" :disabled="saving">
        <template #label><span>{{ PDF_PRINT_TITLES[kind] }}<span v-if="dirty(kind)" class="unsaved-dot" aria-label="有未保存修改" /></span></template>
      </el-tab-pane>
    </el-tabs>

    <div v-if="loading" class="settings-loading" role="status">正在读取公司默认方案…</div>
    <el-alert v-else-if="loadError" :title="loadError" type="error" :closable="false" show-icon>
      <el-button link type="primary" @click="reloadSettings">重新加载</el-button>
    </el-alert>
    <template v-else-if="currentSetting">
      <div class="settings-toolbar">
        <div class="setting-status">
          <el-tag :type="dirty(activeKind) ? 'warning' : 'info'" size="small" effect="plain">
            {{ dirty(activeKind) ? '有未保存修改' : currentSetting.source === 'system' ? '使用系统默认' : '使用公司默认' }}
          </el-tag>
          <span>{{ drafts[activeKind]?.length || 0 }} / {{ allFieldKeys(catalogue).length }} 个字段显示</span>
          <span v-if="currentSetting.updated_at">{{ currentSetting.updated_by_name }} · {{ formatTime(currentSetting.updated_at) }}</span>
        </div>
        <div class="settings-actions">
          <el-button :disabled="saving" @click="reloadSettings">重新加载</el-button>
          <el-button :disabled="!canManage || saving" @click="restoreBuiltin">恢复系统默认</el-button>
          <el-button :disabled="!dirty(activeKind) || saving" @click="discard">放弃修改</el-button>
          <el-button v-if="canManage" type="primary" :loading="saving" :disabled="!dirty(activeKind)" @click="save">保存当前设置</el-button>
        </div>
      </div>
      <el-alert v-if="saveError" :title="saveError" type="error" :closable="false" show-icon class="save-error" />
      <div class="preview-banner">
        <div>
          <span class="selector-label">预览数据</span>
          <strong>{{ PDF_PRINT_TITLES[activeKind] }}仿真模板示例</strong>
          <span class="sample-party">使用本地虚拟数据渲染，不读取真实业务单据，避免泄露真实信息</span>
        </div>
        <el-tag type="info" size="small" effect="plain">仿真模板</el-tag>
      </div>
      <p class="settings-hint">勾选表示默认显示。Logo、品牌名、公司名、单号和页码固定显示。预览随当前勾选实时更新，保存后对公司用户生效。</p>
      <PdfExportEditor
        :key="activeKind"
        :model-value="true"
        :kind="activeKind"
        :bill-id="`template-preview:${activeKind}`"
        :bill-no="PDF_PRINT_TITLES[activeKind]"
        :initial-shown-fields="seeds[activeKind]"
        :configuration-mode="true"
        :disabled="!canManage || saving"
        :preview-fetcher="previewFetcher"
        @change="fields => drafts[activeKind] = fields"
      />
      <p class="settings-footnote">业务页面打印时仍可临时调整；临时调整不会修改公司默认方案。</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage } from 'element-plus'
import PdfExportEditor from '@/components/PdfExportEditor.vue'
import {
  getPdfPrintSettings,
  previewPdfPrintSettingTemplate,
  savePdfPrintSetting,
  type PdfPrintSetting,
} from '@/api/modules/pdfPrintSettings'
import { allFieldKeys, defaultShownFields, PDF_CATALOGUES, type PdfDocKind } from '@/config/pdfExportOptions'
import {
  PDF_PRINT_SETTING_GROUPS, PDF_PRINT_SETTING_KINDS, PDF_PRINT_TITLES, PDF_CATALOGUE_VERSION,
  resolvePdfPrintSetting, samePdfShownFields, validatePdfShownFields,
  type PdfPrintSettingGroupKey,
} from '@/utils/pdfPrintSettings'
import { usePermissionStore } from '@/stores/permission'
import { confirmAction } from '@/utils/actionDialog'
import { requestPdfPreview } from '@/utils/download'
import type { PdfPreviewRequest } from '@/utils/pdfPreview'

const groups = PDF_PRINT_SETTING_GROUPS
const kinds: PdfDocKind[] = [...PDF_PRINT_SETTING_KINDS]
const activeGroup = ref<PdfPrintSettingGroupKey>('order')
const activeKind = ref<PdfDocKind>('purchase')
const visibleKinds = computed(() => groups.find(group => group.key === activeGroup.value)?.kinds ?? kinds)
const settings = reactive<Partial<Record<PdfDocKind, PdfPrintSetting>>>({})
const drafts = reactive<Partial<Record<PdfDocKind, string[]>>>({})
const seeds = reactive<Partial<Record<PdfDocKind, string[]>>>({})
const loading = ref(true)
const saving = ref(false)
const loadError = ref('')
const saveError = ref('')
const permission = usePermissionStore()
const canManage = computed(() => permission.hasUrlPerm('POST /api/v1/tenant-pdf-print-settings/update'))
const catalogue = computed(() => PDF_CATALOGUES[activeKind.value])
const currentSetting = computed(() => settings[activeKind.value])
const anyDirty = computed(() => kinds.some(dirty))
let sequence = 0
let session = localStorage.getItem('token')

function selectGroup(groupKey: PdfPrintSettingGroupKey) {
  if (saving.value || activeGroup.value === groupKey) return
  activeGroup.value = groupKey
  const group = groups.find(item => item.key === groupKey)
  if (group && !group.kinds.includes(activeKind.value)) activeKind.value = group.kinds[0]
}
function groupDirty(groupKey: PdfPrintSettingGroupKey): boolean {
  return groups.find(item => item.key === groupKey)?.kinds.some(dirty) ?? false
}
function dirty(kind: PdfDocKind): boolean {
  const saved = settings[kind]
  return !!saved && !samePdfShownFields(drafts[kind] || [], resolvePdfPrintSetting(PDF_CATALOGUES[kind], saved))
}
function formatTime(value: string) { return value.replace('T', ' ').slice(0, 19) }
async function confirmDiscard(): Promise<boolean> {
  if (!anyDirty.value) return true
  try { await confirmAction('存在未保存的默认方案修改，是否放弃这些修改？', '未保存修改', { confirmButtonText: '放弃修改', type: 'warning' }); return true }
  catch { return false }
}
async function loadSettings() {
  const current = ++sequence
  const token = localStorage.getItem('token')
  session = token
  loading.value = true; loadError.value = ''; saveError.value = ''
  try {
    const response = await getPdfPrintSettings()
    if (current !== sequence || token !== localStorage.getItem('token')) return
    const validated = kinds.map(kind => {
      const setting = response.data.items.find(item => item.doc_kind === kind)
      if (!setting) throw new Error('打印默认方案返回不完整，请重新加载')
      return { kind, setting, fields: resolvePdfPrintSetting(PDF_CATALOGUES[kind], setting) }
    })
    for (const { kind, setting, fields } of validated) { settings[kind] = setting; drafts[kind] = [...fields]; seeds[kind] = [...fields] }
  } catch (err: any) {
    if (current === sequence) loadError.value = err?.message || '读取公司打印方案失败，请重新加载'
  } finally { if (current === sequence) loading.value = false }
}
async function reloadSettings() { if (await confirmDiscard()) await loadSettings() }
function restoreBuiltin() { seeds[activeKind.value] = defaultShownFields(catalogue.value); drafts[activeKind.value] = [...seeds[activeKind.value]!] }
function discard() {
  const saved = currentSetting.value
  if (saved) { seeds[activeKind.value] = resolvePdfPrintSetting(catalogue.value, saved); drafts[activeKind.value] = [...seeds[activeKind.value]!] }
  saveError.value = ''
}
async function save() {
  if (!canManage.value || saving.value || !currentSetting.value) return
  const kind = activeKind.value
  const token = localStorage.getItem('token')
  try {
    const fields = validatePdfShownFields(PDF_CATALOGUES[kind], drafts[kind])
    saving.value = true; saveError.value = ''
    const response = await savePdfPrintSetting({ doc_kind: kind, shown_fields: fields,
      expected_revision: settings[kind]!.revision, catalogue_version: PDF_CATALOGUE_VERSION })
    if (token !== localStorage.getItem('token')) return
    const saved = resolvePdfPrintSetting(PDF_CATALOGUES[kind], response.data)
    settings[kind] = response.data; drafts[kind] = [...saved]; seeds[kind] = [...saved]
    ElMessage.success('公司默认打印方案已保存，下次打开打印时生效')
  } catch (err: any) { if (token === localStorage.getItem('token')) saveError.value = err?.message || '保存失败，修改已保留，请重试' }
  finally { saving.value = false }
}
function previewFetcher(request: PdfPreviewRequest): Promise<Blob> {
  return requestPdfPreview(() => previewPdfPrintSettingTemplate(request.kind, {
    hide_fields: request.hideFields,
    hide_sections: request.hideSections,
    page_orientation: request.pageOrientation,
  }))
}
function beforeUnload(event: BeforeUnloadEvent) { if (anyDirty.value) { event.preventDefault(); event.returnValue = '' } }

watch(activeKind, kind => {
  const group = groups.find(item => item.kinds.includes(kind))
  if (group) activeGroup.value = group.key
  seeds[kind] = [...(drafts[kind] || [])]
  saveError.value = ''
})
onBeforeRouteLeave(async () => {
  if (saving.value || !await confirmDiscard()) return false
  // 页面会被 keep-alive 缓存；确认放弃后也要清掉草稿，返回时才能刷新公司方案。
  for (const kind of kinds) {
    if (settings[kind]) {
      const saved = resolvePdfPrintSetting(PDF_CATALOGUES[kind], settings[kind]!)
      drafts[kind] = [...saved]; seeds[kind] = [...saved]
    }
  }
  return true
})
onMounted(() => { window.addEventListener('beforeunload', beforeUnload); void loadSettings() })
let skipFirstActivate = true
onActivated(() => {
  if (skipFirstActivate) { skipFirstActivate = false; return }
  if (session !== localStorage.getItem('token')) {
    for (const kind of kinds) { delete settings[kind]; delete drafts[kind]; delete seeds[kind] }
    void loadSettings()
  } else if (!anyDirty.value) void loadSettings()
})
onDeactivated(() => { sequence++ })
onBeforeUnmount(() => { sequence++; window.removeEventListener('beforeunload', beforeUnload) })
</script>

<style scoped>
.pdf-settings-page { padding: 24px 28px; background: var(--bg-white); border-radius: var(--radius-md); color: var(--text-primary); }
.settings-header, .settings-toolbar, .preview-banner { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.settings-header h2 { margin: 0; font-size: 22px; font-weight: 650; }
.settings-header p { margin: 8px 0 0; color: var(--text-secondary); font-size: 13px; }
.group-switcher { display: inline-flex; align-items: center; gap: 8px; margin-top: 18px; padding: 4px; background: var(--el-fill-color-light); border: 1px solid var(--border-light); border-radius: 8px; }
.group-pill { display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px; border: 0; border-radius: 6px; background: transparent; color: var(--text-secondary); font-size: 13px; font-weight: 500; cursor: pointer; transition: background-color .15s, color .15s, box-shadow .15s; }
.group-pill:hover:not(:disabled) { color: var(--text-primary); }
.group-pill.is-active { background: var(--bg-white); color: var(--primary); font-weight: 600; box-shadow: var(--shadow-sm); }
.group-pill:disabled { opacity: .6; cursor: not-allowed; }
.group-count { font-size: 12px; padding: 1px 6px; border-radius: 999px; background: color-mix(in srgb, currentColor 10%, transparent); font-variant-numeric: tabular-nums; }
.document-tabs { margin-top: 12px; }
.unsaved-dot { display: inline-block; width: 6px; height: 6px; margin-left: 6px; border-radius: 50%; background: var(--el-color-warning); vertical-align: middle; }
.settings-toolbar { flex-wrap: wrap; margin: 6px 0 18px; }
.setting-status, .settings-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.setting-status { color: var(--text-secondary); font-size: 12px; }
.settings-actions .el-button + .el-button { margin-left: 0; }
.preview-banner { padding: 12px 16px; background: var(--el-fill-color-light); border: 1px solid var(--border-light); border-radius: 8px; }
.selector-label { margin-right: 16px; color: var(--text-secondary); font-size: 13px; }
.preview-banner strong { font-size: 14px; font-weight: 600; }
.sample-party { margin-left: 12px; color: var(--text-secondary); font-size: 13px; }
.settings-hint, .settings-footnote { font-size: 12px; color: var(--text-secondary); line-height: 1.7; }
.settings-footnote { margin-bottom: 0; }
.settings-loading { min-height: 380px; display: grid; place-items: center; color: var(--text-secondary); }
.save-error { margin-bottom: 16px; }
@media (max-width: 768px) { .pdf-settings-page { padding: 16px; } .settings-header, .preview-banner { align-items: flex-start; } .settings-actions { width: 100%; } }
</style>
