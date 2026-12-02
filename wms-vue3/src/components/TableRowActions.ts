import { Comment, Fragment, Text, cloneVNode, defineComponent, h, isVNode, ref, useSlots, vShow, type VNode } from 'vue'
import { ElButton, ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus'
import { MoreFilled } from '@element-plus/icons-vue'
import { isActionAllowed, vPerm } from '@/directives/perm'

function disabledValue(value: unknown): boolean { return value === '' || !!value }
function actionDisabled(node: VNode): boolean {
  return disabledValue(node.props?.['data-wms-action-disabled'] ?? node.props?.disabled) || !!node.props?.loading
}
function actionClick(node: VNode) { return node.props?.['data-wms-action-click'] ?? node.props?.onClick }
function closeAfterAction(node: VNode, close: () => void): VNode {
  if ((node.type as { name?: string })?.name === 'ElTooltip') {
    const copy = cloneVNode(node)
    const slots = node.children as { default?: () => VNode[] }
    copy.children = { ...slots, default: () => (slots.default?.() || []).map(child => closeAfterAction(child, close)) }
    return copy
  }
  return cloneVNode(node, { onClick: close })
}

/** 按当前行条件和权限过滤后，前三项直接展示，其余保留原组件与回调放入菜单。 */
export function collectRowActions(nodes: unknown[], dropdown?: VNode): VNode[] {
  return (Array.isArray(nodes) ? nodes : [nodes]).flatMap(node => {
    if (!isVNode(node) || node.type === Comment || (node.type === Text && !String(node.children || '').trim())) return []
    if (node.dirs?.some(binding => binding.dir === vPerm && !isActionAllowed(binding.value))) return []
    if (node.dirs?.some(binding => binding.dir === vShow && !binding.value)) return []
    const style = node.props?.style
    if (style && !Array.isArray(style) && typeof style === 'object' && style.display === 'none') return []
    const name = (node.type as { name?: string })?.name
    const slots = node.children as { dropdown?: () => VNode[]; default?: () => VNode[] } | null
    if (name === 'ElTooltip') {
      return collectRowActions(slots?.default?.() || [], dropdown).map(action => {
        const copy = cloneVNode(node, {
          'data-wms-overflow': action.props?.['data-wms-overflow'],
          'data-wms-action-disabled': actionDisabled(action),
          'data-wms-action-click': actionClick(action),
        })
        copy.children = { ...slots, default: () => [action] }
        return copy
      })
    }
    if (name === 'ElDropdown') return collectRowActions(slots?.dropdown?.() || [], node)
    if (name === 'ElDropdownMenu') return collectRowActions(slots?.default?.() || [], dropdown)
    if (name === 'ElDropdownItem' && dropdown) {
      const props = node.props || {}
      const disabled = disabledValue(props.disabled) || disabledValue(dropdown.props?.disabled)
      return [h(ElButton, {
        key: node.key ?? undefined,
        link: true,
        type: 'primary',
        icon: props.icon,
        disabled,
        'data-wms-overflow': true,
        onClick: (event: MouseEvent) => {
          if (disabled) return
          const click = props.onClick
          for (const handler of Array.isArray(click) ? click : [click]) handler?.(event)
          const command = dropdown.props?.onCommand
          for (const handler of Array.isArray(command) ? command : [command]) handler?.(props.command)
        },
      }, { default: () => slots?.default?.() || [] })]
    }
    if (node.type === Fragment || (typeof node.type === 'string' && ['div', 'span', 'template'].includes(node.type) && !node.props?.onClick && (!node.dirs?.length || node.dirs.every(binding => binding.dir === vPerm || binding.dir === vShow)))) {
      if (Array.isArray(node.children)) return collectRowActions(node.children, dropdown)
    }
    return [node]
  })
}

export default defineComponent({
  name: 'TableRowActions',
  setup() {
    const slots = useSlots()
    const dropdown = ref<InstanceType<typeof ElDropdown>>()
    return () => {
      const actions = collectRowActions(slots.default?.() || [])
      const inline = actions.filter(action => !action.props?.['data-wms-overflow']).slice(0, 3)
      const overflow = actions.filter(action => !inline.includes(action))
      return h('div', { class: 'wms-row-actions' }, [
        ...inline,
        ...(overflow.length ? [h(ElDropdown, { ref: dropdown, trigger: 'click', placement: 'bottom-end' }, {
          default: () => h(ElButton, { link: true, type: 'primary', class: 'wms-row-actions-more', 'aria-label': '更多操作' }, () => h(MoreFilled, { width: 20, height: 20, 'aria-hidden': 'true' })),
          dropdown: () => h(ElDropdownMenu, { class: 'wms-row-actions-menu' }, () => overflow.map((action, index) => h(ElDropdownItem, {
            key: action.key ?? index,
            disabled: actionDisabled(action),
            onClick: (event: MouseEvent) => {
              // 鼠标点击原按钮时由其自身处理；菜单留白和键盘选择同样可以执行该项。
              if ((event.target as HTMLElement)?.closest?.('button')) return
              if (actionDisabled(action)) return
              const handlers = actionClick(action)
              for (const handler of Array.isArray(handlers) ? handlers : [handlers]) handler?.(event)
              dropdown.value?.handleClose()
            },
          }, () => closeAfterAction(action, () => dropdown.value?.handleClose())))),
        })] : []),
      ])
    }
  },
})
