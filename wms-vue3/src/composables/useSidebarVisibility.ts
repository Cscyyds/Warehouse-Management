import { computed, onScopeDispose, ref, watch, type Ref } from 'vue'

export type SidebarMode = 'manual' | 'auto'

/** 手动折叠偏好与自动模式的临时显隐分开，避免悬停覆盖用户设置。 */
export function useSidebarVisibility(isMobile: Ref<boolean>, isTabletDown: Ref<boolean>) {
  function readPreference(key: string) {
    try { return localStorage.getItem(key) } catch { return null }
  }
  function savePreference(key: string, value: string) {
    try { localStorage.setItem(key, value) } catch { /* 存储不可用时仍允许本次会话操作。 */ }
  }

  const mode = ref<SidebarMode>(readPreference('sidebar_mode') === 'auto' ? 'auto' : 'manual')
  const manualPreference = readPreference('sidebar_collapsed')
  const manualCollapsed = ref(manualPreference === '1' || (manualPreference === null && isTabletDown.value))
  const autoOpen = ref(false)
  const pointerInside = ref(false)
  const keyboardInside = ref(false)
  const isAuto = computed(() => mode.value === 'auto')
  const collapsed = computed(() => isAuto.value ? !autoOpen.value : manualCollapsed.value)
  let hideTimer: ReturnType<typeof setTimeout> | undefined

  function cancelHide() {
    clearTimeout(hideTimer)
    hideTimer = undefined
  }

  function scheduleHide(delay = 300) {
    cancelHide()
    if (!isAuto.value || pointerInside.value || keyboardInside.value) return
    hideTimer = setTimeout(() => {
      if (!pointerInside.value && !keyboardInside.value) autoOpen.value = false
      hideTimer = undefined
    }, delay)
  }

  function show() {
    cancelHide()
    if (isAuto.value) autoOpen.value = true
  }

  function hide() {
    cancelHide()
    autoOpen.value = false
  }

  function setMode(value: SidebarMode) {
    if (value === mode.value) return
    cancelHide()
    mode.value = value
    // 切换时保留当前可操作的面板，离开后再隐藏。
    autoOpen.value = value === 'auto'
    savePreference('sidebar_mode', value)
    if (value === 'auto' && !pointerInside.value && !keyboardInside.value) scheduleHide()
  }

  function toggle() {
    if (isAuto.value) {
      if (autoOpen.value) hide()
      else show()
      return
    }
    manualCollapsed.value = !manualCollapsed.value
    savePreference('sidebar_collapsed', manualCollapsed.value ? '1' : '0')
  }

  function onPointerEnter(event: PointerEvent) {
    if (event.pointerType === 'touch') return
    pointerInside.value = true
    show()
  }

  function onTriggerPointerEnter(event: PointerEvent) {
    if (event.pointerType === 'touch') return
    // 感应区在展开后会移除，不能把它当成「鼠标仍在面板内」。
    show()
    scheduleHide()
  }

  function onPointerLeave(event: PointerEvent) {
    if (event.pointerType === 'touch') return
    pointerInside.value = false
    scheduleHide()
  }

  function onFocusIn(event: FocusEvent) {
    keyboardInside.value = (event.target as HTMLElement).matches(':focus-visible')
    if (keyboardInside.value) show()
  }

  function onFocusOut(event: FocusEvent) {
    if (event.relatedTarget instanceof Node && (event.currentTarget as HTMLElement).contains(event.relatedTarget)) return
    keyboardInside.value = false
    scheduleHide()
  }

  function onPointerDown() {
    keyboardInside.value = false
  }

  function onOutsidePointerDown(event: PointerEvent) {
    if ((event.target as HTMLElement).closest('[data-sidebar-control]')) return
    if (isAuto.value && (event.pointerType === 'touch' || !pointerInside.value)) hide()
  }

  function expandForSession() {
    if (!isAuto.value) {
      manualCollapsed.value = false
      return
    }
    show()
    // 顶部分类在面板之外，给鼠标移入菜单留出时间；触屏等待点击操作。
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) scheduleHide(1200)
  }

  watch(isMobile, mobile => {
    if (mobile) {
      manualCollapsed.value = true
      pointerInside.value = false
      keyboardInside.value = false
      hide()
    }
  })
  onScopeDispose(cancelHide)

  return {
    mode, isAuto, collapsed, setMode, toggle, show, hide, expandForSession,
    onPointerEnter, onTriggerPointerEnter, onPointerLeave, onPointerDown, onFocusIn, onFocusOut, onOutsidePointerDown,
  }
}
