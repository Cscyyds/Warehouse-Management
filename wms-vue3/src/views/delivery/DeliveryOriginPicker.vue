<template>
  <div class="origin-picker">
    <div class="origin-tools">
      <el-select v-model="searchRegion" filterable default-first-option clearable placeholder="选择省份或城市" aria-label="搜索省份或城市" @change="changeRegion">
        <el-option v-for="item in regions" :key="item.value" :value="item.value" :label="item.label" />
      </el-select>
      <el-button v-if="canLocate" :loading="locating" :icon="Location" @click="locate">IP定位城市</el-button>
    </div>
    <div class="origin-input-wrap">
      <el-input :model-value="address" clearable maxlength="255" placeholder="输入仓库、园区、街道或建筑物名称" role="combobox"
        :aria-expanded="showOptions" :aria-controls="listId" :aria-activedescendant="active >= 0 ? `${listId}-${active}` : undefined"
        @update:model-value="inputAddress" @focus="focused = true" @blur="onBlur"
        @keydown.down="move(1, $event)" @keydown.up="move(-1, $event)" @keydown.enter="confirmActive" @keydown.esc="closeOptions">
        <template #suffix><el-icon v-if="searching || selecting" class="is-loading"><Loading /></el-icon><el-icon v-else><Search /></el-icon></template>
      </el-input>
      <div v-if="showOptions" class="origin-options" :id="listId" role="listbox" aria-label="地址候选">
        <div v-if="searching" class="option-message">正在搜索地址…</div>
        <button v-for="(item, index) in items" :id="`${listId}-${index}`" :key="item.poi_id + item.full_address" type="button"
          role="option" :aria-selected="active === index" class="origin-option" :class="{ active: active === index }" tabindex="-1"
          @mousedown.prevent @mouseenter="active = index" @click="choose(item)">
          <span class="option-name">{{ item.name }}</span><span class="option-address">{{ item.full_address }}</span>
        </button>
        <div v-if="!searching && !items.length" class="option-message">{{ queryError || '没有匹配地址，可换关键词或保留手工填写' }}</div>
      </div>
    </div>
    <div v-if="address" class="origin-status" aria-live="polite">
      <el-tag v-if="lng && lat" type="success" size="small">已定位</el-tag>
      <el-tag v-else-if="address" type="info" size="small">起点未定位</el-tag>
      <span v-if="lng && lat">已保留所选地点，可用于路线规划</span>
    </div>
    <div v-if="cityMessage" class="origin-hint" aria-live="polite">{{ cityMessage }}</div>
    <div v-if="!canSearch && permission.isLoaded" class="origin-hint">当前账号没有地址查询权限，仍可手工填写</div>
    <div v-if="queryError && !showOptions" class="origin-error" role="status">{{ queryError }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { Location, Loading, Search } from '@element-plus/icons-vue'
import { provinceAndCityData } from 'element-china-area-data'
import { getAmapInputTips, getAmapIpLocation, getAmapPlaceDetail, type AmapPlace } from '@/api/modules/amap'
import { usePermissionStore } from '@/stores/permission'
const address = defineModel<string>('address', { required: true })
const lng = defineModel<string>('lng', { required: true })
const lat = defineModel<string>('lat', { required: true })
const clearLocation = defineModel<boolean>('clearLocation', { required: true })
const selecting = defineModel<boolean>('resolving', { required: true })
const permission = usePermissionStore()
const canSearch = computed(() => permission.isLoaded && permission.hasUrlPerm('GET /api/v1/amap/input-tips'))
const canLocate = computed(() => permission.isLoaded && permission.hasUrlPerm('GET /api/v1/amap/ip-location'))
const canResolve = computed(() => permission.isLoaded && permission.hasUrlPerm('GET /api/v1/amap/place-detail'))
const regions = ref(provinceAndCityData.flatMap(province => {
  const provinceOption = { value: province.value, label: province.label }
  if (['11', '12', '31', '50'].includes(province.value.slice(0, 2))) return [provinceOption]
  return [provinceOption, ...(province.children || []).map(item => ({
    value: item.value,
    label: `${province.label} / ${item.label}`,
  }))]
}))
const searchRegion = ref(''), cityMessage = ref('')
const items = ref<AmapPlace[]>([]), active = ref(-1), focused = ref(false)
const searching = ref(false), locating = ref(false), queryError = ref('')
const listId = `delivery-origin-${useId()}`
const showOptions = computed(() => focused.value && canSearch.value && address.value.trim().length >= 2 && !(lng.value && lat.value))
let sequence = 0, citySequence = 0, disposed = false
let timer: ReturnType<typeof setTimeout> | undefined, blurTimer: ReturnType<typeof setTimeout> | undefined
let controller: AbortController | undefined, cityController: AbortController | undefined

function errorText(error: unknown): string {
  const value = error as { message?: string; response?: { data?: { data?: { message?: string; error_code?: string }; detail?: { message?: string; error_code?: string } | string; message?: string } } }
  const body = value?.response?.data
  // 全局请求层会脱敏 5xx 正文；用受控业务错误码展示固定文案，不放开全局诊断信息。
  const messages: Record<string, string> = {
    MAP_QUOTA_EXCEEDED: '地图服务调用额度或频率受限，请稍后重试',
    MAP_NOT_CONFIGURED: '地图服务未配置，请联系管理员；仍可手工填写地址',
    MAP_AUTH_UNAVAILABLE: '地图密钥或接口授权不可用，请联系管理员',
    MAP_TIMEOUT: '地图服务响应超时，请重试或手工填写地址',
    MAP_UNAVAILABLE: '暂时无法连接地图服务，请重试或手工填写地址',
    MAP_INVALID_RESPONSE: '地图服务返回异常，请稍后重试',
    MAP_UPSTREAM_REJECTED: '地图服务未能完成查询，请调整关键词或稍后重试',
    MAP_PLACE_NOT_FOUND: '该地点已失效，请重新搜索选择',
    MAP_COORDINATES_UNAVAILABLE: '该地点没有可用坐标，请选择其他地点或手工填写地址',
  }
  const code = body?.data?.error_code || (typeof body?.detail === 'object' ? body.detail.error_code : '')
  if (code && messages[code]) return messages[code]
  const detail = typeof body?.detail === 'string' ? body.detail : body?.detail?.message
  const message = body?.data?.message || detail || body?.message || value?.message
  return message && !message.startsWith('Status code') ? message : '地图查询失败，请重试或手工填写地址'
}
function invalidate() {
  sequence++; clearTimeout(timer); controller?.abort(); items.value = []; active.value = -1
  searching.value = false; selecting.value = false
}
function closeOptions() { focused.value = false; invalidate() }
async function inputAddress(value: string) {
  invalidate()
  address.value = value; lng.value = ''; lat.value = ''; clearLocation.value = true
  focused.value = true
  // 受控 v-model 要等父表单回传 props；否则会按旧地址查询并被回传 watcher 取消。
  await nextTick()
  if (!disposed) scheduleSearch()
}
function scheduleSearch() {
  invalidate(); queryError.value = ''
  const keyword = address.value.trim()
  if (!canSearch.value || keyword.length < 2 || (lng.value && lat.value)) return
  const region = searchRegion.value?.trim() || undefined
  const current = sequence
  searching.value = true
  timer = setTimeout(async () => {
    const pending = new AbortController(); controller = pending
    try {
      const result = await getAmapInputTips({ keywords: keyword.slice(0, 80), city: region, city_limit: Boolean(region) }, { signal: pending.signal })
      if (disposed || current !== sequence) return
      items.value = result.data.items; active.value = items.value.length ? 0 : -1
    } catch (error) {
      if (!disposed && current === sequence && !pending.signal.aborted) queryError.value = errorText(error)
    } finally { if (current === sequence) searching.value = false }
  }, 300)
}
function changeRegion() {
  citySequence++; cityController?.abort(); locating.value = false; cityMessage.value = ''
  scheduleSearch()
}
async function locate() {
  const current = ++citySequence, selectedRegion = searchRegion.value
  cityController?.abort(); const pending = new AbortController(); cityController = pending
  locating.value = true; cityMessage.value = ''
  try {
    const { data } = await getAmapIpLocation({ signal: pending.signal })
    if (disposed || current !== citySequence || selectedRegion !== searchRegion.value) return
    cityMessage.value = data.message
    if (data.available) {
      if (!regions.value.some(item => item.value === data.adcode)) regions.value.push({ value: data.adcode, label: `${data.province} / ${data.city}` })
      searchRegion.value = data.adcode; scheduleSearch()
    }
  } catch (error) { if (!disposed && current === citySequence && !pending.signal.aborted) cityMessage.value = errorText(error) }
  finally { if (current === citySequence) locating.value = false }
}
async function choose(item: AmapPlace) {
  invalidate(); queryError.value = ''
  const current = sequence, pending = new AbortController(); controller = pending
  selecting.value = true
  try {
    let selected = item
    if (!selected.lng || !selected.lat) {
      if (!canResolve.value) { queryError.value = '该候选需补查坐标，当前账号无补查权限；请选择其他地点'; return }
      selected = (await getAmapPlaceDetail(item.poi_id, { signal: pending.signal })).data
    }
    if (disposed || current !== sequence) return
    if (!selected.lng || !selected.lat || selected.full_address.length > 255) { queryError.value = '该地点坐标或地址不可用，请选择其他地点'; return }
    address.value = selected.full_address; lng.value = selected.lng; lat.value = selected.lat; clearLocation.value = false
    focused.value = false
  } catch (error) { if (!disposed && current === sequence && !pending.signal.aborted) queryError.value = errorText(error) }
  finally { if (current === sequence) selecting.value = false }
}
function move(delta: number, event?: KeyboardEvent) {
  if (event?.isComposing || event?.keyCode === 229) return
  event?.preventDefault()
  focused.value = true
  if (!items.value.length) return
  active.value = (active.value + delta + items.value.length) % items.value.length
  document.getElementById(`${listId}-${active.value}`)?.scrollIntoView({ block: 'nearest' })
}
function confirmActive(event?: KeyboardEvent) {
  if (event?.isComposing || event?.keyCode === 229) return
  if (showOptions.value && active.value >= 0 && items.value[active.value]) { event?.preventDefault(); void choose(items.value[active.value]) }
}
function onBlur() { blurTimer = setTimeout(() => { focused.value = false }, 150) }
// 外部重置、切换编辑任务时使所有未完成查询失效，不能污染新的表单。
watch(() => [address.value, lng.value, lat.value], () => { invalidate(); queryError.value = '' }, { flush: 'sync' })
watch(canSearch, allowed => { if (allowed && focused.value) scheduleSearch(); else if (!allowed) invalidate() })
onBeforeUnmount(() => { disposed = true; invalidate(); citySequence++; cityController?.abort(); clearTimeout(blurTimer) })
</script>

<style scoped>
.origin-picker { width:100%; min-width:0; }.origin-tools { display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin-bottom:10px; }.origin-tools .el-select { width:230px; max-width:100%; }
.origin-input-wrap { position:relative; }.origin-options { position:absolute; z-index:2100; top:calc(100% + 4px); left:0; right:0; max-height:280px; overflow-y:auto; border:1px solid var(--el-border-color-light); border-radius:4px; box-shadow:var(--el-box-shadow-light); background:var(--el-bg-color-overlay); padding:4px 0; }
.origin-option { display:flex; flex-direction:column; gap:4px; width:100%; border:0; border-bottom:1px solid var(--el-border-color-extra-light); background:transparent; padding:10px 12px; text-align:left; cursor:pointer; color:var(--el-text-color-primary); font:inherit; }.origin-option.active,.origin-option:hover { background:var(--el-fill-color-light); }.option-name { font-weight:500; line-height:1.5; }.option-address { color:var(--el-text-color-secondary); font-size:12px; line-height:1.5; overflow-wrap:anywhere; }.option-message { padding:12px; color:var(--el-text-color-secondary); font-size:13px; line-height:1.6; }
.origin-status { display:flex; align-items:center; flex-wrap:wrap; gap:8px; margin-top:8px; font-size:12px; color:var(--el-text-color-regular); line-height:1.6; }.origin-hint,.origin-error { margin-top:4px; font-size:12px; line-height:1.6; }.origin-hint { color:var(--el-text-color-secondary); }.origin-error { color:var(--el-color-danger); }
@media(max-width:700px) { .origin-tools { gap:8px; }.origin-tools .el-select { flex:1; min-width:160px; } }
</style>
