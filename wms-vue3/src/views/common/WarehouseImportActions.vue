<template>
  <template v-for="type in (hideActions ? [] : types)" :key="type">
    <el-button v-if="permission.hasUrlPerm(`POST ${IMPORT_TASK_APIS[type].submit}`)" @click="open(type, 'upload')">{{ WAREHOUSE_IMPORTS[type].title }}</el-button>
    <el-button v-if="permission.hasUrlPerm(`GET ${IMPORT_TASK_APIS[type].list}`)" @click="open(type, 'records')">{{ WAREHOUSE_IMPORTS[type].recordsLabel }}</el-button>
  </template>
  <BatchImportDialog
    v-model="visible"
    :title="scene.title"
    :task-type="activeType"
    :initial-tab="initialTab"
    :template-url="IMPORT_TEMPLATES[activeType]"
    :template-name="scene.templateName"
    :template-note="`${scene.templateNote} 上传前请删除示例行或替换为本次数据。`"
    :rules="scene.rules"
    :submit-label="scene.submitLabel"
    accept=".xlsx"
    :import-fn="scene.importFn"
    @success="emit('success')"
  />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { IMPORT_TASK_APIS, type WarehouseImportTaskType } from '@/api/modules/batchImport'
import { IMPORT_TEMPLATES } from '@/config/importTemplates'
import { WAREHOUSE_IMPORTS } from '@/config/warehouseImports'
import { usePermissionStore } from '@/stores/permission'
import BatchImportDialog from './BatchImportDialog.vue'

const props = defineProps<{ types: readonly WarehouseImportTaskType[]; hideActions?: boolean }>()
const emit = defineEmits<{ success: [] }>()
const permission = usePermissionStore()
const visible = ref(false)
const activeType = ref<WarehouseImportTaskType>(props.types[0] ?? 'warehouse')
const initialTab = ref<'upload' | 'records'>('upload')
const scene = computed(() => WAREHOUSE_IMPORTS[activeType.value])

function open(type: WarehouseImportTaskType, tab: 'upload' | 'records') {
  const apis = IMPORT_TASK_APIS[type]
  if (!permission.hasUrlPerm(tab === 'upload' ? `POST ${apis.submit}` : `GET ${apis.list}`)) return
  activeType.value = type
  initialTab.value = tab
  visible.value = true
}
defineExpose({ open })
</script>
