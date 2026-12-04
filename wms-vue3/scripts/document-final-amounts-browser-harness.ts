// 仅供本地浏览器回归挂载真实详情页；测试脚本拦截全部业务接口。
import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import '../src/styles/index.scss'
import AddTemplate from '../src/views/common/AddTemplate.vue'
const type = new URLSearchParams(location.search).get('type') || 'salesOrder'
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/common/add', component: AddTemplate }] })
await router.push(`/common/add?type=${encodeURIComponent(type)}&mode=edit&id=fixture&readonly=1`)
await router.isReady()
createApp({ render: () => h(AddTemplate) }).use(createPinia()).use(router).use(ElementPlus).directive('perm', {}).mount('#app')
