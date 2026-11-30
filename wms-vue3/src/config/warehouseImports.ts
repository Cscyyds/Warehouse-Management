import { importWarehouses, importLocations, importProductPositions, importPlasticBoxPositions, type WarehouseImportTaskType } from '@/api/modules/batchImport'

/** 四类任务均按整个文件处理，不使用业务列表的勾选范围。 */
export const WAREHOUSE_IMPORTS = {
  warehouse: {
    title: '仓库批量创建', recordsLabel: '仓库创建记录', templateName: '仓库批量创建模板.xlsx', submitLabel: '提交创建',
    templateNote: '在“导入数据”工作表填写，最多 2,000 行；区域、行政区划、仓库类型须使用当前租户的启用名称。',
    rules: '按模板批量创建仓库，新建仓库均启用。仓库名称和编号不得重复，并受启用仓库配额限制；地址、联系人、电话、备注可留空。任一行校验失败，整批不创建。',
    importFn: importWarehouses,
  },
  location: {
    title: '货位批量创建', recordsLabel: '货位创建记录', templateName: '货位批量创建模板.xlsx', submitLabel: '提交创建',
    templateNote: '在“导入数据”工作表填写，最多 2,000 行；货位编号按文本填写，排序号须为 1 至 2147483647 的整数。',
    rules: '上级类型为“仓库”时只填上级仓库名称；为“货位”时只填上级货位编号和名称。允许同文件上下级乱序；缺失、循环或歧义上级均整批失败。新建货位均启用，描述、备注可留空。',
    importFn: importLocations,
  },
  'product-position-bind': {
    title: '产品批量绑定位置', recordsLabel: '位置绑定记录', templateName: '产品位置批量绑定模板.xlsx', submitLabel: '提交绑定',
    templateNote: '读取首个工作表，最多 500 行；品号、货位编号按文本填写。第 12 列“货位编号”可选，同仓同名货位需填写以消歧。',
    rules: '为已有产品创建货位中的位置，初始不带塑料盒。层数、位置须为 1 至 2147483647 的整数。长度模式可留空、精确或区间：留空时所有长度字段留空；精确只填精确值和单位；区间只填上下限和单位，下限须小于上限。单位支持 m/mm/cm/dm，长度须大于 0。位置占用或任一行错误时整批不写入，文件不受列表勾选范围限制。',
    importFn: importProductPositions,
  },
  'plastic-box-position-bind': {
    title: '塑料盒批量绑定位置', recordsLabel: '位置绑定记录', templateName: '塑料盒批量绑定位置模板.xlsx', submitLabel: '提交绑定',
    templateNote: '读取首个工作表，最多 500 行；塑料盒编码、货位编号按已有原值以文本填写，无需补零。“位置数”指该层的位置序号。',
    rules: '仅绑定已有塑料盒和已有产品位置，不新建盒或位置。长度模式可留空、不绑定、精确或区间；留空或不绑定时其余长度列全部留空，不能填 0。精确只填精确值和单位；区间只填上下限和单位且下限小于上限；长度须大于 0，单位支持 m/mm/cm/dm。首次绑定留空、或不绑定但位置有长度要求时，继承位置要求；同盒同位留空保留原配置。有库存盒仅允许原配置或物理等值改写。重复盒、重复目标或任一行错误均整批失败。',
    importFn: importPlasticBoxPositions,
  },
} satisfies Record<WarehouseImportTaskType, { title: string; recordsLabel: string; templateName: string; submitLabel: string; templateNote: string; rules: string; importFn: typeof importWarehouses }>
