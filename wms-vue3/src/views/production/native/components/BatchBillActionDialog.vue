<template>
  <el-dialog :model-value="Boolean(action && bills.length)" :title="label" width="500px"
    :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving"
    @update:model-value="(value: boolean) => !value && close()">
    <p>确认{{ label }}选中的 {{ bills.length }} 张单据？</p>
    <el-alert v-if="error" class="wms-native-error" :title="error" type="error" :closable="false" show-icon />
    <template #footer>
      <el-button :disabled="saving" @click="close">取消</el-button>
      <el-button type="primary" :loading="saving" @click="submit">确认</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { auditNativeBills, unauditNativeBills, isReplayed, type NativeDocKey, type NativeHeaderRow } from '@/api/modules/productionNative'
import { nativeError, useNativeRequestId } from '../nativeBillForm'

const props = defineProps<{ docKey: NativeDocKey; bills: NativeHeaderRow[]; action: 'approve' | 'unaudit' | null }>()
const emit = defineEmits<{ close: []; done: []; stale: [] }>()
const saving = ref(false)
const error = ref('')
const request = useNativeRequestId()
const label = computed(() => props.action === 'approve' ? '批量审核' : '批量反审核')

function close() {
  if (!saving.value) { error.value = ''; emit('close') }
}

async function submit() {
  const { action, bills, docKey } = props
  if (!action || !bills.length || saving.value) return
  saving.value = true
  error.value = ''
  const items = bills.map(bill => ({ bill_id: bill.bill_id, expected_version: bill.version }))
  const payload = { request_id: request.id([action, items]), items }
  try {
    const result = action === 'approve'
      ? await auditNativeBills(docKey, { ...payload, action: 'PASS' }, { silent: true })
      : await unauditNativeBills(docKey, payload, { silent: true })
    request.clear()
    if (!isReplayed(result.data)) ElMessage.success(result.message)
    emit('done')
  } catch (err) {
    const info = nativeError(err)
    error.value = info.message
    if (info.code === 'VERSION_CONFLICT') emit('stale')
  } finally {
    saving.value = false
  }
}
</script>
