// 隔离浏览器回归入口，不注册产品路由；业务 API 由测试脚本拦截。
import { createApp, defineComponent } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import '../src/styles/index.scss'
import AddTemplate from '../src/views/common/AddTemplate.vue'
import Profile from '../src/views/profile/Profile.vue'
import { saveSession } from '../src/utils/session'

export async function mountOrganizationProfileFixture(path: string, token?: string) {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))
  saveSession('wms', { token: token || `fixture.${payload}.fixture`, operator_id: 'stale-local-id', operator_name: '本人', company_id: 'fixture', operator_type: 'USER' })
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/common/add', component: AddTemplate },
    { path: '/profile', component: Profile },
    { path: '/system/organization', component: defineComponent({ template: '<div>机构列表</div>' }) },
  ] })
  await router.push(path)
  await router.isReady()
  const host = document.createElement('div')
  document.body.replaceChildren(host)
  const component = path.startsWith('/profile') ? Profile : AddTemplate
  createApp(component).use(createPinia()).use(router).use(ElementPlus).directive('perm', () => {}).mount(host)
}
