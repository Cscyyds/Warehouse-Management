import { createApp, h, reactive } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'
import '../src/styles/index.scss'
import WarehouseImportActions from '../src/views/common/WarehouseImportActions.vue'
import { IMPORT_TASK_APIS, type WarehouseImportTaskType } from '../src/api/modules/batchImport'
import { usePermissionStore } from '../src/stores/permission'
import { resolvePermCodesByEndpoint } from '../src/config/permissionUrlMap'

const params = new URLSearchParams(location.search)
const types = (params.get('types') || 'warehouse,location').split(',') as WarehouseImportTaskType[]
const pinia = createPinia()
const permissions = usePermissionStore(pinia)
permissions.permCodes = new Set(types.filter(type => type !== params.get('denied')).flatMap(type => resolvePermCodesByEndpoint(`POST ${IMPORT_TASK_APIS[type].submit}`)))
// 模拟授权树尚未包含权限的情况；用于验证页面入口不会因缺映射而放行。
if (params.get('noPermissions') === 'true') permissions.permCodes = new Set()
const state = reactive({ completed: 0 })
createApp({
  setup: () => () => h('main', { style: 'padding:24px' }, [
    h('div', { class: 'test-actions', style: 'display:flex;gap:8px;flex-wrap:wrap' }, [h(WarehouseImportActions, { types, onSuccess: () => state.completed++ })]),
    h('output', { id: 'completion-count' }, String(state.completed)),
  ]),
}).use(pinia).use(ElementPlus, { locale: zhCn }).mount('#test-app')
