import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from '@vue/compiler-sfc'
import { parse as parseTemplate } from '@vue/compiler-dom'
import { createRequire } from 'node:module'
import ts from 'typescript'
import { h, Fragment, createCommentVNode } from 'vue'
import { ElButton, ElDropdown, ElDropdownMenu, ElDropdownItem, ElTooltip } from 'element-plus'

test('所有操作列接入统一布局，新增页面不能遗漏防裁剪标记', () => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const missing = []
  for (const file of fs.readdirSync(root, { recursive: true }).filter(file => file.endsWith('.vue'))) {
    const { descriptor } = parse(fs.readFileSync(path.join(root, file), 'utf8'))
    if (!descriptor.template || descriptor.template.lang) continue
    function visit(node) {
      if (node.type === 1 && node.tag === 'el-table-column' && node.props.some(p => p.type === 6 && p.name === 'label' && p.value?.content === '操作')) {
        const cls = node.props.find(p => p.type === 6 && p.name === 'class-name')
        if (!cls?.value?.content.split(/\s+/).includes('wms-table-actions')) missing.push(file)
        const owner = node.children.find(n => n.type === 1 && n.tag === 'template' && n.props.some(p => p.type === 7 && p.name === 'slot')) || node
        if (!owner.children.some(n => n.type === 1 && n.tag === 'TableRowActions')) missing.push(file + ': 缺少统一操作菜单')
      }
      for (const child of node.children || []) visit(child)
    }
    visit(parseTemplate(descriptor.template.content))
  }
  assert.deepEqual(missing, [])
})

test('前三项按条件和权限筛选，保留禁用及原回调', () => {
  const require = createRequire(import.meta.url)
  const perm = {}
  const code = ts.transpileModule(fs.readFileSync(new URL('../components/TableRowActions.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports = {}
  new Function('require', 'exports', code)(name => name === '@/directives/perm' ? { vPerm: perm, isActionAllowed: value => value !== 'denied' } : require(name), exports)
  const denied = h('button', {}, '无权限')
  denied.dirs = [{ dir: perm, value: 'denied' }]
  let calls = 0
  const action = h('button', { disabled: true, onClick: () => calls++ }, '禁用项')
  const nodes = exports.collectRowActions([createCommentVNode(), denied, h('div', {}, [h('button', {}, '一'), h(Fragment, {}, [h('button', {}, '二'), action, h('button', {}, '四')])])])
  assert.equal(nodes.length, 4)
  assert.equal(nodes[2].props.disabled, true)
  assert.equal(nodes.slice(3)[0].children, '四')
  nodes[2].props.onClick()
  assert.equal(calls, 1)
  const commands = []
  const legacy = h(ElDropdown, { onCommand: command => commands.push(command) }, {
    default: () => h(ElButton, {}, () => '旧更多'),
    dropdown: () => h(ElDropdownMenu, {}, () => [h(Fragment, {}, [
      h(ElDropdownItem, { command: 'start' }, () => '启用'),
      h(ElDropdownItem, { command: 'stop', disabled: '' }, () => '禁用项'),
      denied,
    ])]),
  })
  const merged = exports.collectRowActions([legacy])
  assert.equal(merged.length, 2)
  assert.ok(merged.every(node => node.type.name === ElButton.name && node.props['data-wms-overflow']))
  assert.equal(merged[1].props.disabled, true)
  merged[0].props.onClick({})
  merged[1].props.onClick({})
  assert.deepEqual(commands, ['start'])
  const tooltip = h(ElTooltip, { content: '系统角色只读', disabled: false }, {
    default: () => [h('span', {}, [legacy])],
  })
  const wrapped = exports.collectRowActions([tooltip])
  assert.equal(wrapped.length, 2)
  assert.ok(wrapped.every(node => node.props['data-wms-overflow']))
  assert.equal(wrapped[0].props['data-wms-action-disabled'], false)
  assert.equal(wrapped[1].props['data-wms-action-disabled'], true)
  for (const action of wrapped) {
    const child = action.children.default()[0]
    assert.equal(child.type.name, ElButton.name, '提示组件内部不能再保留旧下拉')
  }
  wrapped[0].props['data-wms-action-click']({})
  assert.deepEqual(commands, ['start', 'start'])
})
