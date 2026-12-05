import { createApp, compile } from 'vue/dist/vue.esm-bundler.js'
import ElementPlus from 'element-plus'
import TableRowActions from '../src/components/TableRowActions'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import '../src/styles/index.scss'
import source from '../src/views/sales/SalesReturn.vue?raw'
import listSource from '../src/views/common/ListTemplate.vue?raw'
import roleSource from '../src/views/system/Role.vue?raw'

const globalTest = new URLSearchParams(location.search).has('global')
const roleTest = new URLSearchParams(location.search).has('role')
const roleColumn = roleSource.match(/<el-table-column\b(?=[^>]*label="操作")[\s\S]*?<\/el-table-column>/)![0].replace(/\(cmd: string\)/g, '(cmd)')
const actionColumn = globalTest ? `<el-table-column class-name="wms-table-actions" label="操作" width="300" fixed="right" align="center"><template #default="{row}"><TableRowActions><template v-if="row.audit_status === 0"><el-button v-for="n in 6" link @click="recordGlobal('操作'+n)">操作{{n}}</el-button></template><div v-else class="legacy-actions" style="display:flex;white-space:nowrap;flex-wrap:nowrap"><el-button v-for="n in 6" link @click="recordGlobal('操作'+n)">操作{{n}}</el-button></div></TableRowActions></template></el-table-column>` : source.match(/<el-table-column\b(?=[^>]*label="操作")[\s\S]*?<\/el-table-column>/)![0]
const style = document.createElement('style')
style.textContent = (listSource.match(/\.list-template :deep\(\.el-table td\.el-table__cell \.cell\) \{[^}]+\}/)![0] + '\n' + source.match(/<style scoped>([\s\S]*?)<\/style>/)![1]).replace(/:deep\(([^)]+)\)/g, '$1')
document.head.append(style)
;(window as any).calls = []
const record = (action: string) => () => (window as any).calls.push(action)
const legacyColumn = `<el-table-column class-name="wms-table-actions" label="操作" width="300" fixed="right"><template #default="{row}"><TableRowActions><el-button v-for="n in 3" link @click="recordGlobal('操作'+n)">操作{{n}}</el-button><el-tooltip content="系统角色只读" :disabled="false"><span><el-dropdown @command="recordGlobal"><el-button>旧更多</el-button><template #dropdown><el-dropdown-menu><el-dropdown-item v-for="n in 3" :command="'旧操作'+n">旧操作{{n}}</el-dropdown-item><el-dropdown-item disabled command="禁止">禁止</el-dropdown-item></el-dropdown-menu></template></el-dropdown></span></el-tooltip></TableRowActions></template></el-table-column>`
createApp({
  render: compile(`<div class="list-template" style="padding:20px;width:100%"><el-table :data="rows" stripe size="small" border><el-table-column prop="id" width="1000" label="测试单据" />${roleTest ? roleColumn : new URLSearchParams(location.search).has('legacy') ? legacyColumn : actionColumn}</el-table></div>`),
  setup: () => ({
    recordGlobal: (name: string) => (window as any).calls.push(name),
    sensitiveFieldConfigEnabled: true, global_opt_width: 210,
    isSystemRole: () => false,
    router: { push: record('字段权限') },
    handleRowCommand: (command: string) => (window as any).calls.push(command === 'stop' ? '停用' : '启用'),
    rows: [
      { id: '未审核', audit_status: 0, warehouse_status: 0 },
      { id: '审核通过待发送', audit_status: 1, warehouse_status: 0 },
      { id: '可撤销发送', audit_status: 1, warehouse_status: 1, can_cancel_send: 1 },
      { id: '可重置创建', audit_status: 2, warehouse_status: 0 },
    ],
    handleEdit: record('编辑'), handleAudit: record('审核'), handleSendWarehouse: record('发送仓库'),
    handleCancelSend: record('撤销发送'), handleDelete: record('删除'), handleRecreate: record('重置创建'),
  }),
}).component('TableRowActions', TableRowActions).use(ElementPlus).directive('perm', {}).mount('#app')
