import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import '../src/styles/index.scss'
import Page from '../src/views/purchase/supplier/SupplierPrepayment.vue'
import { usePermissionStore } from '../src/stores/permission'
import { resolvePermCodesByEndpoint } from '../src/config/permissionUrlMap'
import { setErrorDialogAppContext } from '../src/utils/errorFeedback'
const params = new URLSearchParams(location.search)
const scenario = params.get('scenario') || 'full'
const pinia = createPinia()
const permission = usePermissionStore(pinia)
const endpoints = ['prepayment-summary/query','prepayment-summary/search','prepayment-logs/query','prepayment-logs/search','prepayment-usage/list'].filter(path => scenario !== 'summary-only' || path.startsWith('prepayment-summary/')).filter(path => scenario !== 'search-only' || path.endsWith('/search'))
permission.permCodes = new Set(endpoints.flatMap(path => resolvePermCodesByEndpoint('GET /api/v1/tenant-suppliers/' + path)))
document.documentElement.classList.toggle('dark', params.get('theme') === 'dark')
const app = createApp({ render: () => h('main', { style: 'height:100vh;padding:20px;box-sizing:border-box' }, [h(Page)]) })
app.use(pinia).use(ElementPlus).directive('perm', {})
setErrorDialogAppContext(app._context)
app.mount('#app')
