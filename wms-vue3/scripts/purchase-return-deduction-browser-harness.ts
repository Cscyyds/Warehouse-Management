// 仅供 test-purchase-return-deduction.py 挂载真实页面，所有业务请求由测试拦截。
import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import '../src/styles/index.scss'
import AddTemplate from '../src/views/common/AddTemplate.vue'
const params = new URLSearchParams(location.search)
const mode = params.get('scene') || 'edit'
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/common/add', component: AddTemplate }] })
await router.push('/common/add?type=purchaseReturn' + (mode.startsWith('new') ? '' : '&mode=edit&id=return-test') + (mode === 'readonly' ? '&readonly=1' : ''))
await router.isReady()
createApp({ render: () => h(AddTemplate) }).use(createPinia()).use(router).use(ElementPlus).directive('perm', {}).mount('#app')
