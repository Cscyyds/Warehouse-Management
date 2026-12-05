import { Fragment, KeepAlive, cloneVNode, defineComponent, h, shallowRef, watch, type PropType, type VNode } from 'vue'

type CacheEntry = { path: string; version: number; key: string }

/** 每个标签拥有一个可卸载的 KeepAlive 容器，关闭时释放整个页面子树。 */
export default defineComponent({
  name: 'TabPageCache',
  props: {
    page: Object as PropType<VNode>,
    path: { type: String, required: true },
    openPaths: { type: Array as PropType<string[]>, required: true },
    versions: { type: Object as PropType<Record<string, number>>, required: true },
    excludedNames: { type: Array as PropType<string[]>, default: () => [] },
    max: { type: Number, default: 30 },
  },
  setup(props) {
    // 只持有路径和版本，不额外保存 VNode、组件实例或页面数据。
    const entries = shallowRef<CacheEntry[]>([])
    const pageName = () => {
      const type = props.page?.type as { name?: string; __name?: string } | undefined
      return type?.name || type?.__name || ''
    }
    watch(() => [props.path, props.page?.type, props.max, ...props.excludedNames,
      ...props.openPaths.map(path => `${path}:${props.versions[path] || 0}`)], () => {
      const open = new Set(props.openPaths)
      let next = entries.value.filter(entry => open.has(entry.path) && entry.version === (props.versions[entry.path] || 0))
      if (props.page && open.has(props.path) && !props.excludedNames.includes(pageName())) {
        const version = props.versions[props.path] || 0
        const current = next.find(entry => entry.path === props.path)
          || { path: props.path, version, key: JSON.stringify([props.path, version]) }
        // 最后访问的标签放在末尾；超过上限时真正卸载最久未访问的页面。
        next = [...next.filter(entry => entry !== current), current]
      } else {
        next = next.filter(entry => entry.path !== props.path)
      }
      const limit = Number.isFinite(props.max) ? Math.max(1, Math.floor(props.max)) : 30
      next = next.slice(-limit)
      if (next.length !== entries.value.length || next.some((entry, index) => entry !== entries.value[index])) entries.value = next
    }, { immediate: true })

    return () => h(Fragment, null, [
      ...entries.value.map(entry => h(KeepAlive, { key: entry.key, max: 1 }, {
        default: () => entry.path === props.path && props.page ? cloneVNode(props.page) : null,
      })),
      // 仪表盘等不缓存页面，以及尚未注册为标签的页面，按普通路由生命周期渲染。
      !entries.value.some(entry => entry.path === props.path) && props.page
        ? cloneVNode(props.page, { key: props.path }) : null,
    ])
  },
})
