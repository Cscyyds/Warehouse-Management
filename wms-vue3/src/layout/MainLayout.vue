<template>
  <el-container class="layout-container">
    <el-header class="topbar">
      <div class="topbar-left">
        <div class="brand-block" @click="goToLanding">
          <div class="brand-mark" aria-label="智星云仓储">
            <img :src="brandLogo" alt="智星云仓储" class="brand-mark-image" />
          </div>
          <div class="brand-copy">
            <div class="brand-title">
              <span :class="['brand-title-cn', { 'brand-title-cn-dark': themeStore.isDark }]">智星云仓储</span>
            </div>
            <div :class="['brand-subtitle', { 'brand-subtitle-dark': themeStore.isDark }]">智慧仓储 · AI驱动 · 高效增长</div>
          </div>
        </div>
        <div class="top-nav">
          <div
            v-for="item in visibleTopNavItems"
            :key="item.key"
            :class="['nav-item', { active: activeTopNav === item.key }]"
            @click="handleTopNavClick(item.key)"
          >
            {{ item.label }}
          </div>
        </div>
      </div>    
      <div class="topbar-right">
        <el-tooltip :content="themeStore.isDark ? '浅色模式' : '深色模式'">
          <el-icon :size="18" class="topbar-icon" @click="themeStore.toggleTheme()">
            <Sunny v-if="themeStore.isDark" />
            <Moon v-else />
          </el-icon>
        </el-tooltip>
        <el-tooltip content="全屏">
          <el-icon :size="18" class="topbar-icon" @click="toggleFullscreen">
            <FullScreen />
          </el-icon>
        </el-tooltip>
        <!-- <el-tooltip content="通知">
          <el-badge :value="3" class="topbar-badge">
            <el-icon :size="18" class="topbar-icon">
              <Bell />
            </el-icon>
          </el-badge>
        </el-tooltip> -->
        <el-dropdown trigger="click" @command="handleUserCommand">
          <span class="user-avatar">
            <el-avatar :size="32" :src="userStore.avatarUrl || undefined" :icon="userStore.avatarUrl ? undefined : UserFilled" />
            <span class="user-name">{{ operatorName }}</span>
            <el-icon><ArrowDown /></el-icon>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="profile">个人中心</el-dropdown-item>
              <el-dropdown-item command="password">修改密码</el-dropdown-item>
              <el-dropdown-item divided command="logout">退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </el-header>
    <el-container class="body-container" @pointerdown="onSidebarOutsidePointerDown">
      <div
        v-if="sidebarAuto && sidebarCollapsed"
        class="sidebar-edge-trigger"
        data-sidebar-control
        aria-hidden="true"
        @pointerenter="onSidebarTriggerPointerEnter"
        @pointerleave="onSidebarPointerLeave"
      />
      <div
        :class="['sidebar-shell', { 'sidebar-shell-auto': sidebarAuto, 'sidebar-shell-collapsed': sidebarCollapsed }]"
        :style="{ width: sidebarAuto || !sidebarCollapsed ? '230px' : '0px' }"
        data-sidebar-control
        @pointerenter="onSidebarPointerEnter"
        @pointerleave="onSidebarPointerLeave"
        @pointerdown="onSidebarPointerDown"
        @focusin="onSidebarFocusIn"
        @focusout="onSidebarFocusOut"
        @keydown.esc="handleSidebarEscape"
      >
      <el-aside
        id="wms-sidebar"
        width="230px"
        :class="['aside', { 'aside-collapsed': sidebarCollapsed, 'aside-auto': sidebarAuto }]"
        :aria-hidden="sidebarCollapsed"
        :inert="sidebarCollapsed ? true : undefined"
      >
        <div class="user-card">
          <el-avatar :size="48" :src="userStore.avatarUrl || undefined" :icon="userStore.avatarUrl ? undefined : UserFilled" />
          <div class="user-info">
            <div class="user-name-text">{{ operatorName }}</div>
            <div class="user-status"><span class="status-dot" />在线</div>
          </div>
        </div>
        <el-menu
          :default-active="activeMenu"
          class="side-menu"
          @select="handleMenuSelect"
        >
          <template v-for="item in currentSideMenu" :key="item.index">
            <el-sub-menu v-if="item.children" :index="item.index">
              <template #title>
                <el-icon><component :is="item.icon" /></el-icon>
                <span>{{ item.title }}</span>
              </template>
              <el-menu-item v-for="child in item.children" :key="child.index" :index="child.index">
                <el-icon v-if="child.icon"><component :is="child.icon" /></el-icon>
                <span>{{ child.title }}</span>
              </el-menu-item>
            </el-sub-menu>
            <el-menu-item v-else :index="item.index">
              <el-icon><component :is="item.icon" /></el-icon>
              <span>{{ item.title }}</span>
            </el-menu-item>
          </template>
        </el-menu>
        <div class="sidebar-footer">
          <button type="button" class="sidebar-collapse-text-btn" aria-controls="wms-sidebar" :aria-expanded="!sidebarCollapsed" @click="toggleSidebar">
            <el-icon><DArrowLeft /></el-icon>
            <span>{{ sidebarAuto ? '自动隐藏' : '收起' }}</span>
          </button>
          <el-popover
            v-model:visible="sidebarSettingsOpen"
            trigger="click"
            placement="top-end"
            :width="214"
            :offset="8"
            :teleported="false"
            :show-arrow="false"
            popper-class="sidebar-settings-popover"
          >
            <template #reference>
              <button type="button" class="sidebar-settings-btn" aria-label="导航设置" title="导航设置" :aria-expanded="sidebarSettingsOpen">
                <el-icon><Setting /></el-icon>
              </button>
            </template>
            <div class="sidebar-mode-menu" role="group" aria-label="侧边栏模式">
              <div class="sidebar-mode-title">导航栏模式</div>
              <button type="button" :aria-pressed="!sidebarAuto" @click="selectSidebarMode('manual')">
                <span><strong>手动收起</strong><small>点击按钮展开或收起</small></span>
                <el-icon v-if="!sidebarAuto"><Check /></el-icon>
              </button>
              <button type="button" :aria-pressed="sidebarAuto" @click="selectSidebarMode('auto')">
                <span><strong>自动隐藏</strong><small>移到左边缘展开，移出后隐藏</small></span>
                <el-icon v-if="sidebarAuto"><Check /></el-icon>
              </button>
            </div>
          </el-popover>
        </div>
      </el-aside>
      </div>
      <!-- 折叠后浮动展开按钮 -->
      <button
        v-show="sidebarCollapsed"
        ref="sidebarTrigger"
        type="button"
        class="sidebar-collapse-float"
        data-sidebar-control
        aria-label="展开导航栏"
        aria-controls="wms-sidebar"
        :aria-expanded="!sidebarCollapsed"
        @click="handleSidebarTriggerClick"
        @pointerenter="onSidebarTriggerPointerEnter"
        @pointerleave="onSidebarPointerLeave"
      >
        <el-icon><DArrowRight /></el-icon>
        <span>导航栏</span>
      </button>
      <el-container class="content-container">
        <div class="tab-bar">
          <div class="tab-list">
            <div
              v-for="tab in tabStore.tabs"
              :key="tab.path"
              :class="['tab-item', { active: tabStore.activeTab === tab.path }]"
              @click="handleTabClick(tab.path)"
            >
              <span>{{ tab.title }}</span>
              <el-icon v-if="tab.closable" class="tab-close" @click.stop="handleCloseTab(tab.path)">
                <Close />
              </el-icon>
            </div>
          </div>
          <el-dropdown trigger="click" @command="handleTabCommand">
            <el-button text class="tab-actions-btn">
              <el-icon><ArrowDown /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="closeOther">关闭其他</el-dropdown-item>
                <el-dropdown-item command="closeAll">关闭全部</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
        <el-main ref="mainContent" class="main-content">
          <el-alert
            v-if="tradeModeStore.loadError"
            type="warning"
            :closable="false"
            show-icon
            title="租户模式暂不可用，部分业务操作已停用"
          >
            <span>{{ tradeModeStore.loadError }}</span>
            <el-button link type="primary" @click="tradeModeStore.load(true)">重新获取模式</el-button>
          </el-alert>
          <el-result
            v-if="pageError"
            icon="warning"
            title="页面加载失败"
            :sub-title="pageError.message"
            class="page-error"
          >
            <template #extra>
              <el-button type="primary" @click="retryPage">重试</el-button>
              <el-button @click="goHome">返回首页</el-button>
            </template>
          </el-result>
          <router-view v-else v-slot="{ Component, route }">
            <!-- key 组成：fullPath 区分复用路由（/common/add 各业务/模式各一实例）；
                 remountTick 为错误恢复全局重置；tab tick 在关标签/保存成功后失效对应缓存。
                 注释必须在 keep-alive 外：模板注释也是子节点，放进去会违反「恰好一个子组件」约束 -->
            <keep-alive :include="cachedPageNames" :max="30">
              <component :is="Component" :key="`${route.fullPath}-${remountTick}-${tabStore.remountTicks[route.fullPath] || 0}`" />
            </keep-alive>
          </router-view>
        </el-main>
      </el-container>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { safeErrorText } from '@/utils/serverErrorDisplay'
import {
  ref,
  computed,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount,
  onErrorCaptured,
} from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useTabStore } from '@/stores/tab'
import { useUserStore } from '@/stores/user'
import { usePermissionStore } from '@/stores/permission'
import { useTradeModeStore } from '@/stores/tradeMode'
import { useBorrowModeStore } from '@/stores/borrowMode'
import { isPageVisible } from '@/config/pagePermissionMap'
import { TRADE_SHARED_PAGES } from '@/config/tradeDocConfig'
import { NATIVE_BILL_PAGES, nativeBillPath } from '@/config/productionNativeDocConfig'
import { FullScreen, Bell, ArrowDown, Close, UserFilled, Sunny, Moon, DArrowLeft, DArrowRight, Setting, Check } from '@element-plus/icons-vue'
import { useThemeStore } from '@/stores/theme'
import { useBreakpoint } from '@/composables/useBreakpoint'
import { useSidebarVisibility } from '@/composables/useSidebarVisibility'
import { useSimpleModeStatus } from '@/composables/useSimpleModeStatus'
import { getAgentNavigationParentRouteName } from '@/agent/navigationCatalog'
import { getSceneConfig } from '@/config/formConfigs'
import {
  FINANCE_SECTION_NAVIGATION_REQUEST,
  FINANCE_SECTION_NAVIGATION_RESULT,
  type FinanceSectionNavigationRequestDetail,
  type FinanceSectionNavigationResultDetail,
} from '@/agent/financeSectionNavigation'
import { activeKind, clearSession } from '@/utils/session'
import brandLogo from '@/static/logo.png'

const themeStore = useThemeStore()
const userStore = useUserStore()
const permissionStore = usePermissionStore()
const tradeModeStore = useTradeModeStore()
const borrowModeStore = useBorrowModeStore()
const { enabled: simpleModeEnabled, refresh: refreshSimpleMode } = useSimpleModeStatus()

function refreshMenuMode() {
  if (document.visibilityState === 'visible') void refreshSimpleMode()
}

// ── 权限可视化：菜单级联过滤 ──────────────────────────────────
// 两级判定（isPageVisible）：
//   1. 页面 → 所属后端模块菜单（resolveMenuCandidates）→ 命中任一候选
//   2. 页面 → 查询类权限码（PAGE_PERMS_BY_TITLE）→ 命中任一
// → 二级分组无可见子项则隐藏 → 一级导航下所有分组隐藏则隐藏（自底向上级联）。
// 第 2 级仅在页面登记过映射时生效，未登记回退第 1 级（渐进铺开，见 pagePermissionMap.ts）。
// sideMenuMap / topNavItems 保持全量原始数据（findMenuTitle、路由高亮等
// 内部逻辑仍遍历全量），仅模板消费的入口换成过滤版本。
/**
 * 一级/二级菜单项是否对当前租户可见。
 *
 * ★ 天心模式下必须按「天心标题」判定：共享页（采购订单 / 采购退货单 / 销售订单 / 销售退货单）
 * 就地渲染天心数据，其页面级权限是该单据的逐端点查询码（见 pagePermissionMap 的「采购订单（天心）」等条目）。
 * 若仍按 WMS 标题判定（采购订单 → menu_purchase + PUR_ORDER_VIEW），
 * 在天心模式下 WMS 采购权限被 REQUIRE_PURCHASE_SALES 剪掉后，入口会整条消失，
 * 用户根本无法进入天心单据页。此处与路由守卫 router/index.ts 的 effectiveTitle 同口径。
 */
function isMenuVisible(title: string, path?: string): boolean {
  const p = path || ''
  // 状态确认前不展示入口，避免简易租户首屏短暂出现合包管理。
  if (p === '/warehouse/merge-package' && simpleModeEnabled.value !== false) return false
  const shared = tradeModeStore.isTianxin ? TRADE_SHARED_PAGES[p] : undefined
  return isPageVisible(p, shared?.title || title, permissionStore)
}

function filterMenuItemsByPermission(items: MenuItem[]): MenuItem[] {
  return items
    .map(item => {
      if (item.children) {
        // 叶子项的 index 即路由 path，供 resolveMenuCandidates 的路径级覆盖使用
        const children = item.children.filter(child => isMenuVisible(child.title, child.index))
        return children.length ? { ...item, children } : null
      }
      // 顶层直接挂页面的情况（如产品管理），同样按标题过滤
      return isMenuVisible(item.title, item.index) ? item : null
    })
    .filter((item): item is MenuItem => item !== null)
}

/**
 * 一级导航的「模块形态」闸门（与权限无关，纯业务形态）。
 *
 * 借出借入 4 单据是**天心 ERP 单据族**：本系统自营（NATIVE）租户没有这个模块。
 * 即使权限树里残留 perm_borrow_view/manage（历史绑定、平台手工开通过），
 * 入口也不应出现——否则点进去只能拿到后端 403「本租户未开通天心借出借入数据同步」。
 * 权限层（pagePermissionMap / menuPermissionMap）照常生效，两者是「与」关系。
 *
 * 判据见 stores/borrowMode.ts（明确 NATIVE 才隐藏，未知态放行给权限层兜底）。
 */
const NAV_MODE_GATES: Record<string, () => boolean> = {
  borrow: () => borrowModeStore.isMenuVisible,
}

function isNavModeAllowed(key: string): boolean {
  const gate = NAV_MODE_GATES[key]
  return gate ? gate() : true
}

const visibleTopNavItems = computed(() =>
  topNavItems
    .filter(nav => isNavModeAllowed(nav.key))
    .filter(nav => filterMenuItemsByPermission(sideMenuMap[nav.key] || []).length > 0)
)

const visibleSideMenu = computed(() => filterMenuItemsByPermission(sideMenuMap[activeTopNav.value] || []))

const { isMobile, isTabletDown } = useBreakpoint()

const {
  isAuto: sidebarAuto, collapsed: sidebarCollapsed,
  setMode: setSidebarMode, toggle: toggleSidebar, hide: hideSidebar,
  expandForSession: expandSidebarForSession,
  onPointerEnter: onSidebarPointerEnter, onPointerLeave: onSidebarPointerLeave,
  onTriggerPointerEnter: onSidebarTriggerPointerEnter,
  onPointerDown: onSidebarPointerDown,
  onFocusIn: onSidebarFocusIn, onFocusOut: onSidebarFocusOut,
  onOutsidePointerDown: onSidebarOutsidePointerDown,
} = useSidebarVisibility(isMobile, isTabletDown)
const sidebarTrigger = ref<HTMLButtonElement | null>(null)
const sidebarSettingsOpen = ref(false)

function selectSidebarMode(mode: 'manual' | 'auto') {
  setSidebarMode(mode)
  sidebarSettingsOpen.value = false
}

watch(sidebarCollapsed, collapsed => {
  if (collapsed) sidebarSettingsOpen.value = false
})

function handleSidebarTriggerClick(event: MouseEvent) {
  toggleSidebar()
  if (sidebarAuto.value && !sidebarCollapsed.value && event.detail === 0) {
    nextTick(() => document.getElementById('wms-sidebar')
      ?.querySelector<HTMLElement>('.el-menu-item[tabindex="0"], .sidebar-collapse-text-btn')?.focus())
  }
}

function handleSidebarEscape(event: KeyboardEvent) {
  if (sidebarAuto.value) {
    event.preventDefault()
    event.stopPropagation()
    hideSidebar()
    nextTick(() => sidebarTrigger.value?.focus())
  }
}

// ── 路由页错误边界 ──────────────────────────────────────────────
// 没有 onErrorCaptured 时，某个页面在渲染/挂载阶段抛出的未捕获异常会
// 冒泡到根，使整个 <router-view> 子树停留在空白态，且后续切换也全部空白，
// 只有刷新浏览器（重新 createApp().mount）才能恢复。这里拦截住错误，
// 降级为一个可重试的错误页，避免「一个页面拖垮整个应用」。
const pageError = ref<Error | null>(null)
const remountTick = ref(0)

/**
 * keep-alive 缓存名单（按组件名匹配，动态登记）：
 * 全部业务页面（列表页 + 编辑/详情页）进入即登记。缓存只保留页面状态
 * （分页页数/查询条件/排序/滚动位置/表单草稿），数据不缓存：列表/详情页
 * 每次重新激活由 ListTemplate / useCachedListPage 统一重拉（激活即刷新）；
 * 表单页（AddTemplate）激活时**只重拉下拉/树等引用数据**（fieldOptions /
 * fieldTreeData，loadTreeData），formData 草稿原样保留——用户中途切到管理页
 * 新增基础数据后切回，下拉要能立刻看到新项，否则「数据库已有、下拉没有」。
 * 缓存 key 含 fullPath（同页不同业务/模式独立缓存）+ tab 失效 tick（关标签/
 * 保存成功后作废，重开为全新页面），缓存上限由 keep-alive :max 兜底。
 *
 * 排除项（按组件名）：
 * - Dashboard：仪表盘每次进入都重挂载拿最新 KPI（保持既有行为）
 * - Profile / ChangePassword：内置验证码倒计时 setInterval，缓存会让
 *   定时器在后台持续跑
 * - Placeholder：静态占位页，无状态可保
 * - Login / LandingPage / TrialBooking / PrivacyPolicy：不在 /app 布局内，
 *   防御性排除
 */
const PAGE_CACHE_EXCLUDED_NAMES = new Set([
  'Dashboard', 'Profile', 'ChangePassword', 'Placeholder',
  'Login', 'LandingPage', 'TrialBooking', 'PrivacyPolicy',
])
const cachedPageNames = ref<string[]>([])

/**
 * 把当前路由的页面组件名登记进 keep-alive include。
 * 优先取解析后的组件名（懒加载路由首次导航后 vue-router 会把解析结果
 * 写回 matched 记录；<script setup> 的推断名在 __name 上），路由名作为
 * 兜底一并登记（include 匹配不到的名字只是无害的冗余项）。
 */
function registerCachedPage() {
  if (route.path === '/dashboard') return
  const leaf = route.matched[route.matched.length - 1]
  const comp: unknown = leaf?.components?.default
  const compName = comp && typeof comp !== 'function'
    ? ((comp as { name?: string }).name || (comp as { __name?: string }).__name)
    : undefined
  if (compName && PAGE_CACHE_EXCLUDED_NAMES.has(compName)) return
  const candidates = [compName, typeof route.name === 'string' ? route.name : '']
  for (const name of candidates) {
    if (name && !PAGE_CACHE_EXCLUDED_NAMES.has(name) && !cachedPageNames.value.includes(name)) {
      cachedPageNames.value.push(name)
    }
  }
}

onErrorCaptured((err) => {
  console.error('[页面渲染错误]', err)
  pageError.value = new Error(safeErrorText(err instanceof Error ? err.message : String(err)))
  // 阻止错误继续向根冒泡，避免渲染树被整体抑制
  return false
})

function retryPage() {
  pageError.value = null
  // 改 key 强制重新挂载当前路由组件，确保错误状态被完全重置
  remountTick.value++
}

function goHome() {
  pageError.value = null
  remountTick.value++
  router.push('/dashboard')
}

interface MenuItem {
  index: string
  title: string
  icon?: string
  children?: MenuItem[]
}

const router = useRouter()
const route = useRoute()
const tabStore = useTabStore()
const operatorName = ref(localStorage.getItem('operator_name') || '')

const activeTopNav = ref('system')
const activeMenu = ref('')
const mainContent = ref<{ $el: HTMLElement } | null>(null)
// 以缓存页 DOM 为弱键记录离开时的滚动位置（主容器 + 所有已滚动的后代，
// 含固定高度表格的内滚体）。keep-alive 复用同一 DOM，回来直接写回；
// 关闭重开或 LRU 淘汰后 DOM 已销毁，WeakMap 条目随之回收，不会串页。
const pageScrollPositions = new WeakMap<Element, { element: HTMLElement; top: number; left: number }[]>()

watch(() => route.fullPath, async (path, previousPath) => {
  const main = mainContent.value?.$el
  if (!main) return
  // 路由已变、DOM 未换（flush:'pre'）：离开页的元素连同其滚动位置存入 WeakMap
  const previousPage = main.firstElementChild
  if (previousPath && previousPage) {
    pageScrollPositions.set(previousPage, [main, ...Array.from(main.querySelectorAll<HTMLElement>('*'))]
      .filter(element => element === main || element.scrollTop !== 0 || element.scrollLeft !== 0)
      .map(element => ({ element, top: element.scrollTop, left: element.scrollLeft })))
  }
  await nextTick()
  // 导航可能在 await 期间又变了（快速连点），只处理最新一次
  if (route.fullPath !== path) return
  const page = main.firstElementChild
  const positions = page ? pageScrollPositions.get(page) : undefined
  if (positions) {
    for (const { element, top, left } of positions) {
      element.scrollTop = top
      element.scrollLeft = left
    }
  } else {
    // 非缓存页（或首次进入）：从顶部开始，避免残留上一页的滚动偏移
    main.scrollTop = 0
    main.scrollLeft = 0
  }
}, { flush: 'pre' })

const topNavItems = [
  { key: 'system', label: '系统管理' },
  { key: 'customer', label: '客户管理' },
  { key: 'product', label: '产品管理' },
  { key: 'warehouse', label: '仓库管理' },
  { key: 'purchase', label: '采购管理' },
  { key: 'sales', label: '销售管理' },
  { key: 'production', label: '生产管理' },
  { key: 'borrow', label: '借出借入' },
  { key: 'delivery', label: '配送管理' },
  { key: 'finance', label: '财务管理' },
  // { key: 'monitor', label: '主管监控' }
]

const sideMenuMap: Record<string, MenuItem[]> = {
  system: [
    { index: 'org', title: '组织管理', icon: 'Avatar', children: [
      { index: '/system/personnel', title: '人事资料管理', icon: 'User' },
      { index: '/system/organization', title: '组织机构管理', icon: 'OfficeBuilding' },
      { index: '/system/position', title: '岗位管理', icon: 'Briefcase' }
    ]},
    { index: 'perm', title: '权限管理', icon: 'Lock', children: [
      { index: '/system/roles', title: '角色管理', icon: 'UserFilled' },
      ...(import.meta.env.VITE_SENSITIVE_FIELD_CONFIG_ENABLED === 'true' ? [{ index: '/system/sensitive-fields', title: '敏感字段权限', icon: 'Lock' }] : []),
      { index: '/system/admin', title: '管理员', icon: 'Avatar' }
    ]},
    { index: 'setting', title: '系统设置', icon: 'Setting', children: [
      { index: '/system/pdf-print-settings', title: '打印模板', icon: 'Printer' },
      // { index: '/system/params', title: '参数设置', icon: 'Tools' },
      // { index: '/system/dict', title: '字典管理', icon: 'Collection' },
      { index: '/system/area', title: '行政区划', icon: 'MapLocation' }
    ]},
    { index: 'monitor', title: '系统监控', icon: 'Monitor', children: [
      { index: '/system/logs', title: '访问日志', icon: 'Document' },
      { index: '/system/online', title: '在线用户', icon: 'Connection' }
    ]}
  ],
 customer: [
    { index: 'info', title: '客户档案', icon: 'UserFilled', children: [
      { index: '/customer/type', title: '客户类型', icon: 'Collection' },
      { index: '/customer/new', title: '新开拓客户', icon: 'UserFilled' },
      { index: '/customer/info', title: '客户资料', icon: 'Tickets' },
      { index: '/customer/public', title: '公海客户', icon: 'Share' }
    ]},
    { index: 'region', title: '区域管理', icon: 'Location', children: [
      { index: '/customer/region', title: '区域管理', icon: 'MapLocation' }
    ]},
    { index: 'finance', title: '客户财务', icon: 'Money', children: [
      { index: '/customer/finance/credit', title: '客户授信余额表', icon: 'CreditCard' },
      { index: '/customer/finance/prepay', title: '预付款余额表', icon: 'Wallet' },
      { index: '/customer/finance/gift', title: '赠送金额余额表', icon: 'Present' },
      { index: '/customer/finance/balance', title: '客户余额表', icon: 'Coin' }
    ]},
    { index: 'report', title: '报表与任务', icon: 'DataAnalysis', children: [
      // { index: '/customer/report/sales', title: '客户月度销售表', icon: 'TrendCharts' },
      { index: '/customer/task/visit', title: '拜访任务单', icon: 'Calendar' }
    ]}
  ],
  product: [
    { index: '/product/category', title: '产品类别', icon: 'Menu' },
    { index: '/product/unit', title: '计量单位', icon: 'Menu' },
    { index: '/product/info', title: '产品资料', icon: 'Document' },
    { index: '/product/combined', title: '组合产品资料', icon: 'Files' },
    { index: '/product/external-item-no', title: '外部品号', icon: 'PriceTag' },
    { index: '/product/doc-split', title: '产品文档拆分', icon: 'Scissor' },
    { index: '/product/tianxin-sync', title: '天心产品同步', icon: 'Refresh' },
    // { index: '/product/track', title: '产品跟踪', icon: 'Search' },
    { index: '/product/unsold', title: '滞销产品表', icon: 'TrendCharts' }
  ],
  warehouse: [
    { index: 'location', title: '库位管理', icon: 'OfficeBuilding', children: [
      { index: '/warehouse/location', title: '库位管理', icon: 'Grid' },
      { index: '/warehouse/shelf', title: '放货货位', icon: 'Box' },
      { index: '/warehouse/plastic', title: '塑料盒管理', icon: 'GoodsFilled' },
      { index: '/warehouse/consolidation-spot', title: '集散位管理', icon: 'Location' },
      { index: '/warehouse/product-position-binding', title: '位置管理', icon: 'Connection' }
    ]},
    { index: 'stock', title: '库存管理', icon: 'DataBoard', children: [
      { index: '/warehouse/stock', title: '产品库存', icon: 'View' },
      { index: '/warehouse/merge-package', title: '合包管理', icon: 'Box' },
    //   { index: '/warehouse/stock-check', title: '库存盘点', icon: 'Finished' },
    //   { index: '/warehouse/stock-location', title: '库位库存表', icon: 'List' }
    // ]},
    ]},
    { index: 'printer', title: '打印管理', icon: 'Printer', children: [
      // { index: '/warehouse/printer', title: '打印机', icon: 'Printer' },
      { index: '/warehouse/print-task', title: '打印任务', icon: 'Printer' },
      { index: '/warehouse/printer-model', title: '打印机型号', icon: 'Cpu' }
    ]}
  ],
  purchase: [
    { index: 'supplier', title: '供应商管理', icon: 'User', children: [
      { index: '/purchase/supplier-type', title: '供应商类型', icon: 'Collection' },
      { index: '/purchase/supplier', title: '供应商档案', icon: 'Tickets' },
      { index: '/purchase/supplier/credit', title: '供应商授信', icon: 'CreditCard' },
      { index: '/purchase/supplier/prepayment', title: '供应商预存款与预付款', icon: 'Wallet' },
      { index: '/purchase/supplier/gift', title: '供应商赠送金额', icon: 'Present' },
      { index: '/purchase/report/supplier-balance', title: '供应商余额表', icon: 'Coin' }
    ]},
    { index: 'order', title: '采购单据', icon: 'Document', children: [
      { index: '/purchase/order', title: '采购订单', icon: 'DocumentAdd' },
      { index: '/purchase/inbound', title: '采购入库单', icon: 'Download' },
      { index: '/purchase/return', title: '采购退货单', icon: 'RefreshLeft' },
      // 贸易同步设置（2026-11-18 补建，Q6 双入口）：与销售组同一页面；
      // 两个 settings 码任一即完整能力（REQUIRE_NOT_PURCHASE_SALES + REQUIRE_TRADE_ERP_SYNC，
      // 仅天心租户可见），任一侧授权者两组入口均可见
      { index: '/trade/sync-settings', title: '贸易同步设置', icon: 'Setting' }
    ]},
    { index: 'report', title: '采购报表', icon: 'DataAnalysis', children: [
      { index: '/purchase/report/return-summary', title: '采购退货汇总表', icon: 'TrendCharts' },
      { index: '/purchase/report/inbound-detail', title: '采购入库单明细', icon: 'List' }
    ]}
  ],
  sales: [
    { index: 'order', title: '销售单据', icon: 'Document', children: [
      { index: '/sales/order', title: '销售订单', icon: 'DocumentAdd' },
      { index: '/trade/outbound-order', title: '出库单', icon: 'Box' },
      { index: '/sales/customer-order', title: '客户订货单', icon: 'Tickets' },
      { index: '/sales/return', title: '销售退货单', icon: 'RefreshLeft' },
      // 贸易同步设置（Q6 双入口）：与采购组同一页面，见采购单据组注释
      { index: '/trade/sync-settings', title: '贸易同步设置', icon: 'Setting' }
      // { index: '/sales/after-sales', title: '售后服务', icon: 'Service' }
    ]},
    { index: 'reconciliation', title: '对账管理', icon: 'Coin', children: [
      { index: '/sales/reconciliation', title: '对账单管理', icon: 'Tickets' }
    ]},
    { index: 'report', title: '销售报表', icon: 'DataAnalysis', children: [
      { index: '/sales/report/product-summary', title: '产品销售汇总表', icon: 'Goods' },
      { index: '/sales/report/customer-summary', title: '客户销售汇总表', icon: 'User' },
      // { index: '/sales/report/city-summary', title: '城市销售汇总表', icon: 'MapLocation' },
      { index: '/sales/report/order-detail', title: '销售订单明细表', icon: 'List' },
      // { index: '/sales/report/receipt-detail', title: '订单收款明细表', icon: 'Money' },
      // { index: '/sales/report/undelivered', title: '未发货明细表', icon: 'Van' },
      // { index: '/sales/report/frozen-stock', title: '冻结库存明细表', icon: 'Lock' },
      // { index: '/sales/report/return-summary', title: '销售退货汇总表', icon: 'TrendCharts' },
      { index: '/sales/report/customer-order-detail', title: '客户订货明细表', icon: 'Tickets' }
    ]}
  ],
  // 注意：**不存在独立的「贸易数据」导航**。天心侧四单据（进货单/进货退回单/销货单/销货退回单）
  // 不新建业务模块，而是在天心模式下由「采购管理」「销售管理」下的
  // 采购订单 / 采购退货单 / 销售订单 / 销售退货单 四个页面**就地切换**数据源
  // （见 config/tradeDocConfig.ts 的 TRADE_SHARED_PAGES 与 4 个页面的 TradeBillList）。
  production: [
    { index: '/production/overview', title: '生产概览', icon: 'DataBoard' },
    { index: '/production/unbound-products', title: '未绑品号清单', icon: 'Warning' },
    { index: 'bills', title: '生产单据', icon: 'Document', children: [
      { index: '/production/finished-goods-stockin', title: '成品缴库单', icon: 'Document' },
      { index: '/production/production-picking', title: '生产领料单', icon: 'Document' },
      { index: '/production/production-return', title: '生产退料单', icon: 'Document' },
      { index: '/production/production-supplement', title: '生产补料单', icon: 'Document' },
      { index: '/production/non-production-picking', title: '非生产领料单', icon: 'Document' },
      { index: '/production/non-production-return', title: '非生产退料单', icon: 'Document' },
      { index: '/production/outsourcing-picking', title: '托工领料单', icon: 'Document' },
      { index: '/production/outsourcing-return', title: '托工退料单', icon: 'Document' },
      { index: '/production/outsourcing-supplement', title: '托工补料单', icon: 'Document' },
      { index: '/production/outsourcing-receipt', title: '托外加工缴回单', icon: 'Document' },
      { index: '/production/material-cutting', title: '物料切割单', icon: 'Document' },
      { index: '/production/outsourcing-chargeback', title: '托工退回单', icon: 'Document' },
      { index: '/production/sales-return', title: '销售退回单', icon: 'Document' }
    ]},
    {
      index: 'native-production-bills', title: '本地生产单据', icon: 'Document',
      children: NATIVE_BILL_PAGES.map(({ docKey, title }) => ({ index: nativeBillPath(docKey), title, icon: 'Document' })),
    },
    // 其他入库直属生产管理；仍按独立的 perm_other_inbound_view/manage 权限显示。
    { index: '/other-inbound', title: '其他入库单', icon: 'Download' },
    // 设置页读门槛为 manage；不依赖生产模块的权限或开通状态。
    { index: '/other-inbound/sync-settings', title: '其他入库同步设置', icon: 'Setting' }
  ],
  // 借出借入（天心，2026-10-30 全新模块）：独立顶级导航。
  // 可见性由 perm_borrow_view/manage 的 REQUIRE_BORROW_ERP_SYNC 标注驱动——未开通 BORROW
  // 行的租户在权限树里整族不可见，前端菜单/守卫自动整组隐藏，无需额外模式 store。
  borrow: [
    { index: 'bills', title: '借出借入单据', icon: 'Document', children: [
      { index: '/borrow/in-order', title: '借入单', icon: 'Download' },
      { index: '/borrow/in-return', title: '借入还出单', icon: 'RefreshLeft' },
      { index: '/borrow/out-order', title: '借出单', icon: 'Upload' },
      { index: '/borrow/out-return', title: '借出还入单', icon: 'RefreshRight' }
    ]},
    { index: '/borrow/sync-settings', title: '借出借入同步设置', icon: 'Setting' }
  ],
  delivery: [
    { index: 'task', title: '配送运营', icon: 'Van', children: [
      { index: '/delivery/task', title: '配送任务', icon: 'Promotion' },
      { index: '/delivery/logistics', title: '物流单号管理', icon: 'DocumentCopy' },
      // { index: '/delivery/pickup', title: '提货记录', icon: 'Box' }
    ]},
    { index: 'vehicle', title: '车辆与人员', icon: 'Truck', children: [
      { index: '/delivery/driver', title: '司机档案', icon: 'User' },
      { index: '/delivery/vehicle', title: '车辆管理', icon: 'Van' },
      { index: '/delivery/company', title: '物流公司', icon: 'OfficeBuilding' },
      // { index: '/delivery/vehicle-checkin', title: '车辆打卡', icon: 'Finished' },
      // { index: '/delivery/vehicle-fuel', title: '车辆加油', icon: 'Opportunity' }
    ]}
  ],
  finance: [
    { index: 'base', title: '基础设置', icon: 'Setting', children: [
      { index: '/finance/subject', title: '科目管理', icon: 'Collection' },
      { index: '/finance/bank-account', title: '银行账户', icon: 'CreditCard' }
    ]},
    { index: 'payment', title: '收支管理', icon: 'Money', children: [
      { index: '/finance/transfer', title: '收款单', icon: 'Download' },
      { index: '/finance/gift', title: '月结收款单', icon: 'Calendar' },
      { index: '/finance/precollection', title: '预收款单', icon: 'Present' },
      { index: '/finance/other-receipt', title: '其他收款', icon: 'Wallet' }
    ]},
    { index: 'paymentOrder', title: '付款管理', icon: 'Coin', children: [
      { index: '/finance/payment-order', title: '付款单', icon: 'Upload' },
      { index: '/finance/monthly-payment', title: '月结付款单', icon: 'Calendar' },
      { index: '/finance/prepayment', title: '预付款单', icon: 'Wallet' },
      { index: '/finance/other-payment', title: '其他付款', icon: 'Money' }
    ]},
    // { index: 'report', title: '财务报表', icon: 'DataAnalysis', children: [
    //   { index: '/finance/report/bank-balance', title: '银行余额表', icon: 'Coin' },
    //   { index: '/finance/report/bank-detail', title: '银行明细表', icon: 'List' },
    //   { index: '/finance/report/expense-detail', title: '费用明细表', icon: 'TrendCharts' }
    // ]}
  ],
  monitor: [
    { index: 'sales', title: '销售监控', icon: 'TrendCharts', children: [
      { index: '/monitor/discount', title: '开单折扣', icon: 'Discount' },
      { index: '/monitor/sales-daily', title: '销售日报', icon: 'Calendar' },
      { index: '/monitor/sales-performance', title: '销售业绩', icon: 'Trophy' }
    ]},
    { index: 'workload', title: '工作量统计', icon: 'DataBoard', children: [
      { index: '/monitor/warehouse-workload', title: '库房工作量统计表', icon: 'DataLine' },
      { index: '/monitor/cs-workload', title: '客服工作量统计', icon: 'Headset' }
    ]},
    { index: 'analysis', title: '分析报表', icon: 'DataAnalysis', children: [
      { index: '/monitor/category-sales', title: '产品类别销售统计表', icon: 'PieChart' },
      { index: '/monitor/customer-analysis', title: '客户销售分析', icon: 'UserFilled' }
    ]}
  ]
}

const currentSideMenu = computed(() => visibleSideMenu.value)

function handleTopNavClick(key: string) {
  // 防御：无权限（被过滤掉）或模块形态不符（如 NATIVE 租户的借出借入）的一级导航不可进入
  if (!isNavModeAllowed(key)) return
  const menu = filterMenuItemsByPermission(sideMenuMap[key] || [])
  if (!menu.length) return
  activeTopNav.value = key
  if (menu[0].children && menu[0].children.length > 0) {
    activeMenu.value = menu[0].children[0].index
  }
  // 切换业务内容时，若侧边栏处于收起态则自动展开：
  // 顶部导航只切「业务域」，真正的页面入口在侧边栏。侧边栏收起时用户只看到
  // 顶部高亮变化，会误以为「点了没反应」/「只有一个导航可交互」。
  // 走 expandSidebarForSession 而非 toggleSidebar —— 不写 localStorage，
  // 避免静默覆盖用户手动设置的收起偏好（刷新/重登后仍尊重原设置）。
  expandSidebarForSession()
}

function goToLanding() {
  router.push('/')
}

async function handleAgentFinanceSectionNavigation(event: Event) {
  const detail = (event as CustomEvent<FinanceSectionNavigationRequestDetail>).detail
  if (!detail?.requestId) return

  handleTopNavClick('finance')
  await nextTick()

  const ok = activeTopNav.value === 'finance'
  const result: FinanceSectionNavigationResultDetail = {
    requestId: detail.requestId,
    ok,
    message: ok ? '已定位到财务管理' : '财务管理定位失败',
  }
  window.dispatchEvent(
    new CustomEvent(FINANCE_SECTION_NAVIGATION_RESULT, { detail: result }),
  )
}

onMounted(() => {
  void refreshSimpleMode()
  window.addEventListener('focus', refreshMenuMode)
  document.addEventListener('visibilitychange', refreshMenuMode)
  window.addEventListener(
    FINANCE_SECTION_NAVIGATION_REQUEST,
    handleAgentFinanceSectionNavigation,
  )
  // 硬刷新直达子路由时 fullPath watch 不触发，首屏页面也要登记缓存名单
  registerCachedPage()
})

onBeforeUnmount(() => {
  window.removeEventListener('focus', refreshMenuMode)
  document.removeEventListener('visibilitychange', refreshMenuMode)
  window.removeEventListener(
    FINANCE_SECTION_NAVIGATION_REQUEST,
    handleAgentFinanceSectionNavigation,
  )
})

function handleMenuSelect(index: string) {
  const title = findMenuTitle(index)
  openPageAsTab(index, title)
  if (sidebarAuto.value && window.matchMedia('(hover: none)').matches) hideSidebar()
}

/**
 * 一级导航的遍历顺序（**与贸易模式无关**）。
 *
 * 历史说明：早期版本在天心模式下会把 purchase / sales 两个一级导航整体过滤掉，
 * 因为当时天心单据（进货单等）被放在独立的「贸易数据」导航下。
 * 现已改为「复用现有采购/销售页面就地切换数据源」（见 tradeDocConfig.TRADE_SHARED_PAGES），
 * 天心单据正是挂在采购管理 / 销售管理之下，**故不可再过滤**，否则入口全部消失。
 */
function navEntriesForCurrentMode(): Array<[string, MenuItem[]]> {
  return Object.entries(sideMenuMap)
}

function findMenuTitle(path: string): string {
  for (const [, menus] of navEntriesForCurrentMode()) {
    for (const item of menus) {
      if (item.children) {
        const child = item.children.find(c => c.index === path)
        if (child) return child.title
      } else if (item.index === path) {
        return item.title
      }
    }
  }
  return ''
}

/** 生成标签页标题：/common/add 复用路由按 type+mode 动态区分「新增/编辑/详情 + 业务名」 */
function resolveTabTitle(r: typeof route): string {
  // 天心贸易模式：共享 WMS 采购/销售页面就地渲染天心数据，标签按天心单据名显示
  const sharedPage = tradeModeStore.isTianxin ? TRADE_SHARED_PAGES[r.path] : undefined
  if (sharedPage) return sharedPage.title
  if (r.path === '/common/add') {
    const type = r.query.type as string | undefined
    const cfg = type ? getSceneConfig(type) : undefined
    if (cfg) {
      const isEdit = r.query.mode === 'edit'
      const isReadonly = r.query.readonly === '1'
      if (isReadonly && cfg.detailTitle) return cfg.detailTitle
      return isEdit ? (cfg.editTitle || cfg.title) : cfg.title
    }
  }
  return (r.meta.title as string) || findMenuTitle(r.path) || r.path
}

function openPageAsTab(path: string, title: string) {
  tabStore.addTab(path, title)
  router.push(path)
}

function handleTabClick(path: string) {
  tabStore.setActiveTab(path)
  router.push(path)
}

async function handleCloseTab(path: string) {
  // 关闭的是当前正在显示的新增/编辑页（/common/add）时，先回到列表页再关标签，
  // 避免 URL 仍停留在 /common/add?type=xxx 导致 AddTemplate 查不到表单配置
  const isAddPage = path === '/common/add' || path.startsWith('/common/add?')
  if (isAddPage) {
    const fallback = tabStore.tabs.filter(t => t.path !== path).slice(-1)[0]?.path || '/dashboard'
    // 必须先导航、后 closeTab（内含缓存作废）：若先作废，组件 key 立即变化而路由
    // 仍在 /common/add，会触发 AddTemplate 瞬态重挂载，其异步 onMounted 在路由
    // 切走后读不到表单配置而报「Cannot read properties of undefined (reading 'type')」
    if (route.fullPath === path || route.path === '/common/add') {
      await router.push(fallback)
    } else if (tabStore.activeTab !== path) {
      await router.push(tabStore.activeTab)
    }
    tabStore.closeTab(path)
    return
  }
  tabStore.closeTab(path)
  if (tabStore.activeTab !== path) {
    router.push(tabStore.activeTab)
  }
}

function handleTabCommand(command: string) {
  if (command === 'closeOther') tabStore.closeOtherTabs(route.fullPath)
  else if (command === 'closeAll') {
    tabStore.closeAllTabs()
    router.push('/dashboard')
  }
}

function handleUserCommand(command: string) {
  if (command === 'logout') {
    // 清当前活动会话（utils/session.ts）：WMS 员工的槽与活动镜像，
    // 独立账号的会话在另一个槽，不受影响。
    const kind = activeKind()
    if (kind) clearSession(kind)
    userStore.clearAvatar()
    // 清空权限状态与 sessionStorage 缓存，避免切换账号后残留上一个账号的权限
    permissionStore.reset()
    // 清空贸易模式缓存，避免切换账号后残留上一个租户的 TIANXIN/NATIVE 状态
    tradeModeStore.reset()
    // 清空借出借入模式缓存（与贸易判据独立，必须单独重置）
    borrowModeStore.reset()
    router.push('/login')
  } else if (command === 'profile') {
    tabStore.addTab('/profile', '个人中心')
    router.push('/profile')
  } else if (command === 'password') {
    tabStore.addTab('/profile/change-password', '修改密码')
    router.push('/profile/change-password')
  }
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen()
  } else {
    document.exitFullscreen()
  }
}

watch(() => route.fullPath, () => {
  const path = route.path
  // 用 fullPath 作为标签唯一标识：普通页面 fullPath === path；复用路由 /common/add
  // 的 fullPath 含 type/id/mode，可区分不同业务与新增/编辑/详情，避免多个业务抢占同一个标签。
  // addTab 幂等：已存在同 key 时刷新标题（「新增 xx」→「编辑 xx」），并切为当前标签。
  tabStore.addTab(route.fullPath, resolveTabTitle(route))
  // 业务页面进入即登记 keep-alive 缓存（排除名单见 registerCachedPage）
  registerCachedPage()
  // 切换路由时清掉上一个页面的错误态，避免错误页残留影响后续页面
  pageError.value = null
  const parentRouteName = getAgentNavigationParentRouteName(
    typeof route.name === 'string' ? route.name : '',
    route.query,
  )
  const menuPath = typeof route.meta.parentMenuPath === 'string' ? route.meta.parentMenuPath : parentRouteName
    ? router.resolve({ name: parentRouteName }).path
    : path
  for (const [key, menus] of navEntriesForCurrentMode()) {
    for (const item of menus) {
      if (item.children) {
        const child = item.children.find(c => c.index === menuPath)
        if (child) {
          activeTopNav.value = key
          activeMenu.value = menuPath
          return
        }
      } else if (item.index === menuPath) {
        activeTopNav.value = key
        activeMenu.value = menuPath
        return
      }
    }
  }
})
</script>

<style scoped>
.layout-container { height: 100vh; display: flex; flex-direction: column; }

/* ═══════════════════════════════
   Topbar
   ═══════════════════════════════ */
.topbar {
  height: 56px;
  background: var(--bg-white);
  box-shadow: none;
  border-bottom: 1px solid var(--border-color);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  flex-shrink: 0;
  position: relative;
  z-index: 10;
}

.topbar-left { display: flex; align-items: center; gap: 20px; min-width: 0; }

/* Brand */
.brand-block { display: flex; align-items: center; gap: 8px; flex-shrink: 0; cursor: pointer; transition: opacity var(--transition-fast); }
.brand-block:hover { opacity: 0.8; }
.brand-mark { width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; }
.brand-mark svg { width: 100%; height: 100%; display: block; }
.brand-mark-image { width: 100%; height: 100%; object-fit: contain; display: block; }
.brand-copy { display: flex; flex-direction: column; justify-content: center; min-width: 0; }
.brand-title {
  font-size: 18px;
  font-weight: 700;
  line-height: 1;
  color: var(--text-primary);
  letter-spacing: 0.3px;
  white-space: nowrap;
}
.brand-title-cn { color: var(--text-primary); }
.brand-title-cn-dark { color: var(--text-primary); }
.brand-subtitle {
  margin-top: 3px;
  font-size: 11px;
  line-height: 1;
  color: var(--text-tertiary);
  white-space: nowrap;
  letter-spacing: 0.3px;
}
.brand-subtitle-dark { color: var(--text-tertiary); }

/* Top Nav */
.top-nav { display: flex; gap: 2px; }
.nav-item {
  padding: 6px 14px;
  cursor: pointer;
  font-size: 17px;
  font-weight: 500;
  color: var(--text-secondary);
  border-radius: var(--radius-xs);
  transition: color var(--transition-fast), background var(--transition-fast);
  white-space: nowrap;
}
.nav-item:hover { color: var(--text-primary); background: var(--bg-hover); }
.nav-item.active {
  color: var(--primary);
  background: var(--primary-bg);
}

/* Topbar Right */
.topbar-right { display: flex; align-items: center; gap: 12px; }
.topbar-icon {
  cursor: pointer;
  color: var(--text-secondary);
  transition: color var(--transition-fast);
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-xs);
  transition: all var(--transition-fast);
}
.topbar-icon:hover { color: var(--primary); background: var(--bg-hover); }
:deep(.topbar-badge .el-badge__content) {
  background-color: var(--primary) !important;
  border: none;
}

.user-avatar {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  transition: background var(--transition-fast);
}
.user-avatar:hover { background: var(--bg-hover); }
.user-name { font-size: 14px; font-weight: 500; color: var(--text-primary); }

/* ═══════════════════════════════
   Body
   ═══════════════════════════════ */
.body-container { flex: 1; overflow: hidden; position: relative; }

/* ═══════════════════════════════
   Sidebar
   ═══════════════════════════════ */
.sidebar-shell {
  display: flex;
  flex-shrink: 0;
  overflow: hidden;
  transition: width 0.22s ease;
}
.sidebar-shell-auto {
  position: absolute;
  inset: 0 auto 0 0;
  z-index: 110;
  overflow: visible;
  transition: none;
}
.sidebar-shell-collapsed { pointer-events: none; }

.aside {
  background: var(--bg-white);
  border-right: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  overflow-y: hidden;
  overflow-x: hidden;
  flex-shrink: 0;
}

.aside-collapsed {
  border-right: none;
}

.aside-auto {
  position: absolute;
  inset: 0 auto 0 0;
  z-index: 110;
  box-shadow: var(--shadow-md);
  transform: translate3d(0, 0, 0);
  visibility: visible;
  will-change: transform;
  transition: transform 0.36s cubic-bezier(0.4, 0, 0.2, 1), visibility 0s;
}
.aside-auto.aside-collapsed {
  transform: translate3d(-100%, 0, 0);
  visibility: hidden;
  pointer-events: none;
  /* 完整滑出屏幕后再隐藏，避免收起动画被可见性切换截断。 */
  transition: transform 0.36s cubic-bezier(0.4, 0, 0.2, 1), visibility 0s 0.36s;
}
.sidebar-edge-trigger {
  position: absolute;
  inset: 0 auto 0 0;
  width: 8px;
  z-index: 101;
}

/* 侧边栏底部的"收起"文字按钮 */
.sidebar-footer {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px;
  border-top: 1px solid var(--border-light);
  flex-shrink: 0;
}
.sidebar-settings-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  flex-shrink: 0;
  border: none;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--text-tertiary);
  cursor: pointer;
}
.sidebar-settings-btn:hover,
.sidebar-settings-btn[aria-expanded="true"] {
  background: var(--bg-hover);
  color: var(--text-primary);
}
:deep(.sidebar-settings-popover) {
  padding: 6px;
  background: var(--bg-white);
  border-color: var(--border-color);
  box-shadow: var(--shadow-md);
}
.sidebar-mode-title {
  padding: 5px 8px 7px;
  font-size: 12px;
  color: var(--text-tertiary);
}
.sidebar-mode-menu button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  padding: 9px 8px;
  border: none;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.sidebar-mode-menu button:hover { background: var(--bg-hover); }
.sidebar-mode-menu button[aria-pressed="true"] {
  background: var(--primary-bg);
  color: var(--primary);
}
.sidebar-mode-menu strong { display: block; font-size: 13px; font-weight: 500; }
.sidebar-mode-menu small { display: block; margin-top: 3px; font-size: 11px; color: var(--text-tertiary); }
.sidebar-mode-menu button:focus-visible,
.sidebar-settings-btn:focus-visible,
.sidebar-collapse-text-btn:focus-visible,
.sidebar-collapse-float:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}
.sidebar-collapse-text-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex: 1;
  padding: 8px 0;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-secondary);
  font-size: 14px;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.sidebar-collapse-text-btn:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

/* 折叠后的浮动展开按钮（带文字） */
.sidebar-collapse-float {
  position: absolute;
  bottom: 20px;
  left: 4px;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 16px;
  border: 1px solid var(--border-color);
  background: var(--bg-white);
  box-shadow: var(--shadow-sm);
  cursor: pointer;
  z-index: 100;
  color: var(--text-secondary);
  font-size: 14px;
  transition: background 0.15s, box-shadow 0.15s, color 0.15s;
}
.sidebar-collapse-float:hover {
  background: var(--primary-bg);
  border-color: var(--primary);
  color: var(--primary);
  box-shadow: var(--shadow-md);
}

/* User card in sidebar */
.user-card {
  padding: 8px;
  display: flex;
  align-items: center;
  gap: 10px;
  border-bottom: 1px solid var(--border-light);
}
.user-info { flex: 1; min-width: 0; }
.user-name-text {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.user-status {
  font-size: 11px;
  color: var(--success);
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
}
.status-dot {
  width: 5px; height: 5px;
  background: var(--success);
  border-radius: 50%;
  animation: pulse 2.5s ease-in-out infinite;
}

/* Menu */
.side-menu { border-right: none; flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; }

:deep(.el-menu) { border-right: none; background: transparent !important; }

/* 长标题（如「供应商预存款与预付款」）在 230px 侧栏里会换行：
   全局 .el-menu-item 是固定 height/line-height 40px，两行文字会溢出盒子、
   与上下项挤在一起。这里改为按内容自适应高度，并保留与其他项一致的上下内边距。 */
:deep(.side-menu .el-menu-item) {
  height: auto !important;
  min-height: 40px;
  line-height: 1.4 !important;
  padding-top: 8px;
  padding-bottom: 8px;
  align-items: center;
}

:deep(.el-menu-item),
:deep(.el-sub-menu__title) {
  color: var(--text-secondary) !important;
  transition: color var(--transition-fast), background var(--transition-fast);
  position: relative;
  font-size: 17px;
}

:deep(.el-menu-item:hover),
:deep(.el-sub-menu__title:hover) {
  color: var(--text-primary) !important;
  background-color: var(--bg-hover) !important;
}

:deep(.el-menu-item.is-active) {
  color: var(--primary) !important;
  background-color: var(--primary-bg) !important;
  font-weight: 500;
}

/* Active left accent bar */
:deep(.el-menu-item.is-active::before) {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 56%;
  background: var(--primary);
  border-radius: 0 3px 3px 0;
}

:deep(.el-sub-menu.is-active > .el-sub-menu__title) {
  color: var(--primary) !important;
}

:deep(.el-sub-menu .el-menu) {
  background-color: var(--bg-page) !important;
}

:deep(.el-menu--popup) {
  border-radius: var(--radius-sm) !important;
  border: 1px solid var(--border-color) !important;
  box-shadow: var(--shadow-md) !important;
  padding: 6px !important;
  background: var(--bg-white) !important;
}

:deep(.el-menu--popup .el-menu-item) { color: var(--text-secondary) !important; }
:deep(.el-menu--popup .el-menu-item:hover) {
  color: var(--primary) !important;
  background-color: var(--bg-hover) !important;
}
:deep(.el-menu--popup .el-menu-item.is-active) {
  color: var(--primary) !important;
  background-color: var(--primary-bg) !important;
}

:deep(.el-sub-menu__title .el-sub-menu__icon-arrow) {
  color: var(--text-tertiary);
  transition: color var(--transition-fast);
}
:deep(.el-sub-menu__title:hover .el-sub-menu__icon-arrow) {
  color: var(--text-secondary);
}

:deep(.el-menu-item .el-icon),
:deep(.el-sub-menu__title .el-icon) { color: inherit; }

.side-menu::-webkit-scrollbar { width: 4px; }
.side-menu::-webkit-scrollbar-track { background: transparent; }
.side-menu::-webkit-scrollbar-thumb { background: var(--border-color); border-radius: 2px; }
.side-menu::-webkit-scrollbar-thumb:hover { background: var(--text-tertiary); }

@media (prefers-reduced-motion: reduce) {
  .sidebar-shell, .aside-auto, .aside-auto.aside-collapsed { transition: none; }
}

/* ═══════════════════════════════
   Content Area
   ═══════════════════════════════ */
.content-container { display: flex; flex-direction: column; overflow: hidden; }

/* Tab Bar */
.tab-bar {
  height: 38px;
  background: var(--bg-white);
  border-bottom: 1px solid var(--border-color);
  display: flex;
  align-items: center;
  padding: 0 8px;
  flex-shrink: 0;
  gap: 4px;
}
.tab-list {
  flex: 1;
  display: flex;
  overflow-x: auto;
  gap: 2px;
}
.tab-list::-webkit-scrollbar { height: 0; }

.tab-item {
  padding: 6px 14px;
  font-size: 15px;
  cursor: pointer;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-secondary);
  border-radius: var(--radius-xs);
  transition: color var(--transition-fast), background var(--transition-fast),
    max-width 0.45s ease, min-width 0.45s ease;
  flex-shrink: 0;
  /* 正常态短标签最小 100px：标题靠左、关闭符号贴右缘 */
  min-width: 100px;
  /* 正常态宽度上限（超长标题省略号截断）；悬停时 min/max 收拢到 120px 实现等宽。
     宽度动画走 min/max-width 是因为其两端均为定值可插值，而 flex-basis 的
     auto↔定值无法插值（直接过渡会瞬跳） */
  max-width: 220px;
}
.tab-item:hover { color: var(--text-primary); background: var(--bg-hover); }

/* 标题占满剩余空间 → 关闭符号始终贴住标签右缘（而非跟在文字后面）；
   flex-basis 保持 auto 而非 0，长标题标签仍按内容自适应撑宽（超上限时省略号） */
.tab-item > span {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tab-item.active {
  color: var(--primary);
  background: var(--primary-bg);
  font-weight: 500;
}

/* 鼠标移入标签栏 → 所有标签宽度收拢到 120px：连续删除时右侧标签滑入被删标签的
   位置，宽度不变 → 关闭符号与鼠标位置始终重合，无需移动鼠标即可一路删到底。
   短标签经 min-width 100→120 平滑展开，长标签经 max-width 平滑收窄，共同汇聚到
   120px 网格；移出后各自平滑回到正常态（短 100 / 长内容自适应，上限 220px）。
   若用等分（flex: 1 1 0）代替固定宽，删除后剩余标签会重新等分变宽，关闭符号位置
   漂移导致错位。标签总宽超出容器时走 .tab-list 横向滚动（从最左标签连删时列表
   向左收缩，无需滚动）。 */
.tab-bar:hover .tab-item {
  min-width: 120px;
  max-width: 120px;
}

.tab-close {
  font-size: 13px;
  border-radius: 3px;
  padding: 1px;
  color: var(--text-tertiary);
  transition: color var(--transition-fast), background var(--transition-fast);
  /* 等宽模式下标签会被压到很窄，关闭按钮不参与收缩，保证始终可点 */
  flex-shrink: 0;
}
.tab-close:hover { color: var(--primary); background: var(--primary-lighter); }

.tab-actions-btn {
  color: var(--text-tertiary) !important;
  padding: 4px 6px !important;
  border-radius: var(--radius-xs) !important;
}
.tab-actions-btn:hover { color: var(--text-secondary) !important; background: var(--bg-hover) !important; }

/* Main Content */
.main-content {
  background: var(--bg-page);
  padding: var(--space-main);
  overflow-y: auto;
  flex: 1;
}

/* Page error */
.page-error {
  padding: 60px 0;
}

@media (max-width: 1440px) {
  .brand-subtitle { display: none; }
  .topbar-left { gap: 14px; }
  .nav-item { padding: 6px 10px; }
}

/* ≤1280：导航更紧凑 */
@media (max-width: 1280px) {
  .topbar { padding: 0 14px; }
  .nav-item { padding: 5px 8px; font-size: 15px; }
  .brand-title { font-size: 16px; }
}

/* ≤960：顶部导航横向滚动，避免溢出 */
@media (max-width: 960px) {
  .top-nav {
    overflow-x: auto;
    scrollbar-width: none;
  }
  .top-nav::-webkit-scrollbar { display: none; }
  .nav-item { flex-shrink: 0; }
  .user-name { display: none; }
}

/* ≤768：顶部栏精简 */
@media (max-width: 768px) {
  .topbar { padding: 0 10px; height: 50px; }
  .topbar-left { gap: 8px; }
  .brand-copy { display: none; }
  .topbar-icon { width: 28px; height: 28px; }
  .nav-item { padding: 4px 6px; font-size: 14px; }
  .main-content { padding: 6px; }
}
/* 长菜单名称在窄侧栏中换行，菜单项随文字高度扩展。 */
.aside :deep(.el-menu-item) {
  height: auto;
  min-height: 44px;
  padding-top: 8px;
  padding-bottom: 8px;
  line-height: 1.4;
  white-space: normal;
  overflow-wrap: anywhere;
}
.aside :deep(.el-menu-item > span) {
  flex: 1 1 0;
  min-width: 0;
  line-height: 1.4;
  white-space: normal !important;
  overflow: visible;
  overflow-wrap: anywhere;
  text-overflow: clip;
}
</style>
