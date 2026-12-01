/** 在表格底部离开可见区域时提供同步的横向滚动条。 */
export function installTableHorizontalScrollbar() {
  const entries = new Map<HTMLElement, { wrap: HTMLElement; bar: HTMLElement; content: HTMLElement }>()
  let frame = 0
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update)
  }
  const resize = new ResizeObserver(schedule)
  function update() {
    frame = 0
    const overlays = Array.from(document.querySelectorAll<HTMLElement>('.el-overlay'))
      .filter(overlay => overlay.getClientRects().length > 0 && getComputedStyle(overlay).visibility !== 'hidden')
    const activeOverlay = overlays.at(-1)
    for (const table of Array.from(document.querySelectorAll<HTMLElement>('.el-table'))) {
      const wrap = table.querySelector<HTMLElement>(':scope > .el-table__inner-wrapper > .el-table__body-wrapper > .el-scrollbar > .el-scrollbar__wrap')
      if (!wrap) continue
      let entry = entries.get(table)
      if (entry && entry.wrap !== wrap) {
        entry.bar.remove()
        resize.unobserve(entry.wrap)
        entries.delete(table)
        entry = undefined
      }
      if (!entry) {
        const bar = document.createElement('div')
        bar.className = 'wms-table-floating-scrollbar'
        bar.setAttribute('aria-label', '表格横向滚动')
        bar.setAttribute('tabindex', '0')
        const content = document.createElement('div')
        bar.appendChild(content)
        document.body.appendChild(bar)
        entry = { wrap, bar, content }
        entries.set(table, entry)
        const current = entry
        bar.addEventListener('scroll', () => { current.wrap.scrollLeft = current.bar.scrollLeft })
        resize.observe(table)
        resize.observe(wrap)
      }
      const { bar, content } = entry
      const rect = wrap.getBoundingClientRect()
      let left = Math.max(0, rect.left), right = Math.min(window.innerWidth, rect.right)
      let top = 0, bottom = window.innerHeight
      for (let parent = table.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        const style = getComputedStyle(parent)
        const bounds = parent.getBoundingClientRect()
        if (/(auto|scroll|hidden|clip)/.test(style.overflowX)) {
          left = Math.max(left, bounds.left + parent.clientLeft)
          right = Math.min(right, bounds.left + parent.clientLeft + parent.clientWidth)
        }
        if (/(auto|scroll|hidden|clip)/.test(style.overflowY)) {
          top = Math.max(top, bounds.top + parent.clientTop)
          bottom = Math.min(bottom, bounds.top + parent.clientTop + parent.clientHeight)
        }
      }
      const visible = (!activeOverlay || activeOverlay.contains(table))
        && wrap.scrollWidth > wrap.clientWidth + 1 && right - left > 30
        && rect.bottom > bottom + 1 && rect.top < bottom - 16 && rect.bottom > top && bottom > top + 16
      bar.hidden = !visible
      if (!visible) continue
      bar.style.left = `${left}px`
      bar.style.top = `${bottom - 16}px`
      bar.style.width = `${right - left}px`
      content.style.width = `${wrap.scrollWidth - wrap.clientWidth + (right - left)}px`
      if (Math.abs(bar.scrollLeft - wrap.scrollLeft) > 1) bar.scrollLeft = wrap.scrollLeft
    }
    for (const [table, entry] of entries) {
      if (!table.isConnected) {
        entry.bar.remove()
        resize.unobserve(table)
        resize.unobserve(entry.wrap)
        entries.delete(table)
      }
    }
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true })
  window.addEventListener('scroll', schedule, true)
  window.addEventListener('resize', schedule)
  schedule()
}
