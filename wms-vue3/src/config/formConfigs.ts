import { loadPaymentPendingAmounts } from '@/utils/paymentPendingAmounts'
import { otherPaymentEditData, otherPaymentRefundPreview, otherReceiptEditData, otherReceiptRefundPreview } from '@/utils/otherPaymentRefund'
import { normalizeReturnMethod, validateRefundOnlyReturnItems } from '@/utils/returnRefundOnly'
import { updateDocumentAndResetAudit } from '@/utils/documentAuditReset'
import { hasSufficientPurchaseReturnDeduction, getPurchaseReturnDeductionStatus } from '@/utils/purchaseReturnDeduction'
import { isPurchasePrepayment, requiredPurchasePrepayment } from '@/utils/purchasePrepayment'
import { confirmAction } from '@/utils/actionDialog'
import { showErrorDialog } from '@/utils/errorFeedback'
import { normalizeProductRelations, type ProductMaintenancePolicy } from '@/utils/productMaintenance'
import { getProductMaintenancePolicy } from '@/api/modules/product'
import { productRelationChanges } from '@/utils/productEdit'
import { boxLengthEditValue, boxLengthUpdate, isValidBoxLength } from '../utils/plasticBoxLength'
﻿import {
  getOrgTreeAll, getOrgTypeOptions,
  createPersonnel, updatePersonnel,
  createUser, updateManagedUser, getUserDetail, getUserTypeOptions, searchUsers,
  type UserCreatePayload, type ManagedUserUpdatePayload,
  getPostAll, getPostDetail, createPost, updatePost, getPostCategoryOptions,
  getOrgDetail, createOrg, updateOrg,
  getRoleDetail, createRole, updateRole, getRoleAll, getVisiblePermissions, filterVisiblePermissionIds, normalizeRolePermissionIdList, type RoleCreatePayload, type RoleUpdatePayload,
  searchAdmins,
  getParamDetail, createParam, updateParam,
  getDictDetail, createDict, updateDict,
  getAreaDetail, createArea, updateArea, getAreaListAll, type AreaCreatePayload, type AreaUpdatePayload,
  getDictDataDetail, createDictData, updateDictData,
  getCustomerTypeDetail, createCustomerType, updateCustomerType,
  getCustomerRegionDetail, createCustomerRegion, updateCustomerRegion, getCustomerRegionList,
  getCustomerDetail, createCustomer, updateCustomer, getCustomerTypeList,
  getCustomerLeadDetail, createCustomerLead, updateCustomerLead,
  getVisitTaskDetail, createVisitTask, updateVisitTask,
  addGiftLog,
  getLogisticsCompanyList, getLogisticsCompanyDetail, createLogisticsCompany, updateLogisticsCompany,
  getProductCategoryDetail, createProductCategory, updateProductCategory,
  getProductCategoryTree,
  getProductUnitDetail, createProductUnit, updateProductUnit, getProductUnitList,
  getProductDetail, createProduct, updateProduct, addProductSupplier, deleteProductSupplier, updateSupplierPresetPrice,
  buildSupplierBindPayload,
  bindProductSalePrices, updateProductSalePrices, deleteProductSalePrice,
  deleteProductImages, deleteProductAttachments,
  getWarehouseTreeAll, getWarehouseDetail, createWarehouse, updateWarehouse,
  getLocationDetail, createLocation, updateLocation,
  getShelfDetail, createShelf, updateShelf,
  getPlasticBoxDetail, createPlasticBox, updatePlasticBox,
  getStagingSpotDetail, createStagingSpot, updateStagingSpot,
  getSalesOrderDetailV2, createSalesOrderV2, updateSalesOrderV2, addSalesOrderItems, updateSalesOrderItems,
  deleteSalesOrderImages, deleteSalesOrderAttachments,
  getSupplierTypeDetail, createSupplierType, updateSupplierType, getSupplierTypeList,  getSupplierDetail, createSupplier, updateSupplier, deleteSupplierImages, deleteSupplierAttachments,
  searchUnpaidOrdersForSupplier,
  getPurchaseOrderDetail, createPurchaseOrder, updatePurchaseOrder, addPurchaseOrderItems, updatePurchaseOrderItems, deletePurchaseOrderItem, deletePurchaseOrderImages, deletePurchaseOrderAttachments,
  getPurchaseInboundDetail, createPurchaseInbound, updatePurchaseInbound, addPurchaseInboundItems, updatePurchaseInboundItems, deletePurchaseInboundItems, deletePurchaseInboundImages, deletePurchaseInboundAttachments,
  getPurchaseReturnDetail, createPurchaseReturn, updatePurchaseReturn, addPurchaseReturnItems, updatePurchaseReturnItems, deletePurchaseReturnItem, deletePurchaseReturnImages, deletePurchaseReturnAttachments,
  getBankAccountDetail, createBankAccount, updateBankAccount, deleteBankAccountImages, deleteBankAccountAttachments, getBankAccountList,
  getAccountSubjectTreeAll,
  getPrepaymentOrderDetail, createPrepaymentOrder, updatePrepaymentOrder, deletePrepaymentOrderFiles,
  addPrepaymentOrderItems, updatePrepaymentOrderItem, deletePrepaymentOrderItem,
  getPaymentOrderDetail, createPaymentOrder, updatePaymentOrder, deletePaymentOrderFiles,
  addPaymentOrderItems, updatePaymentOrderItem, deletePaymentOrderItem,
  getMonthlyPaymentOrderDetail, createMonthlyPaymentOrder, updateMonthlyPaymentOrder, deleteMonthlyPaymentOrderFiles,
  addMonthlyPaymentItems, updateMonthlyPaymentItem, deleteMonthlyPaymentItem,
  addMonthlyPaymentReturnItems, updateMonthlyPaymentReturnItem, deleteMonthlyPaymentReturnItem,
  getOtherReceiptDetail, createOtherReceipt, updateOtherReceipt, deleteOtherReceiptFiles,
  getCollectionReceiptDetail, createCollectionReceipt, updateCollectionReceipt, deleteCollectionReceiptFiles,
  addCollectionReceiptItems, updateCollectionReceiptItem, deleteCollectionReceiptItem,
  getMonthlyReceiptOrderDetail, createMonthlyReceiptOrder, updateMonthlyReceiptOrder, deleteMonthlyReceiptOrderFiles,
  addMonthlyReceiptItems, updateMonthlyReceiptItem, deleteMonthlyReceiptItem,
  addMonthlyReceiptReturnItems, updateMonthlyReceiptReturnItem, deleteMonthlyReceiptReturnItem,
  getPrecollectionOrderDetail, createPrecollectionOrder, updatePrecollectionOrder, deletePrecollectionOrderFiles,
  addPrecollectionItems, updatePrecollectionItem, deletePrecollectionItem,
  getOtherPaymentDetail, createOtherPayment, updateOtherPayment, deleteOtherPaymentFiles,
  getVehicleDetail, createVehicle, updateVehicle,
  getConsolidationSpotDetail, createConsolidationSpot, updateConsolidationSpot,
  getSalesReturnDetailV2, createSalesReturnV2, updateSalesReturnV2,
  addSalesReturnItems, updateSalesReturnItems,
} from '@/api'

import {
  getAfterSaleDetail, createAfterSale, updateAfterSale,
  getReconciliationDetail, createReconciliation, updateReconciliation,
} from '@/api/legacy'

import { loadCityTree } from '@/utils/regionCity'
import {
  computePurchaseOrderAmounts,
  lineDiscountText,
  lineGrossText,
  linePayableText,
  validateSupplierGiftBalance,
} from '@/utils/purchaseOrderAmounts'
import { ElMessage } from 'element-plus'
import { usePermissionStore } from '@/stores/permission'
import { useTradeModeStore } from '@/stores/tradeMode'
import { expandRolePermissionIds } from '@/config/pagePermissionMap'
import { getRolePermissionModeHint, groupRolePermissionTree } from '@/config/permissionTreeGrouping'
import { normalizeSalesReturnProductStatus } from '@/utils/salesReturnProductStatus'
import { organizationChanges } from '@/utils/organizationForm'

export type FieldType = 'input' | 'textarea' | 'select' | 'radio' | 'tree-select' | 'tree' | 'date' | 'number' | 'section' | 'input-suffix' | 'dynamic-table' | 'embedded-table' | 'checkbox-group' | 'image-upload' | 'file-upload' | 'computed'

export interface FieldConfig {
  key: string
  label: string
  type: FieldType
  placeholder?: string
  precision?: number
  requiredInEdit?: boolean
  required?: boolean
  /** 必填展示标记；不改变既有校验、默认值和提交行为。 */
  requiredMark?: boolean | ((formData: Record<string, any>, isEdit: boolean) => boolean)
  rules?: Record<string, unknown>[]
  options?: { label: string; value: string | number }[]
  treeData?: unknown[]
  treeProps?: Record<string, string>
  defaultValue?: unknown
  span?: number
  rows?: number
  suffixIcon?: string
  disabled?: boolean
  disabledInEdit?: boolean
  /**
   * 编辑模式下按「当前表单值」动态判定是否禁用（优先级低于 disabledInEdit）。
   * 用于「已绑定即不可改」类字段：邮箱/手机号仅当前为空时允许首次设置，
   * 已有值说明已绑定 → 直接置灰，避免用户点下去才撞后端 400。
   */
  disabledInEditWhen?: (formData: Record<string, any>) => boolean
  /** 控件下方的说明文字；传函数则按当前表单值动态生成（配合 disabledInEditWhen 做可见提示） */
  hint?: string | ((formData: Record<string, any>) => string)
  /** 编辑模式下完全隐藏该字段（仅新增时显示） */
  hiddenInEdit?: boolean
  /** 新增模式下完全隐藏该字段（仅编辑时显示）——与 hiddenInEdit 互为补充 */
  hiddenInCreate?: boolean
  /**
   * 编辑模式下用一段纯文本替换原控件（新增态不受影响）。
   * 用于「编辑态已无意义」的字段：如产品类别「上级产品类别」——层级只在新增时确定，
   * 编辑态无可操作内容，直接展示占位文案比留一个空白禁用输入框更清楚。
   */
  editDisplayText?: string
  /**
   * 编辑态「显示名兜底」字段名（仅 select 生效）。
   *
   * 下拉回显依赖 options 里存在 value 相同的项；一旦该选项拿不到（接口 403/失败被
   * `catch { return [] }` 静默吞掉、该岗位/角色已被软删、跨租户、分页漏取…），
   * el-select 会退化成**直接把内部编码显示给用户**（如「所属岗位」显示
   * `post_1790066546660173345` 而不是「仓库专员」）。
   *
   * 声明本字段后，编辑态若当前值在 options 中无匹配项，AddTemplate 会用
   * `formData[fallbackLabelKey]`（详情接口已返回的展示名，如 post_name / role_name）
   * 补一条合成选项，保证任何情况下都显示名称而不是编码。
   * ⚠️ 合成项的值就是当前表单值本身，选中/提交都不会改变数据。
   */
  fallbackLabelKey?: string
  /**
   * 编辑态下拉回显兜底（静态枚举版，配合 disabledInEdit 使用）：
   * 当前值不在 options 中时（如已下线的历史类型），用该映射补一条展示项，
   * 避免把内部编码（CUSTOMER_PAYMENT 等）直接显示给用户。
   * 只影响编辑态回显，不改变新增态可选项与提交值。
   */
  valueLabels?: Record<string, string>
  onSuffixClick?: string
  columns?: { key: string; label: string; width?: number; type?: string; options?: { label: string; value: string | number }[]; treeData?: unknown[]; treeProps?: Record<string, string>; loadOptions?: () => Promise<{ label: string; value: string | number }[]>; dialogType?: string; labelKey?: string; dialogMultiple?: boolean; fillFields?: Record<string, string>; computed?: boolean; disabled?: boolean; hideInEdit?: boolean; compute?: (row: Record<string, any>) => number | string; onInput?: (row: Record<string, any>, ctx: any) => void; onChange?: (row: Record<string, any>, ctx: any) => void; /** 必填列：表头渲染红星（仅展示标记，行级校验在各场景 submitCreate/Update 中实现） */ required?: boolean; /** 输入框占位提示（type=input 列） */ placeholder?: string }[]
  tableData?: unknown[]
  addLabel?: string
  /** 点击新增按钮时直接打开弹窗选择，选完后自动加行 */
  addViaDialog?: boolean
  /** addViaDialog 为 true 时打开的弹窗类型 */
  addDialogType?: 'product' | 'pending-receipt' | 'pending-return' | 'unpaid-order' | 'sales-order' | 'sales-return-item' | 'monthly-unpaid-order' | 'monthly-sales-order' | 'supplier' | 'customer' | 'purchase-return' | 'sales-return'
  /** addDialogType 为 product 时，产品选择弹窗允许勾选多个产品一次性加行（默认单选） */
  addDialogMultiple?: boolean
  /**
   * 明细行删除时调用的后端接口（仅编辑态、且行上存在对应主键时生效）。
   * 各财务单据的明细都有独立 delete 接口，配置后删行会先落库再移除表格行，
   * 避免「页面删了、重进编辑页又复活」。key 为行上的主键字段名。
   */
  deleteByIdKey?: string
  deleteById?: (id: string) => Promise<unknown>
  /**
   * 明细表格的第二个新增入口（渲染在主「新增」按钮右侧）。
   * 用于退货单「添加无销售订单/无采购订单产品」：直接选产品，不关联来源单据。
   * 与主入口互斥——后端 has_sales_record / has_purchase_record 是主单级开关，
   * 一张单据只能处于其中一种模式，AddTemplate 会按已添加明细锁定另一入口。
   */
  extraAdd?: {
    label: string
    dialogType: 'no-order-product'
    /** 产品弹窗是否按供应商过滤（采购退货=true，销售退货=false 展示全部产品） */
    supplierFilter?: boolean
  }
  checkStrictly?: boolean
  clearable?: boolean
  filterable?: boolean
  /** 下拉多选（el-select multiple） */
  multiple?: boolean
  /** 允许输入并创建新选项（需配合 filterable，用于按 ID 录入） */
  allowCreate?: boolean
  visible?: (formData: Record<string, any>) => boolean
  /** dynamic-table 是否显示序号列 */
  showIndex?: boolean
  /** 弹窗选择器类型（配合 input-suffix 使用，点击打开对应选择弹窗而非树形下拉） */
  dialogType?: 'supplier' | 'customer' | 'employee' | 'purchaseOrder' | 'purchaseReturn' | 'salesOrder' | 'salesReturn'
  /** 弹窗确认后回显 label 的取值字段名（如 supplier_name）；不传则用 name */
  labelKey?: string
  /** 供应商/采购订单弹窗：只显示月结供应商或月结付款方式的订单 */
  monthlyOnly?: boolean
  loadTreeData?: (owner?: string) => Promise<unknown[]>
  treeHint?: (owner: string) => string
  /** 内联树数据源切换按钮（如角色权限树的 平台/扫码枪）：true 时树工具栏渲染切换按钮，切换时以 owner 重载 loadTreeData */
  ownerSwitch?: boolean
  loadOptions?: () => Promise<{ label: string; value: string | number }[]>
  /** 标记该字段使用「静态区划 / 高德地图」数据源切换组件（仅 tree-select 生效） */
  regionSource?: boolean
  maxImages?: number
  maxFiles?: number
  /** 覆盖上传组件的提示文案（不传则用 AddTemplate 的默认「大小/数量」提示） */
  uploadTip?: string | ((maxSizeMb: number) => string)
  /** 删除已有远程文件时回调（仅编辑态、被删项含后端 url 时触发），用于联动调用后端删除接口 */
  onDeleteRemote?: (file: { url: string; name?: string }, editId: string) => Promise<void>
  /** computed 字段：自动计算函数，接收当前 formData，返回显示值（不随表单提交） */
  compute?: (formData: Record<string, any>) => unknown
  /** computed 字段：是否按金额格式（¥ 千分位两位小数）展示 */
  money?: boolean
  /** 选中该项后，把当前值同步写入另一个字段（如选完所在城市自动填充收货地址）。值为目标字段 key。 */
  syncTo?: string
  /** syncTo 同步时对源值做转换（如去掉「省 / 市」之间的分隔符再写入收货地址）。 */
  syncTransform?: (val: any) => any
  /**
   * 多选树（tree-select）勾选后的值补全钩子，接收已勾选 id 数组，返回补全后的数组。
   * 用于角色权限树：勾中某页面的写权限时自动带出该页面的查询权限，
   * 避免「能提交但页面不可见 / 进去列表 403」的半残配置。见 pagePermissionMap.ts。
   */
  expandCheckedIds?: (ids: string[]) => string[]
  /** number 类型字段：el-input-number 最小值（控制增减按钮下限） */
  min?: number
  /** number 类型字段：el-input-number 最大值（控制增减按钮上限） */
  max?: number
  /** number 类型字段：用户交互改变值后的回调（非程序赋值），用于跨字段联动计算 */
  onChange?: (newVal: any, formData: Record<string, any>) => void
}

export interface TabConfig {
  label: string
  fields: FieldConfig[]
}

/** 页面附加操作。key 由 AddTemplate 的组件注册表解析。 */
export interface ExtraActionConfig {
  key: string
  /** header=顶部操作区；content=表单内容顶部。缺省为 header。 */
  placement?: 'header' | 'content'
  /** 只读详情中允许创建下游单据；默认隐藏，避免开放修改当前单据的动作。 */
  showInReadonly?: boolean
  /** 当前页面状态是否渲染；缺省始终渲染。如产品图片识别仅新增态开放：show: ({isEdit}) => !isEdit */
  show?: (ctx: { isEdit: boolean; isReadonly: boolean }) => boolean
}

export interface SceneConfig {
  title: string
  editTitle?: string
  detailTitle?: string
  type: string
  module: string
  tabs: TabConfig[]
  labelWidth?: string
  labelPosition?: 'left' | 'right' | 'top'
  apiAction?: string
  successRoute?: string
  /**
   * 按提交数据动态决定保存成功后的落点，优先级高于 successRoute、低于 URL 上的 ?returnTo。
   * 返回 undefined / 空串表示不覆盖，回落到 successRoute。
   * 典型用途：产品资料新增时勾选「是否为组合产品=是」→ 保存后跳「组合产品资料」。
   */
  successRouteByData?: (data: Record<string, any>) => string | undefined
  /** 页面附加操作，可配置在顶部操作区或表单内容顶部 */
  extraActions?: ExtraActionConfig[]
  loadDetail?: (id: string, cached?: Record<string, any>) => Promise<Record<string, any>>
  /** extra：AddTemplate 传入的附加信息，如重置创建时的源单据元数据 */
  submitCreate?: (data: Record<string, any>, files?: Record<string, File[]>, extra?: { recreateSource?: { source_doc_id: string; source_doc_type: string } | null }) => Promise<any>
  submitUpdate?: (id: string, data: Record<string, any>, files?: Record<string, File[]>, context?: import('@/utils/sensitiveForm').FormSaveContext) => Promise<any>
  /** 动态表格行内动作注册表：AddTemplate 通过它回调场景级动作（如销售订单缺货气泡「生成订货单」）。
   *  入参 payload 按动作而定：可以是单行（row）也可以是行数组（rows），由具体 handler 自行约定 */
  __tableActionHandlers?: Record<string, (payload: any, ctx: any) => void | Promise<void>>
  /**
   * 刷新派生的只读展示字段。
   * 调用时机：选中供应商/客户后、编辑态详情加载完成后。
   * 典型用途：按选中的供应商/客户从详情接口回填「预存款余额 / 赠送余额」等只读字段。
   * 注意：只写 type==='computed' 的字段（AddTemplate 提交时会把 computed 字段排除，不会误传给后端）。
   */
  refreshDerivedFields?: (formData: Record<string, any>) => void | Promise<void>
}

/** 将 Date 对象或日期字符串格式化为 YYYY-MM-DD（后端要求的格式） */
function formatDate(value: unknown): string | undefined {
  if (!value) return undefined
  const d = value instanceof Date ? value : new Date(value as string)
  if (isNaN(d.getTime())) return undefined
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function normalizeFileUrl(value: unknown): string {
  return String(value ?? '').trim().replace(/^`+|`+$/g, '').trim()
}

function normalizeUploadDetailFiles(detail: Record<string, any>) {
  const imageSource = Array.isArray(detail.images)
    ? detail.images
    : Array.isArray(detail.image_urls)
      ? detail.image_urls
      : (typeof detail.images === 'string'
          ? detail.images.split(',')
          : (typeof detail.image_urls === 'string' ? detail.image_urls.split(',') : []))

  const attachmentSource = Array.isArray(detail.attachments)
    ? detail.attachments
    : Array.isArray(detail.attachment_urls)
      ? detail.attachment_urls
      : (typeof detail.attachments === 'string'
          ? detail.attachments.split(',')
          : (typeof detail.attachment_urls === 'string' ? detail.attachment_urls.split(',') : []))

  const images = imageSource
    .map((item: any) => normalizeFileUrl(item?.file_url ?? item?.url ?? item))
    .filter(Boolean)

  const attachments = attachmentSource
    .map((item: any, index: number) => {
      const url = normalizeFileUrl(item?.file_url ?? item?.url ?? item)
      if (!url) return null
      return {
        name: item?.file_name || item?.name || `file-${index + 1}`,
        url,
      }
    })
    .filter(Boolean)

  return {
    images,
    attachments,
  }
}

/** 付款方式英文标准值 → 中文（预付款单 select value 用中文，回显时把后端返回的英文转回中文） */
const PAYMENT_METHOD_LABEL: Record<string, string> = { CASH: '现金', TRANSFER: '银行转账', 现金: '现金', 银行转账: '银行转账' }
function paymentMethodLabel(method?: string): string {
  if (!method) return ''
  return PAYMENT_METHOD_LABEL[method] || method
}

/**
 * 付款/收款方式归一化为后端枚举值。
 * 表单下拉的 value 用中文（与既有财务单一致），但后端只认 CASH/TRANSFER；
 * 预填数据（presetData 通道）可能写入任一形态，故提交前统一收敛。
 */
function normalizePaymentMethod(method?: string): string | undefined {
  if (!method) return undefined
  return ({ 现金: 'CASH', 银行转账: 'TRANSFER', CASH: 'CASH', TRANSFER: 'TRANSFER' } as Record<string, string>)[method] || method
}

/**
 * 回填「预存款余额 / 赠送余额」两个只读展示字段。
 *
 * 数据来源：供应商详情 `GET /tenant-suppliers/detail`、客户详情 `GET /tenant-customers/detail`，
 * 两个接口的返回体均含 `prepayment_amount`（预存款余额）与 `gift_amount`（赠送金额余额）。
 *
 * 语义澄清（与后端口径一致）：
 * - 这里展示的是**余额**（账户里还剩多少），不是订单本次使用的金额；
 * - 订单主单的 `use_gift_amount` 是 Σ明细行赠送的**派生只读值**，由后端重算回写，前端不传。
 *
 * 写入的是 type==='computed' 的字段，AddTemplate 提交时会排除 computed 字段，不会误传给后端。
 */
async function fillPartyBalances(
  formData: Record<string, any>,
  opts: {
    /** 'supplier' | 'customer'：决定取哪个 ID 与调用哪个详情接口 */
    party: 'supplier' | 'customer'
    /** 预存款余额字段 key */
    prepayKey: string
    /** 赠送余额字段 key */
    giftKey: string
  }
) {
  const idKey = opts.party === 'supplier' ? 'supplier_id' : 'customer_id'
  const id = formData[idKey]
  if (!id) {
    formData[opts.prepayKey] = ''
    formData[opts.giftKey] = ''
    return
  }
  try {
    const res = opts.party === 'supplier'
      ? await getSupplierDetail(String(id))
      : await getCustomerDetail(String(id))
    const data = res?.data as any
    const raw = opts.party === 'supplier' ? data?.supplier : data?.customer
    const detail = Array.isArray(raw) ? (raw[0] || {}) : (raw || {})
    formData[opts.prepayKey] = detail.prepayment_amount ?? '0.00'
    formData[opts.giftKey] = detail.gift_amount ?? '0.00'
  } catch {
    // 无该接口权限或网络异常时不阻塞表单：置空并保留占位
    formData[opts.prepayKey] = ''
    formData[opts.giftKey] = ''
  }
}

/** 已针对"缺货一键生成订货单"弹过提示的产品（旧弹窗方案遗留，现为空置） */
const qtyPromptedProducts = new Set<string>()
void qtyPromptedProducts

/**
 * 销售订单明细"数量"列变更钩子（缺货检测 + 一键生成客户订货单）。
 * When qty > available_stock：询问是否按缺量一键生成客户订货单，确认后跳转预填页。
 * 返回时通过 AddTemplate 的快照恢复机制保留销售订单原有（未保存）状态。
 * @deprecated 已改为行内检测 + 行内按钮（见 onSalesOrderQtyInput / onSalesOrderShortageAction），保留以兼容外部引用
 */
async function onSalesOrderQtyChange(row: Record<string, any>, ctx: any) {
  const qty = Number(row.qty)
  const productId = row.product_id
  if (!productId || !qty || qty <= 0) return

  let available = 0
  try {
    // 可用库存来自产品资料接口（/tenant-products/detail 已扣减采购退货预占量）
    const res = await getProductDetail(productId)
    const raw = Number(res.data?.available_stock)
    available = isNaN(raw) ? 0 : raw
    // 同步刷新明细行「可用库存」列，保持与查询结果一致
    row.available_stock = res.data?.available_stock ?? String(available)
  } catch {
    // 库存查询失败不阻断数量录入
    return
  }
  if (qty <= available) return

  // 缺货：同位产品本次会话只提示一次（旧弹窗方案逻辑，现为空置）
  if (qtyPromptedProducts.has(productId)) return
  qtyPromptedProducts.add(productId)

  const deficit = qty - available
  try {
    await confirmAction(
      `产品「${row.product_name || row.product_code}」当前可用库存 ${available}，订单数量 ${qty} 已超出 ${deficit}。` +
      `是否一键生成客户订货单（订货数量 ${deficit}）？`,
      '库存不足，一键生成订货单',
      { confirmButtonText: '去生单', cancelButtonText: '暂不', type: 'warning' }
    )
  } catch {
    return // 用户暂不处理
  }

  const customerId = ctx.formData?.customer_id
  if (!customerId) {
    ElMessage.warning('生成订货单需先在主表选择客户')
    return
  }

  // 1) 快照销售订单当前编辑/创建状态，供跳转订货单保存返回后恢复
  try {
    const snapshot = JSON.stringify({
      formData: ctx.formData || {},
      dynamicTableData: ctx.dynamicTableData || {},
      activeTab: ctx.activeTab,
    })
    sessionStorage.setItem(`salesOrderEditRestore:salesOrder:${ctx.editId || 'new'}`, snapshot)
  } catch {
    // 序列化失败（如循环引用）则放弃快照恢复
  }

  // 2) 写入客户订货单预填数据（缺量的那一条明细）
  const prefill = {
    customer_id: customerId,
    customer_name: ctx.formData?.customer_name || '',
    items: [
      {
        product_id: productId,
        product_code: row.product_code || '',
        product_name: row.product_name || '',
        unit_id: row.unit_id || undefined,
        unit_name: row.unit_name || undefined,
        qty: deficit,
        project_name: '',
        line_remark: `销售订单缺货补量（订单需 ${qty}，库存 ${available}）`,
      },
    ],
  }
  sessionStorage.setItem('customerOrderPrefillFromSales', JSON.stringify(prefill))

  // 3) 跳转新增客户订货单预填页
  const soId = ctx.editId ? `&soId=${ctx.editId}` : ''
  ctx.router.push(`/sales/customer-order/create?prefill=1&from=salesOrder${soId}`)
}

/** 销售订单审核状态：0=未审核 1=审核通过 2=已反审核 3=审核失败（与后端 SalesAuditStatus 一致） */
export type SalesAuditStatus = 0 | 1 | 2 | 3

/**
 * 序列化角色权限 ID 列表（提交给角色创建/更新接口前的净化）。
 *
 * 背景：权限树是「菜单 → 按钮 → 权限」三级级联，父子联动勾选时父节点 id 会一并
 * 带入表单值，而后端角色接口的 permission_id 只接受权限码，混入结构性节点 id 会报
 * 「权限不存在」。
 * 过滤规则：按「结构性前缀黑名单」剔除（menu_/btn_/module:/page:），其余全部保留。
 * ⚠️ 不能按 perm_ 前缀白名单过滤——权限码并非都以 perm_ 开头
 *（如产品知识库的 knowledge:wms:search），白名单会把整模块权限清空（2026-09-02 实测踩坑）。
 */
/**
 * 角色提交侧序列化：结构性节点 id（menu_/btn_/module:/page:）剔除 + 补全联动码
 * （勾选某页面写权限时自动带出该页查询权限与跨页 deps，兜底「编辑态未触发 check
 * 就直接保存」等路径），最后按当前租户可见全集清洗一次。
 * 存量回显与 expandRolePermissionIds 的跨页 deps 都可能带出模块限制不可见的码
 * （树上不渲染、用户并未勾选），原样提交会被后端 update 以「权限对当前租户不可见
 * （模块限制）」整批驳回——只传用户实际勾选且可见的权限。
 * ⚠️ 不能按 perm_ 前缀白名单过滤——权限码并非都以 perm_ 开头
 *（如产品知识库的 knowledge:wms:search），白名单会把整模块权限清空（2026-09-02 实测踩坑）。
 */
async function serializeVisiblePermissionIds(value: unknown): Promise<string> {
  const list = Array.isArray(value) ? value : (value ? [value] : [])
  const permOnly = expandRolePermissionIds(list.map(String))
    .filter(id => !/^(menu_|btn_|module:|page:)/.test(id))
  return JSON.stringify(await filterVisiblePermissionIds(permOnly))
}

/**
 * 角色创建/更新可能改动登录人自身角色的权限：保存生效后必须强制刷新权限 store，
 * 否则路由守卫/侧边栏仍按旧集合放行，进入已无权限的页面会收到接口 403
 * （表现为「保存成功」与「权限不足」气泡打架 + 列表空白）。
 */
async function refreshPermissionAfterRoleChange<T>(res: T): Promise<T> {
  await usePermissionStore().load(true)
  return res
}

/**
 * 采购订单明细行级提交校验（对齐后端 /tenant-purchase-orders 与 /items/create 的逐条规则：
 * product_id 必填、qty/purchase_price 必填数字、已发货必须填发货日期且格式 YYYY-MM-DD）。
 * 前端先行拦截，避免保存后才收到后端 400（编辑路径还涉及主单/明细双接口，
 * 明细后报错会造成主单已更新、明细未写入的半提交状态，故提交前统一校验）。
 * 比后端略严的口径：qty 必须 > 0（0/负数采购无业务意义）；purchase_price 允许 0（兼容赠品）。
 */
function validatePurchaseOrderItems(items: any[]): void {
  items.forEach((row: any, idx: number) => {
    const label = `第${idx + 1}条明细${row.product_name ? `「${row.product_name}」` : ''}`
    if (!row.product_id) throw Object.assign(new Error(`${label}：请选择产品`), { detailError: { row: idx, key: 'product_name' } })
    const qtyRaw = String(row.qty ?? '').trim()
    if (qtyRaw === '') throw Object.assign(new Error(`${label}：采购数量不能为空`), { detailError: { row: idx, key: 'qty' } })
    const qty = Number(qtyRaw)
    if (Number.isNaN(qty)) throw Object.assign(new Error(`${label}：采购数量必须为数字`), { detailError: { row: idx, key: 'qty' } })
    if (qty <= 0) throw Object.assign(new Error(`${label}：采购数量必须大于0`), { detailError: { row: idx, key: 'qty' } })
    const priceRaw = String(row.purchase_price ?? '').trim()
    if (priceRaw === '') throw Object.assign(new Error(`${label}：采购单价不能为空`), { detailError: { row: idx, key: 'purchase_price' } })
    const price = Number(priceRaw)
    if (Number.isNaN(price)) throw Object.assign(new Error(`${label}：采购单价必须为数字`), { detailError: { row: idx, key: 'purchase_price' } })
    if (price < 0) throw Object.assign(new Error(`${label}：采购单价不能为负数`), { detailError: { row: idx, key: 'purchase_price' } })
    // 行级「使用赠送金额」校验（对齐后端 _enrich_item_row 口径）：
    // 非负、且不得超过本行金额（采购单价 × 采购数量，按行现算粗校验）
    const lineGiftRaw = String(row.line_use_gift_amount ?? '').trim()
    if (lineGiftRaw !== '') {
      const lineGift = Number(lineGiftRaw)
      if (Number.isNaN(lineGift)) throw Object.assign(new Error(`${label}：使用赠送金额必须为数字`), { detailError: { row: idx, key: 'line_use_gift_amount' } })
      if (lineGift < 0) throw Object.assign(new Error(`${label}：使用赠送金额不能为负数`), { detailError: { row: idx, key: 'line_use_gift_amount' } })
      const lineAmount = price * qty
      if (lineGift > lineAmount) {
        throw Object.assign(new Error(`${label}：使用赠送金额（${lineGift.toFixed(2)}）超过本行金额（${lineAmount.toFixed(2)}）`), { detailError: { row: idx, key: 'line_use_gift_amount' } })
      }
    }
    if (Number(row.delivery_status) === 1) {
      const dateRaw = String(row.delivery_date ?? '').trim().slice(0, 10)
      if (!dateRaw) throw Object.assign(new Error(`${label}：已发货，发货日期不能为空`), { detailError: { row: idx, key: 'delivery_date' } })
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) throw Object.assign(new Error(`${label}：发货日期格式错误，仅支持YYYY-MM-DD`), { detailError: { row: idx, key: 'delivery_date' } })
    }
  })
}

async function validatePurchaseSupplierGift(data: Record<string, any>, items: any[]): Promise<void> {
  if (!items.some(row => Number(row?.line_use_gift_amount) > 0)) return
  const supplierId = String(data.supplier_id || '')
  if (!supplierId) throw new Error('请先选择供应商')
  let balance: unknown
  try {
    const res = await getSupplierDetail(supplierId)
    const raw = (res?.data as any)?.supplier
    const supplier = Array.isArray(raw) ? raw[0] : raw
    balance = supplier?.gift_amount
  } catch {
    throw new Error('无法获取供应商赠送余额，请刷新后重试')
  }
  if (String(data.supplier_id || '') !== supplierId) throw new Error('供应商已变更，请重新保存')
  validateSupplierGiftBalance(items, balance)
  data.supplier_gift_balance = balance
}

/**
 * 销售订单明细行「使用赠送金额」提交前校验。
 *
 * 对齐后端 /tenant-sales-orders 与 items/create、items/update 的规则：
 * 1. 非负；
 * 2. 不得超过本行**含税**金额 = 折后单价 × 数量 × (1 + 税率/100)；
 * 3. 应付为 0 的行不可使用赠送。
 *
 * 后端还有一条「行赠送 + 行应摊预存款 ≤ 本行应付」的联合校验，其中"应摊预存款"由后端按
 * 余额与订单金额分摊后计算，前端无法准确还原，故不在前端拦截，留给后端兜底报错。
 */
function validateSalesOrderLineGift(items: any[]): void {
  items.forEach((row: any, idx: number) => {
    const raw = row?.line_use_gift_amount
    if (raw === undefined || raw === null || String(raw).trim() === '') return
    const label = `第${idx + 1}条明细${row.product_name ? `「${row.product_name}」` : ''}`
    const gift = Number(String(raw).trim())
    if (Number.isNaN(gift)) throw new Error(`${label}：使用赠送金额必须为数字`)
    if (gift < 0) throw new Error(`${label}：使用赠送金额不能为负数`)
    if (gift === 0) return
    const qty = Number(row.qty) || 0
    const price = Number(row.discount_price) || 0
    const taxRate = Number(row.tax_rate) || 0
    const grossTaxIncluded = price * qty * (1 + taxRate / 100)
    if (gift > grossTaxIncluded) {
      throw new Error(`${label}：使用赠送金额（${gift.toFixed(2)}）超过本行含税金额（${grossTaxIncluded.toFixed(2)}）`)
    }
    // 应付金额：优先取后端回传的行应收，否则按折后单价现算
    const payable = Number(row.line_receivable_amount)
    const payableFallback = Number.isNaN(payable) || row.line_receivable_amount === undefined || row.line_receivable_amount === ''
      ? price * qty
      : payable
    if (payableFallback <= 0) {
      throw new Error(`${label}：本行应付金额为 ${payableFallback.toFixed(2)}，不可使用赠送金额`)
    }
  })
}

/**
 * 汇总明细行的「使用赠送金额」。
 *
 * 后端口径（2026-09 赠送金额明细级化改造）：主单 `use_gift_amount` 是**派生只读值**，
 * 等于 Σ明细行 `line_use_gift_amount`，由后端每次写操作后重算回写，前端不得作为入参回传。
 * 此处仅用于表单实时展示，最终以接口返回的主单值为准。
 */
function sumLineGiftAmount(items: unknown): string {
  if (!Array.isArray(items)) return '0.00'
  const total = items.reduce((sum: number, row: any) => sum + (Number(row?.line_use_gift_amount) || 0), 0)
  return total.toFixed(2)
}

/**
 * 产品资料提交前行级校验（对齐后端 /tenant-products/sale-prices/create|update 与
 * /suppliers/add 的逐条规则）：价格行客户类型/销售价格必填、价格不得低于最低销售价、
 * 客户类型不重复；关联供应商至少一条且不重复。
 * 新增/编辑均为主接口 + 价格 + 供应商多个接口先后提交，明细在后报 400 会造成
 * 「产品已保存、价格/供应商未写入」的半提交状态，故任何请求前统一拦截。
 */
function validateProductFormTables(data: Record<string, any>, originalSupplierPrices?: Record<string, string | null>, options: { skipSalePrice?: boolean; skipSupplierPrice?: boolean; skipSuppliers?: boolean; maintenancePolicy?: ProductMaintenancePolicy } = {}): void {
  // ── 客户价格行（sale-prices/create :3271-3321 / update :3504-3511 同口径）──
  const salePrices: any[] = data.sale_prices || []
  // 2026-09 价格体系改造：最低销售金额改为**接口直接传入**（毛利由后端按
  // (1 − 出厂价/最低销售金额)×100 反推存储），不再由毛利控制比例计算。
  const minSalePriceRaw = String(data.min_sale_price ?? '').trim()
  const minSalePrice = minSalePriceRaw === '' ? null : Number(minSalePriceRaw)
  const seenTypeIds = new Set<string>()
  salePrices.forEach((row: any, idx: number) => {
    const label = `第${idx + 1}行客户价格${row.customer_type_name ? `「${row.customer_type_name}」` : ''}`
    if (!row.customer_type_id) throw new Error(`${label}：请选择客户类型`)
    if (seenTypeIds.has(row.customer_type_id)) throw new Error(`${label}：客户类型重复，同一客户类型只能绑定一条价格`)
    seenTypeIds.add(row.customer_type_id)
    if (options.skipSalePrice) return
    const priceRaw = String(row.sale_price ?? '').trim()
    if (priceRaw === '' && options.maintenancePolicy?.customer_price_required === false && row.sale_price_id) return
    if (priceRaw === '') throw new Error(`${label}：销售价格不能为空`)
    const price = Number(priceRaw)
    if (!Number.isFinite(price)) throw new Error(`${label}：销售价格必须为有限数字`)
    if (minSalePrice !== null && price < minSalePrice) {
      throw new Error(`${label}：销售价格 ${price} 不得低于最低销售价格 ${minSalePrice.toFixed(2)} 元`)
    }
  })
  // ── 关联供应商行（suppliers/add :2408/:4858 至少一条、重复整体驳回）──
  if (options.skipSuppliers) return
  const suppliers: any[] = (data.product_suppliers || []).filter((s: any) => s.supplier_id)
  if (suppliers.length === 0 && options.maintenancePolicy?.supplier_required !== false) throw new Error('请至少关联一个供应商')
  const seenSupplierIds = new Set<string>()
  suppliers.forEach((s: any, idx: number) => {
    if (seenSupplierIds.has(s.supplier_id)) {
      throw new Error(`第${idx + 1}条供应商「${s.supplier_name || ''}」：重复关联同一供应商`)
    }
    seenSupplierIds.add(s.supplier_id)
    if (options.skipSupplierPrice) return
    // 供应商预设采购价：必填、数字、>0、最多2位小数，不自动舍入。
    const label = `第${idx + 1}条供应商「${s.supplier_name || ''}」`
    const presetRaw = String(s.preset_purchase_price ?? '').trim()
    const normalizePrice = (value: unknown) => String(value ?? '').trim().replace(/^0+(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
    // 编辑保留历史未定价/精度；只校验真正新增或修改的价格，备注修改不强迫补价。
    if (originalSupplierPrices && Object.hasOwn(originalSupplierPrices, s.supplier_id) && normalizePrice(originalSupplierPrices[s.supplier_id]) === normalizePrice(presetRaw)) return
    if (presetRaw === '' && options.maintenancePolicy?.supplier_price_required === false) return
    if (presetRaw === '') throw new Error(`${label}：供应商预设采购价不能为空`)
    if (!/^\d+(\.\d+)?$/.test(presetRaw)) throw new Error(`${label}：供应商预设采购价必须为数字`)
    const presetVal = Number(presetRaw)
    if (!Number.isFinite(presetVal)) throw new Error(`${label}：供应商预设采购价必须为有限数字`)
    if (!(presetVal > 0)) throw new Error(`${label}：供应商预设采购价必须大于0`)
    const dotIdx = presetRaw.indexOf('.')
    if (dotIdx >= 0 && presetRaw.length - dotIdx - 1 > 2) {
      throw new Error(`${label}：供应商预设采购价最多保留2位小数`)
    }
  })
}

/**
 * 销售订单创建下游单据（收款单）的审核前置校验。
 * 仅审核通过（audit_status === 1）允许操作；未审核/已反审核/审核失败一律拦截并提示。
 * 新增态（无 audit_status 字段）视为未审核，同样拦截。
 * 注：缺货「生成订货单」不走此校验（2026-09-17 按需求放开：未审核也可跳转客户订货单预填页）。
 * @returns true=已审核通过可继续；false=被拦截（已提示）
 */
export function ensureSalesOrderAudited(formData?: Record<string, any>): boolean {
  const status = Number(formData?.audit_status ?? 0)
  if (status === 1) return true
  const labelMap: Record<number, string> = { 0: '未审核', 2: '已反审核', 3: '审核失败' }
  const label = labelMap[status] || '未审核'
  showErrorDialog(`当前销售订单为「${label}」状态，需审核通过后才能创建订货单/收款单`)
  return false
}

/**
 * 缺货一键生成客户订货单（支持单行/批量）：确认后按缺量把明细继承到客户订货单预填页。
 * rows 需含 product_id/product_code/product_name/unit_id/unit_name/qty/available_stock。
 */
async function onSalesOrderShortageGenerate(rows: Record<string, any>[], ctx: any) {
  // 不做审核状态门禁：未审核的销售订单也允许「一键生成客户订货单」（补货性质，先订货后审核订单）
  // （2026-09-17 按需求放开，原 ensureSalesOrderAudited 拦截已移除；收款单入口仍保留该门禁）

  // 只保留真正缺货的行（可用库存 < 填入数量）
  const shortageRows = (Array.isArray(rows) ? rows : []).filter((row) => {
    const qty = Number(row.qty)
    return !!row.product_id && qty > 0 && qty > (Number(row.available_stock) || 0)
  })
  if (!shortageRows.length) return

  try {
    await confirmAction(
      `已选择 ${shortageRows.length} 个缺货产品，将按缺量生成一张客户订货单（含 ${shortageRows.length} 条明细）。是否继续？`,
      '库存不足，一键生成订货单',
      { confirmButtonText: '去生单', cancelButtonText: '暂不', type: 'warning' }
    )
  } catch {
    return // 用户暂不处理
  }

  const customerId = ctx.formData?.customer_id
  if (!customerId) {
    ElMessage.warning('生成订货单需先在主表选择客户')
    return
  }

  // 1) 快照销售订单当前编辑/创建状态，供跳转订货单保存返回后恢复
  try {
    const snapshot = JSON.stringify({
      formData: ctx.formData || {},
      dynamicTableData: ctx.dynamicTableData || {},
      activeTab: ctx.activeTab,
    })
    sessionStorage.setItem(`salesOrderEditRestore:salesOrder:${ctx.editId || 'new'}`, snapshot)
  } catch {
    // 序列化失败（如循环引用）则放弃快照恢复
  }

  // 2) 写入客户订货单预填数据：全部缺货行按缺量一次性继承
  const prefill = {
    customer_id: customerId,
    customer_name: ctx.formData?.customer_name || '',
    items: shortageRows.map((row) => {
      const qty = Number(row.qty)
      const available = Number(row.available_stock) || 0
      return {
        product_id: row.product_id,
        product_code: row.product_code || '',
        product_name: row.product_name || '',
        unit_id: row.unit_id || undefined,
        unit_name: row.unit_name || undefined,
        qty: qty - available,
        project_name: '',
        line_remark: `销售订单缺货补量（订单需 ${qty}，库存 ${available}）`,
      }
    }),
  }
  sessionStorage.setItem('customerOrderPrefillFromSales', JSON.stringify(prefill))

  // 3) 跳转新增客户订货单预填页
  const soId = ctx.editId ? `&soId=${ctx.editId}` : ''
  ctx.router.push(`/sales/customer-order/create?prefill=1&from=salesOrder${soId}`)
}

/**
 * 销售订单明细"数量"列输入钩子（缺货检测，行内标红 + 行内「生成订货单」按钮）。
 * 输入即检测（AddTemplate 侧已做 600ms 防抖），停止输入后自动比对可用库存并刷新行内缺货标记；
 * 不再弹窗打断录入，用户点击行内按钮时才确认并跳转生成订货单。
 */
async function onSalesOrderQtyInput(row: Record<string, any>, _ctx: any) {
  const qty = Number(row.qty)
  const productId = row.product_id
  if (!productId) return
  // 数量清空/非法时清除缺货标记
  if (!qty || qty <= 0) {
    row._shortage = false
    row._shortageQty = 0
    return
  }

  let available = Number(row.available_stock)
  // 行上无缓存库存时才请求产品详情（/tenant-products/detail 已扣减采购退货预占量）
  if (isNaN(available) || row.available_stock === undefined || row.available_stock === '') {
    try {
      const res = await getProductDetail(productId)
      const raw = Number(res.data?.available_stock)
      available = isNaN(raw) ? 0 : raw
      // 同步刷新明细行「可用库存」列，保持与查询结果一致
      row.available_stock = res.data?.available_stock ?? String(available)
    } catch {
      // 库存查询失败不阻断数量录入
      return
    }
  }
  const shortage = qty > available
  row._shortage = shortage
  row._shortageQty = shortage ? qty - available : 0
}

/**
 * 角色类型可选项：租客侧仅「主管(MANAGER) / 员工(EMPLOYEE)」，不提供「管理员」。
 * 依据：后端租客侧角色接口走 TENANT_ROLE_TYPE_MAPPING（不含 ADMIN），
 * 传 role_type=ADMIN 会被直接拒绝（403），故前端不再给出该选项。
 */
const ROLE_TYPE_OPTIONS: { label: string; value: string }[] = [
  { label: '主管', value: 'MANAGER' },
  { label: '员工', value: 'EMPLOYEE' },
]

/**
 * 当前是否处于「编辑角色」路由。编辑/详情入口必带 id，新增入口只有 type。
 * 同时拼 hash 与 search，以兼容 hash / history 两种路由模式。
 */
function isRoleEditRoute(): boolean {
  const raw = `${window.location.hash}${window.location.search}`
  const queryStart = raw.indexOf('?')
  if (queryStart < 0) return false
  const params = new URLSearchParams(raw.slice(queryStart + 1))
  return params.get('type') === 'role' && !!params.get('id')
}

/**
 * 角色类型下拉数据源。
 * 存量兼容：编辑/只读查看历史角色时，若当前值不在可选项内（如平台侧建的 ADMIN 角色），
 * 补回该项「仅用于回显」，避免下拉显示英文原值 'ADMIN'。
 * 新增态（无 id）一律只给「主管/员工」，不会把管理员放回可选范围。
 */
function getRoleTypeOptions(): { label: string; value: string }[] {
  if (!isRoleEditRoute()) return ROLE_TYPE_OPTIONS
  let current = ''
  try {
    const raw = sessionStorage.getItem('editData:role')
    const cached = raw ? (JSON.parse(raw) as Record<string, unknown> | null) : null
    current = cached?.role_type === undefined || cached?.role_type === null ? '' : String(cached.role_type)
  } catch {
    current = ''
  }
  return current === 'ADMIN'
    ? [{ label: '管理员', value: 'ADMIN' }, ...ROLE_TYPE_OPTIONS]
    : ROLE_TYPE_OPTIONS
}

/**
 * 计量单位下拉数据源（value = unit_id），产品资料「主计量单位 / 辅助计量单位」共用。
 *
 * 为什么必须走这个函数，而不是各自读 sessionStorage 缓存：
 * AddTemplate.loadTreeData 用 **forEach 同步遍历**全部 tab 的字段，把每个 loadOptions()
 * 丢进 promises 后统一 Promise.allSettled。若辅助单位只 `sessionStorage.getItem` 读缓存，
 * 它会在主单位的 `await getProductUnitList()` 尚未返回、缓存还没写时就同步读完，
 * 于是「读」跑在「写」前面 → 首次进入页面（缓存冷）辅助单位下拉为空。
 * 而 AddTemplate 对 select 的回显兜底只在 fieldOptions 里找得到选项，空数组 ⇒ 一并失效。
 *
 * 用模块级 Promise 单例而非裸请求：
 * ① 同页多字段共用一次请求，不因并发而重复打接口；
 * ② 两个字段都拿到**同一个** Promise，无论 forEach 顺序如何，读到的都是请求完成后的结果，
 *    彻底不依赖「谁先跑」。
 *
 * 失败时回退读缓存，保证接口 403/网络抖动时下拉不至于完全空白（可能拿到旧值，但好过空）。
 */
const PRODUCT_UNIT_OPTIONS_CACHE_KEY = 'optionsCache:productUnit'
let productUnitOptionsPromise: Promise<{ label: string; value: string }[]> | null = null

function loadProductUnitOptions(): Promise<{ label: string; value: string }[]> {
  if (!productUnitOptionsPromise) {
    productUnitOptionsPromise = (async () => {
      try {
        // page_size=100 是后端上限（tenant_product_management._get_page_size_from_request
        // 接受 1~100，超出会静默回退默认 20），不传则只拿到前 20 条，单位多时下拉会被截断。
        const res = await getProductUnitList({ page: 1, page_size: 100 })
        const opts = (res.data?.unit || []).map(u => ({ label: u.unit_name, value: u.unit_id }))
        sessionStorage.setItem(PRODUCT_UNIT_OPTIONS_CACHE_KEY, JSON.stringify(opts))
        return opts
      } catch {
        const raw = sessionStorage.getItem(PRODUCT_UNIT_OPTIONS_CACHE_KEY)
        if (!raw) return []
        try {
          const cached = JSON.parse(raw)
          return Array.isArray(cached) ? cached : []
        } catch {
          return []
        }
      } finally {
        // 允许下次进页面重新拉取（单位可能刚被新增），但不影响本轮已返回给各字段的引用
        productUnitOptionsPromise = null
      }
    })()
  }
  return productUnitOptionsPromise
}

/**
 * 计量单位下拉数据源（value = unit_name），售后服务单「计量单位」用。
 *
 * 与 loadProductUnitOptions **必须分开缓存**：那个的 value 是 unit_id，这里要的是 unit_name。
 * 二者曾共用 optionsCache:productUnit 一个 key，谁后跑谁覆盖——
 * 产品页后跑会让售后单把 unit_xxx 当单位名提交，售后单后跑会让产品主单位下拉的 value 全错。
 */
const PRODUCT_UNIT_NAME_OPTIONS_CACHE_KEY = 'optionsCache:productUnitByName'
let productUnitNameOptionsPromise: Promise<{ label: string; value: string }[]> | null = null

function loadProductUnitNameOptions(): Promise<{ label: string; value: string }[]> {
  if (!productUnitNameOptionsPromise) {
    productUnitNameOptionsPromise = (async () => {
      try {
        const res = await getProductUnitList({ page: 1, page_size: 100 })
        const opts = (res.data?.unit || []).map(u => ({ label: u.unit_name, value: u.unit_name }))
        sessionStorage.setItem(PRODUCT_UNIT_NAME_OPTIONS_CACHE_KEY, JSON.stringify(opts))
        return opts
      } catch {
        const raw = sessionStorage.getItem(PRODUCT_UNIT_NAME_OPTIONS_CACHE_KEY)
        if (!raw) return []
        try {
          const cached = JSON.parse(raw)
          return Array.isArray(cached) ? cached : []
        } catch {
          return []
        }
      } finally {
        productUnitNameOptionsPromise = null
      }
    })()
  }
  return productUnitNameOptionsPromise
}

/**
 * 管理员编辑场景：详情加载时的邮箱/手机号快照。
 * 用途——提交时判断「联系方式是否真的被改动」：未改动就不放进 payload。
 * 后端对「传原值」会判定未变更而跳过，但传历史遗留的异常格式值会先撞 422 格式校验，
 * 前端先行过滤可避免「只改了姓名却报手机号格式错」这类无意义失败。
 */
let adminContactSnapshot: { email: string; mobile: string; externalCode: string } = {
  email: '', mobile: '', externalCode: '',
}

/**
 * 读取当前地址栏 query 参数（同时拼 hash 与 search，兼容 hash / history 两种路由模式）。
 *
 * 为什么需要它：`SceneConfig.loadDetail(id, cached)` 拿不到路由上下文，但有些场景的**必填入参**
 * 必须跨「实例重建」活下来（如 personnel 的 org_id，详见 resolvePersonnelOrgId），
 * 这类值只能落在 URL 上。与 isRoleEditRoute 用同一套解析口径。
 */
function readLocationQuery(key: string): string {
  const raw = `${window.location.hash}${window.location.search}`
  const queryStart = raw.indexOf('?')
  if (queryStart < 0) return ''
  return (new URLSearchParams(raw.slice(queryStart + 1)).get(key) || '').trim()
}

/**
 * 解析「编辑员工」详情接口所需的 org_id。
 *
 * 背景：`GET /tenant-users/detail` 把 org_id 当作**入参**（后端用它圈定组织子树：
 * `_get_org_root(org_code)` → 收集子孙组织 → 在该子树内按 user_id 查），
 * 所以不存在"先调某个接口拿到 org_id、再调详情"的常规路径——组织树接口只返回组织、
 * 不含「员工 → 组织」归属；query 接口同样需要 org_id（鸡生蛋）。
 * 因此前端按三级取值：
 *  ① URL query（Personnel.handleEdit 写入）：刷新 / HMR / 新标签 / 实例重建后仍在 —— 主来源；
 *  ② 列表行一次性缓存 `editData:personnel`：从列表点进来的常规路径；
 *  ③ 兜底反查：search 接口**不需要 org_id** 且返回行含 org_id，可用唯一列 user_id 精确命中。
 *     注意该接口会排除拥有管理员角色的员工，故仅作 best-effort：silent（不弹全局 toast）+ 失败即忽略。
 *
 * ⚠️ 原实现只有 ②，且 `|| ''` 把空值直接放行 → 任何缓存缺失场景都会以 `org_id=` 空串请求，
 *    被后端 `TenantUserQueryRequest.org_id: Field(..., min_length=1)` 在参数校验层 422。
 */
async function resolvePersonnelOrgId(userId: string, cached?: Record<string, any> | null): Promise<string> {
  const fromUrl = readLocationQuery('org_id')
  if (fromUrl) return fromUrl
  const fromCache = String(cached?.org_id ?? '').trim()
  if (fromCache) return fromCache
  try {
    const res = await searchUsers(
      {
        search_field: JSON.stringify(['user_id']),
        search_value: JSON.stringify({ user_id: userId }),
        page: 1,
        page_size: 1,
      },
      { silent: true },
    )
    return String(res.data.user?.[0]?.org_id ?? '').trim()
  } catch {
    return ''
  }
}

/**
 * 塑料盒「指定长度」可维护性判定（与后端 update 守卫一一对应，2026-10-13 定稿）：
 * - stock：盒内有库存（box_stock_qty>0）→ 后端禁止变更长度（D7 既有守卫）；
 * - unbound：未绑定产品（product_id 为空）→ 后端禁止设置长度；
 * - invalid：product_id 有值但绑定产品展示信息全空（产品行缺失/跨租户残留）→ 后端判定已失效；
 * - editable：绑定有效产品 → 允许维护（清空 = 传 '0' 解除指定）。
 *
 * 注意：软删产品（deleted_flag=1）在详情里仍返回产品展示名，前端无法识别，
 * 会落到 editable——此时由后端 400「该塑料盒绑定的产品已失效」兜底（文案自动透显）。
 */
type PlasticBoxLengthState = 'stock' | 'unbound' | 'invalid' | 'editable'

function plasticBoxLengthState(formData: Record<string, any>): PlasticBoxLengthState {
  if (Number(formData.box_stock_qty) > 0) return 'stock'
  const productId = String(formData.product_id ?? '').trim()
  if (!productId) return 'unbound'
  if (formData.product_binding_valid === false) return 'invalid'
  const hasProductInfo = !!(formData.product_name || formData.product_code || formData.product_item_no)
  return hasProductInfo ? 'editable' : 'invalid'
}

/** 字段禁用态的原因说明（文案与后端 400 原文对齐，禁用态控件不显示 placeholder，靠这里给出可见原因） */
function plasticBoxLengthHint(formData: Record<string, any>): string {
  switch (plasticBoxLengthState(formData)) {
    case 'stock':
      return '盒内有库存，禁止修改指定长度'
    case 'unbound':
      return '该塑料盒未绑定产品，禁止设置指定长度（长度由 PDA 扫码绑定产品时设置）'
    case 'invalid':
      return '该塑料盒绑定的产品已失效，禁止设置指定长度'
    default:
      return `输入按产品辅助长度单位 ${formData.product_assist_unit_name || formData.product_assist_unit_code || '未配置（请先维护）'} 解释；最多六位小数。原盒单位 ${formData.spec_length_unit || '未指定'}；0 或留空解除指定。`
  }
}

const formConfigMap: Record<string, SceneConfig> = {
  personnel: {
    title: '新增用户',
    editTitle: '编辑用户',
    type: 'personnel',
    module: 'system/personnel',
    successRoute: '/system/personnel',
    labelWidth: '110px',
    loadDetail: async (id, cached) => {
      const orgId = await resolvePersonnelOrgId(id, cached)
      if (!orgId) {
        // 宁可明确报错，也不把空串发给后端（`org_id=` 必 422 string_too_short，
        // 用户只能看到「查询员工详情失败」这种定位不到原因的文案）。
        // 置 __handledMessage 与项目错误收敛口径一致：AddTemplate 只 console.warn，
        // 不再叠一条「加载数据失败」；详情未成功加载时禁止保存，不使用列表行兜底。
        showErrorDialog('缺少组织信息，无法加载员工详情，请返回「人事资料管理」列表重新进入')
        const err = new Error('缺少组织信息，无法加载员工详情') as Error & { __handledMessage?: boolean }
        err.__handledMessage = true
        throw err
      }
      const res = await getUserDetail({ org_id: orgId, user_id: id })
      const user = res.data.user?.[0]
      if (!user) return {}
      return { ...user, password: '******' }
    },
    submitCreate: (data) => createUser(data as unknown as UserCreatePayload),
    submitUpdate: (id, data) => {
      const payload: ManagedUserUpdatePayload = {
        target_user_id: id,
        // 后端 external_code 自 2026-11-27 起为可选（不传=保留原值）；
        // 表单「员工代号」字段持当前值，有值即原样回传，未填则不提交以免清空库内编号
        external_code: String(data.external_code ?? '').trim() || undefined,
        user_name: data.user_name,
        org_id: data.org_id,
        post_id: data.post_id,
        role_id: data.role_id,
        user_type: data.user_type,
        sort_no: data.sort_no,
        status: data.status,
      }
      return updateManagedUser(payload)
    },
    tabs: [
      {
        label: '用户信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'user_name', label: '员工姓名', type: 'input', required: true, placeholder: '请输入员工姓名', span: 8 },
          // 员工代号（external_code）：与外部系统对照用，后端 TenantCreateUserRequest 必传、租户内未删唯一
          { key: 'external_code', label: '员工代号', type: 'input', required: true, requiredInEdit: false, placeholder: '请输入员工代号', span: 8 },
          { key: 'password', label: '初始密码', type: 'input', required: true, placeholder: '至少6位', span: 8, hiddenInEdit: true, rules: [{ min: 6, message: '密码至少6位', trigger: 'blur' }] },
          { key: 'sort_no', label: '排序编号', type: 'number', defaultValue: 0, span: 8 },
          { key: 'mobile', label: '手机号码', type: 'input', required: true, requiredInEdit: false, placeholder: '请输入手机号码', span: 8, disabledInEdit: true, rules: [{ pattern: /^1[3-9]\d{9}$/, message: '请输入正确的手机号码', trigger: 'blur' }] },
          { key: 'email', label: '电子邮箱', type: 'input', required: true, requiredInEdit: false, placeholder: '请输入电子邮箱', span: 8, disabledInEdit: true, rules: [{ pattern: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/, message: '请输入正确的邮箱格式', trigger: 'blur' }] },
          { key: 'user_type', label: '用户类型', type: 'select', required: true, requiredInEdit: false, placeholder: '请选择用户类型', span: 8, options: [], loadOptions: async () => { try { return await getUserTypeOptions() } catch { return [] } } },
          { key: 'status', label: '状态', type: 'select', defaultValue: 1, span: 8, options: [{ label: '启用', value: 1 }, { label: '禁用', value: 0 }] },
          { key: 'section-org', label: '组织与岗位', type: 'section', span: 24 },
          { key: 'org_id', label: '所属组织', type: 'tree-select', required: true, placeholder: '请选择所属组织', span: 12, checkStrictly: true, treeProps: { label: 'name', children: 'children', value: 'org_code' }, treeData: [], loadTreeData: async () => { const res = await getOrgTreeAll(); return res.data.org || [] } },
          // fallbackLabelKey：岗位下拉拿不到/匹配不上时用详情里的 post_name 兜底显示，
          // 不能把内部编码（post_xxx）直接暴露给用户（见 FieldConfig.fallbackLabelKey）
          { key: 'post_id', label: '所属岗位', type: 'select', required: true, requiredInEdit: false, placeholder: '请选择岗位', span: 12, fallbackLabelKey: 'post_name', options: [], loadOptions: async () => { try { const res = await getPostAll(); return res.data.map(p => ({ label: p.name, value: p.id })) } catch { return [] } } },
          { key: 'section-role', label: '角色分配', type: 'section', span: 24 },
          // 同一类问题：角色下拉拿不到时用详情里的 role_name 兜底，避免显示 role_xxx 编码
          { key: 'role_id', label: '绑定角色', type: 'select', required: true, placeholder: '请选择角色', span: 12, fallbackLabelKey: 'role_name', options: [], loadOptions: async () => { try { const res = await getRoleAll(); return res.data.map((r: any) => ({ label: r.name, value: r.id })) } catch { return [] } } },
        ]
      }
    ]
  },
  position: {
    title: '新增岗位',
    editTitle: '编辑岗位',
    type: 'position',
    module: 'system/position',
    successRoute: '/system/position',
    labelWidth: '100px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getPostDetail(id)
      const p = res.data.post?.[0]
      if (!p) return {}
      return {
        post_name: p.post_name,
        post_code: p.post_code,
        post_category: p.post_category || undefined,
        sort_no: p.sort_no,
        status: p.status,
        remark: p.remark || '',
      }
    },
    submitCreate: (data) => createPost({
      post_name: String(data.post_name ?? ''),
      post_category: data.post_category || undefined,
      sort_no: Number(data.sort_no ?? 0) || 0,
      remark: data.remark || undefined,
    }),
    submitUpdate: (id, data) => updatePost({
      post_id: id,
      post_name: data.post_name || undefined,
      post_category: data.post_category || undefined,
      sort_no: (data.sort_no === '' || data.sort_no === undefined) ? undefined : Number(data.sort_no),
      status: (data.status === '' || data.status === undefined) ? undefined : Number(data.status),
      remark: data.remark ?? undefined,
    }),
    tabs: [
      {
        label: '岗位信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'post_name', label: '岗位名称', type: 'input', required: true, placeholder: '请输入岗位名称', span: 12 },
          // 岗位编码（post_code）由后端自动生成、是业务主键，不面向用户展示：
          // 列表页已隐藏该列（见 Position.vue「不面向用户展示」注释），此处与角色编码
          // （role_code，见下方 visible 写法）保持同一范式——仅新增态给一个「系统自动生成」
          // 的禁用占位，编辑/详情态不再把 post_1790066546660173345 这类内部编号暴露给用户。
          { key: 'post_code', requiredInEdit: true, label: '岗位编码', type: 'input', disabled: true, placeholder: '系统自动生成', span: 12, visible: (formData: Record<string, any>) => !formData.post_code },
          { key: 'post_category', requiredInEdit: true, label: '岗位分类', type: 'select', required: true, filterable: true, clearable: true, placeholder: '请选择岗位分类', options: [], loadOptions: async () => { try { return await getPostCategoryOptions() } catch { return [] } }, span: 12 },
          { key: 'sort_no', label: '排序号', type: 'number', defaultValue: 0, span: 12 },
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '停用', value: 0 }
          ], span: 12 },
          { key: 'remark', label: '备注信息', type: 'textarea', placeholder: '请输入备注信息', rows: 3, span: 24 }
        ]
      }
    ]
  },
  organization: {
    title: '新增机构',
    editTitle: '编辑机构',
    type: 'organization',
    module: 'system/organization',
    successRoute: '/system/organization',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getOrgDetail(id)
      if (!res.data.org || res.data.org.org_code !== id) throw new Error('机构详情与当前页面不一致，请重新打开编辑页')
      return res.data.org as unknown as Record<string, any>
    },
    // 创建资料可选；更新只发送相对已加载详情发生变化的字段。
    submitCreate: (data) => createOrg({
      org_name: data.org_name,
      org_full_name: data.org_full_name,
      sort_no: data.sort_no,
      org_type: data.org_type,
      parent_id: data.parent_id,
      leader_name: data.leader_name,
      contact_address: data.contact_address,
      email: data.email,
      post_code: data.post_code,
      remark: data.remark,
      status: data.status
    }),
    submitUpdate: async (id, data, _files, context) => {
      const changes = organizationChanges(id, data, context?.originalData ?? {})
      if (Object.keys(changes).length === 1) return
      return updateOrg({ ...changes, org_id: id })
    },
    tabs: [
      {
        label: '机构信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'parent_id', label: '上级机构', type: 'tree-select', placeholder: '不选则为顶级机构', span: 12, checkStrictly: true, treeProps: { label: 'name', children: 'children', value: 'org_code' }, loadTreeData: async () => { const res = await getOrgTreeAll(); return res.data.org || [] } },
          { key: 'org_name', label: '机构简称', type: 'input', required: true, placeholder: '请输入机构简称', span: 12, rules: [{ whitespace: true, required: true, message: '机构简称不能为空' }, { max: 100, message: '机构简称不能超过100个字符' }] },
          { key: 'org_full_name', label: '机构全称', type: 'input', placeholder: '选填', span: 12, rules: [{ max: 200, message: '机构全称不能超过200个字符' }] },
          { key: 'org_type', label: '机构类型', type: 'select', required: true, placeholder: '请选择机构类型', filterable: true, loadOptions: getOrgTypeOptions, span: 12 },
          { key: 'sort_no', label: '排序号', type: 'number', defaultValue: 0, min: 0, span: 12, rules: [{ type: 'integer', min: 0, message: '排序号必须为不小于0的整数' }] },
          { key: 'leader_name', label: '负责人', type: 'input', placeholder: '选填', span: 12, rules: [{ max: 64, message: '负责人不能超过64个字符' }] },
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '停用', value: 0 }
          ], span: 12 },
          { key: 'section-detail', label: '详细信息', type: 'section', span: 24 },
          { key: 'contact_address', label: '联系地址', type: 'input', placeholder: '选填', span: 12, rules: [{ max: 255, message: '联系地址不能超过255个字符' }] },
          { key: 'email', label: '电子邮箱', type: 'input', placeholder: '选填', span: 12, rules: [{ type: 'email', transform: (value: unknown) => String(value ?? '').trim(), message: '邮箱格式不正确', trigger: 'blur' }] },
          { key: 'post_code', label: '邮政编码', type: 'input', placeholder: '选填', span: 12, rules: [{ max: 20, message: '邮政编码不能超过20个字符' }] },
          { key: 'remark', label: '备注信息', type: 'textarea', placeholder: '选填，清空后保存可删除原备注', rows: 3, span: 24, rules: [{ max: 500, message: '备注不能超过500个字符' }] }
        ]
      }
    ]
  },
  role: {
    title: '新增角色',
    editTitle: '编辑角色',
    // 系统角色（is_system=1）租客侧只读，由角色管理页以 readonly=1 打开查看详情
    detailTitle: '角色详情',
    type: 'role',
    module: 'system/role',
    successRoute: '/system/roles',
    labelWidth: '100px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getRoleDetail(id)
      const role = res.data.role[0]
      if (!role) throw new Error('角色不存在')
      // permission_id 后端返回 str | string[] | null，统一成数组以供多选回显
      const rawList = normalizeRolePermissionIdList((role as any).permission_id)
      // 存量绑定可能残留对当前租户不可见（模块限制）或已下架的权限码：树上不渲染、
      // 看似未勾选，但留在表单值里会在保存时整包回传，被后端 update 以
      // 「权限对当前租户不可见（模块限制）」驳回。回显前按可见全集清洗，
      // 保证「看到的勾选项」=「保存提交项」（不可见存量绑定就此收敛清除）
      const visibleList = await filterVisiblePermissionIds(rawList)
      // 回显时也做一次补全，保证「看到的勾选项」与「保存后生效的权限」一致
      const permission_id = expandRolePermissionIds(visibleList)
      return { ...(role as unknown as Record<string, any>), permission_id } as Record<string, any>
    },
    submitCreate: async (data) => createRole({
      role_name: data.role_name,
      role_type: data.role_type,
      sort_no: Number(data.sort_no) || 0,
      status: data.status === '' || data.status === undefined ? 1 : Number(data.status),
      remark: data.remark || undefined,
      permission_id: await serializeVisiblePermissionIds(data.permission_id),
    } as RoleCreatePayload).then(refreshPermissionAfterRoleChange),
    submitUpdate: async (id, data) => updateRole(id, {
      role_id: id,
      role_name: data.role_name,
      role_type: data.role_type,
      permission_id: await serializeVisiblePermissionIds(data.permission_id),
      sort_no: data.sort_no === '' || data.sort_no === undefined ? undefined : Number(data.sort_no),
      status: data.status === '' || data.status === undefined ? 1 : Number(data.status),
      remark: data.remark || undefined,
    } as RoleUpdatePayload).then(refreshPermissionAfterRoleChange),
    tabs: [
      {
        label: '角色信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'role_name', label: '角色名称', type: 'input', required: true, placeholder: '请输入角色名称', span: 8 },
          // 角色编码由后端在保存后自动生成，前端仅展示占位、禁止手工输入（与岗位编码 post_code 同范式）
          { key: 'role_code', label: '角色编码', type: 'input', placeholder: '保存后自动生成', span: 8, disabled: true, visible: (formData: Record<string, any>) => !formData.role_code },
          // 租客侧只允许「主管/员工」：与后端 TENANT_ROLE_TYPE_MAPPING 对齐（传 ADMIN 会被 403 拒绝）
          { key: 'role_type', label: '角色类型', type: 'select', required: true, placeholder: '请选择角色类型', options: ROLE_TYPE_OPTIONS, loadOptions: async () => getRoleTypeOptions(), span: 8 },
          { key: 'sort_no', label: '排序号', type: 'number', defaultValue: 0, span: 8 },
          { key: 'is_system', label: '系统角色', type: 'radio', defaultValue: 0, options: [
            { label: '是', value: 1 as any }, { label: '否', value: 0 as any }
          ], span: 8, visible: (formData: Record<string, any>) => !!formData.is_system },
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '停用', value: 0 }
          ], span: 8 },
          {
            // 内联勾选树（默认收起），替代原 tree-select 下拉输入框
            key: 'permission_id', label: '权限设置', type: 'tree',
            span: 24, defaultValue: [], treeData: [],
            treeProps: { label: 'label', children: 'children', value: 'id' }, checkStrictly: false,
            // 后端 TenantCreateRoleRequest/TenantUpdateRoleRequest 的 permission_id 必填：
            // 不勾权限直接提交会返回 permission_id.str / permission_id.list[str] 的英文校验错误，
            // 被请求层原样拼进气泡（开发者术语外露），故在表单层拦住并给出可读提示
            rules: [{
              required: true,
              message: '请至少为角色勾选一项权限',
              trigger: [],
              validator: (_rule: unknown, value: unknown, callback: (err?: Error) => void) => {
                const ids = (Array.isArray(value) ? value : value ? [value] : [])
                  .map(String)
                  .filter(id => !!id && !/^(menu_|btn_|module:|page:)/.test(id))
                if (ids.length) callback()
                else callback(new Error('请至少为角色勾选一项权限'))
              },
            }],
            // 数据源切换：平台权限（WMS_PLATFORM）与扫码枪权限（WMS_SCANNER）分属两个后端体系
            ownerSwitch: true,
            treeHint: (owner) => owner === 'WMS_PLATFORM' ? getRolePermissionModeHint(useTradeModeStore().mode) : '',
            // 联动：勾中某页面的写权限时自动带出该页面的查询权限与跨页依赖（deps），
            // 避免只给写权限导致页面不可见（严格语义下）或表单选项/选单弹窗 403。
            // 入参 ids 是 AddTemplate 差量记账后的「用户显式勾选集」（非树当前勾选态），
            // 保证取消勾选页面节点时联动补出的码随之清除（不会反复补回导致无法取消）
            expandCheckedIds: (ids: string[]) => expandRolePermissionIds(ids),
            loadTreeData: async (owner = 'WMS_PLATFORM') => {
              try {
                // 角色绑定树需展示租客级全部可分配权限（与登录人角色无关），故用 visible-permissions；
                // 登录后的页面级过滤用 my-permissions（见 stores/permission.ts）
                const tradeMode = useTradeModeStore()
                const [res] = await Promise.all([
                  getVisiblePermissions(owner),
                  owner === 'WMS_PLATFORM' ? tradeMode.load(true) : Promise.resolve(),
                ])
                if (owner === 'WMS_SCANNER') {
                  // 扫码枪权限无平台页面映射，保留原 菜单→按钮→权限 结构
                  return res.data
                }
                // 平台权限按「模块 → 页面 → 该页面全部接口」重排（见 permissionTreeGrouping.ts）：
                // 叶子仍是 perm_code，落库/回显/联动逻辑不变；未登记页面的权限兜底挂「其他权限」
                return groupRolePermissionTree(res.data, tradeMode.mode)
              } catch { return [] }
            }
          },
          { key: 'remark', label: '备注信息', type: 'textarea', placeholder: '请输入备注信息', rows: 3, span: 24 }
        ]
      }
    ]
  },
  admin: {
    title: '管理员信息',
    editTitle: '编辑管理员',
    // 非本人的管理员行由管理员列表页以 readonly=1 打开（只读查看详情）
    detailTitle: '管理员详情',
    type: 'admin',
    module: 'system/admin',
    successRoute: '/system/admin',
    labelWidth: '100px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      // 后端无详情接口，通过搜索接口按 user_id 查单条数据；
      // 行数据字段即 sys_user 列（含 external_code / sort_no），整体回显，无需字段名映射。
      const res = await searchAdmins({
        search_field: JSON.stringify(['user_id']),
        search_value: JSON.stringify({ user_id: id })
      })
      const row = (res.data.user || [])[0]
      if (!row) throw new Error('管理员不存在')
      // 记录原值：编辑页据此把「已绑定」的邮箱/手机号置灰、并按需隐藏外部编号；
      // 提交时据此回传未在页面上暴露的字段（外部编号）
      const raw = row as unknown as Record<string, unknown>
      adminContactSnapshot = {
        email: String(raw.email ?? '').trim().toLowerCase(),
        mobile: String(raw.mobile ?? '').trim(),
        externalCode: String(raw.external_code ?? '').trim(),
      }
      return { ...(row as unknown as Record<string, unknown>) } as Record<string, any>
    },
    /*
     * 写操作复用员工级接口：`tenant-admin-users` 只有 GET list/search，没有专有写端点，
     * 旧的 `PUT /api/v1/tenant-admin-users/{id}` 后端不存在（调用必 404），已废弃。
     * POST /tenant-users/profile/update 的约束：
     *   - target_user_id 必传；external_code 自 2026-11-27 起可选（不传=保留原值），
     *     传入时租户内未删唯一（排除自身）；
     *   - email/mobile 仅本人可在「当前未绑定」时首次设置；已绑定时后端会 400
     *     「已绑定，如需更换请通过个人中心的验证码流程操作」→ 前端已把这两个字段置灰
     *     （disabledInEditWhen），并在下方 hint 说明原因；
     *   - 本页只允许改自己（Admin.vue 已把其他管理员行的编辑/启停入口置灰），
     *     后端另有「普通管理员不得改高级管理员」「高级管理员之间不可互改」兜底。
     * 本页表单只暴露「姓名 / 邮箱 / 手机号 / 排序号」四个可改字段；
     * 外部编号不在页面上，由下方 submitUpdate 用详情原值静默回传。
     * 无 submitCreate：后端不提供「新增管理员」端点，前端新增入口已下线（Admin.vue :show-add="false"）。
     */
    submitUpdate: (id: string, data: Record<string, any>) => {
      const payload: ManagedUserUpdatePayload = {
        target_user_id: id,
        // 外部编号：页面不暴露（本人无权维护），用详情原值静默回传；
        // 原值为空时不再强制补录——不传即由后端保留原值。
        external_code: String(adminContactSnapshot.externalCode || data.external_code || '').trim() || undefined,
        user_name: String(data.user_name ?? '').trim() || undefined,
        sort_no: (data.sort_no === '' || data.sort_no === undefined || data.sort_no === null)
          ? undefined
          : Number(data.sort_no),
      }
      // 联系方式：空值不提交（后端对空串报「不得为空值」）；
      // 与详情原值相同也不提交——已绑定字段前端已置灰，未改动即无需回传，
      // 同时避免历史遗留的异常格式值撞后端 422 格式校验。
      const email = String(data.email ?? '').trim()
      if (email && email.toLowerCase() !== adminContactSnapshot.email) payload.email = email
      const mobile = String(data.mobile ?? '').trim()
      if (mobile && mobile !== adminContactSnapshot.mobile) payload.mobile = mobile
      return updateManagedUser(payload)
    },
    tabs: [
      {
        label: '管理员信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          // 登录账号不开放修改（profile/update 无对应入参）
          { key: 'login_name', label: '登录账号', type: 'input', placeholder: '登录账号不支持修改', span: 8, disabledInEdit: true },
          { key: 'user_name', label: '姓名', type: 'input', required: true, placeholder: '请输入姓名', span: 8 },
          /*
           * 外部编号：不属于「本人可自主修改」的字段（本页只开放 姓名/邮箱/手机号/排序号），
           * 平时不应出现在页面上。
           * 后端 update 自 2026-11-27 起把它改为**可选**（不传=保留原值），
           * 因此已有编号 → 页面不渲染该字段，提交时由 submitUpdate 用详情原值静默回传；
           * 编号为空 → 仍可在此一次性补录，不补录也不影响保存。
           */
          {
            key: 'external_code', label: '外部编号', type: 'input', span: 8,
            placeholder: '手动录入，租户内唯一（可留空）',
            visible: (f) => !String(f.external_code ?? '').trim(),
            hint: '当前账号尚未登记外部编号，可在此补录（留空则保留原值）',
          },
          /*
           * 邮箱/手机号：后端仅允许「本人 + 当前未绑定」时首次设置，已绑定再改会 400
           * 「已绑定，如需更换请通过个人中心的验证码流程操作」。
           * 故按当前值动态置灰（有值 = 已绑定 = 不可改），并在下方 hint 给出原因与去处，
           * 不让用户点下去才撞报错。
           */
          {
            key: 'email', label: '电子邮箱', type: 'input', span: 8,
            placeholder: '未绑定时可设置',
            disabledInEditWhen: (f) => !!String(f.email ?? '').trim(),
            hint: (f) => String(f.email ?? '').trim()
              ? '邮箱已绑定，如需更换请到「个人中心」通过验证码流程操作'
              : '当前未绑定，可在此首次设置',
            rules: [{ pattern: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/, message: '请输入正确的邮箱格式', trigger: 'blur' }],
          },
          {
            key: 'mobile', label: '手机号码', type: 'input', span: 8,
            placeholder: '未绑定时可设置',
            disabledInEditWhen: (f) => !!String(f.mobile ?? '').trim(),
            hint: (f) => String(f.mobile ?? '').trim()
              ? '手机号已绑定，如需更换请到「个人中心」通过验证码流程操作'
              : '当前未绑定，可在此首次设置',
            rules: [{ pattern: /^1[3-9]\d{9}$/, message: '请输入正确的手机号码', trigger: 'blur' }],
          },
          { key: 'sort_no', label: '排序号', type: 'number', defaultValue: 0, span: 8 },
          // 状态启停走列表页行内操作，不在本表单修改（后端入口同为 profile/update）
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, disabledInEdit: true, options: [
            { label: '启用', value: 1 }, { label: '停用', value: 0 }
          ], span: 8 }
        ]
      }
    ]
  },
  params: {
    title: '新增参数',
    editTitle: '编辑参数',
    type: 'params',
    module: 'system/param',
    successRoute: '/system/params',
    labelWidth: '100px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getParamDetail(id)
      return res.data
    },
    submitCreate: (data) => createParam(data),
    submitUpdate: (id, data) => updateParam(id, data),
    tabs: [
      {
        label: '参数信息',
        fields: [
          { key: 'paramName', label: '参数名称', type: 'input', required: true, placeholder: '请输入参数名称', span: 12 },
          { key: 'paramKey', label: '参数键名', type: 'input', required: true, placeholder: '请输入参数键名', span: 12 },
          { key: 'paramValue', label: '参数键值', type: 'textarea', required: true, placeholder: '请输入参数键值', rows: 4, span: 24 },
          { key: 'isSystem', label: '系统参数', type: 'radio', defaultValue: false, options: [
            { label: '是', value: true as any }, { label: '否', value: false as any }
          ], span: 12 },
          { key: 'remark', label: '参数描述', type: 'textarea', placeholder: '请输入参数描述', rows: 3, span: 24 }
        ]
      }
    ]
  },
  dict: {
    title: '新增字典',
    editTitle: '编辑字典',
    type: 'dict',
    module: 'system/dict',
    successRoute: '/system/dict',
    labelWidth: '100px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getDictDetail(id)
      return res.data
    },
    submitCreate: (data) => createDict(data),
    submitUpdate: (id, data) => updateDict(id, data),
    tabs: [
      {
        label: '字典信息',
        fields: [
          { key: 'name', label: '字典名称', type: 'input', required: true, placeholder: '请输入字典名称', span: 12 },
          { key: 'type', label: '字典类型', type: 'input', required: true, placeholder: '请输入字典类型', span: 12 },
          { key: 'isSystem', label: '系统字典', type: 'radio', defaultValue: false, options: [
            { label: '是', value: true as any }, { label: '否', value: false as any }
          ], span: 12 },
          { key: 'status', label: '状态', type: 'radio', defaultValue: '正常', options: [
            { label: '正常', value: '正常' }, { label: '停用', value: '停用' }
          ], span: 12 },
          { key: 'remark', label: '备注信息', type: 'textarea', placeholder: '请输入备注信息', rows: 3, span: 24 }
        ]
      }
    ]
  },
  area: {
    title: '新增行政区划',
    editTitle: '编辑行政区划',
    type: 'area',
    module: 'system/area',
    successRoute: '/system/area',
    labelWidth: '100px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getAreaDetail(id)
      const area = res.data.area
      if (!area) throw new Error('区划不存在')
      const AREA_TYPE_MAP: Record<string, string> = {
        COUNTRY: '国家',
        PROVINCE_MUNICIPALITY: '省份直辖市',
        PROVINCE: '省份直辖市',
        CITY: '地市',
        DISTRICT_COUNTY: '区县',
        DISTRICT: '区县',
      }
      return {
        ...area,
        area_type: AREA_TYPE_MAP[area.area_type] ?? area.area_type,
        area_type_label: AREA_TYPE_MAP[area.area_type] ?? area.area_type_label ?? '',
      } as unknown as Record<string, any>
    },
    submitCreate: (data) => createArea({
      area_code: data.area_code,
      area_name: data.area_name,
      area_type: data.area_type,
      sort_no: Number(data.sort_no) || 0,
      parent_id: data.parent_id || '0',
      status: data.status === '' || data.status === undefined ? 1 : Number(data.status),
    } as AreaCreatePayload),
    submitUpdate: (id, data) => updateArea(id, {
      area_id: id,
      area_code: data.area_code,
      area_name: data.area_name,
      parent_id: data.parent_id || '0',
      area_type: data.area_type,
      sort_no: data.sort_no === '' || data.sort_no === undefined ? undefined : Number(data.sort_no),
      status: data.status === '' || data.status === undefined ? 1 : Number(data.status),
    } as AreaUpdatePayload),
    tabs: [
      {
        label: '区划信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'area_name', label: '区划名称', type: 'input', required: true, placeholder: '请输入区划名称', span: 8 },
          { key: 'area_code', label: '区划编码', type: 'input', required: true, placeholder: '请输入区划编码', span: 8 },
          { key: 'area_type', label: '区划类型', type: 'select', required: true, placeholder: '请选择区划类型', options: [
            { label: '国家', value: '国家' }, { label: '省份直辖市', value: '省份直辖市' }, { label: '地市', value: '地市' }, { label: '区县', value: '区县' }
          ], span: 8 },
          { key: 'parent_id', label: '上级区划', type: 'tree-select', placeholder: '不选则为顶级区划', span: 8, checkStrictly: true, filterable: true, treeProps: { label: 'area_name', children: 'children', value: 'area_id' }, loadTreeData: async () => { const res = await getAreaListAll(); return res.data.area || [] } },
          { key: 'sort_no', label: '排序号', type: 'number', defaultValue: 0, span: 8 },
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '停用', value: 0 }
          ], span: 8 },
          { key: 'area_type_label', label: '区划类型显示名', type: 'input', placeholder: '保存后自动生成', span: 8, visible: (formData: Record<string, any>) => !!formData.area_type_label },
        ]
      }
    ]
  },
  dictData: {
    title: '新增字典数据',
    editTitle: '编辑字典数据',
    type: 'dictData',
    module: 'system/dict-data',
    successRoute: '/system/dict',
    labelWidth: '100px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getDictDataDetail(id)
      return res.data
    },
    submitCreate: (data) => createDictData(data),
    submitUpdate: (id, data) => updateDictData(id, data),
    tabs: [
      {
        label: '字典数据信息',
        fields: [
          { key: 'parentId', label: '上级字典', type: 'select', placeholder: '请选择上级字典（无则留空）', span: 12 },
          { key: 'label', label: '字典标签', type: 'input', required: true, placeholder: '请输入字典标签', span: 12 },
          { key: 'value', label: '字典键值', type: 'input', required: true, placeholder: '请输入字典键值', span: 12 },
          { key: 'sort', label: '排序号', type: 'number', defaultValue: 0, span: 12 },
          { key: 'isSystem', label: '系统内置', type: 'radio', defaultValue: false, options: [
            { label: '是', value: true as any }, { label: '否', value: false as any }
          ], span: 12 },
          { key: 'status', label: '状态', type: 'radio', defaultValue: '正常', options: [
            { label: '正常', value: '正常' }, { label: '停用', value: '停用' }
          ], span: 12 },
          { key: 'remark', label: '备注信息', type: 'textarea', placeholder: '请输入备注信息', rows: 3, span: 24 },
          { key: 'section-other', label: '其他信息', type: 'section', span: 24 },
          { key: 'cssStyle', label: 'CSS样式', type: 'input', placeholder: '请输入CSS样式，如 color: red;', span: 12 },
          { key: 'cssClass', label: 'CSS类别', type: 'input', placeholder: '请输入CSS类名', span: 12 }
        ]
      }
    ]
  },

  // ==================== 客户管理 ====================
  customerType: {
    title: '新增客户类型',
    editTitle: '编辑客户类型',
    type: 'customerType',
    module: 'customer/type',
    successRoute: '/customer/type',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getCustomerTypeDetail(id)
      const row = (res.data as any).customer_type
      const item = Array.isArray(row) ? row[0] : row
      if (!item) throw new Error('客户类型不存在')
      return item as unknown as Record<string, any>
    },
    submitCreate: (data) => createCustomerType({
      type_name: data.type_name,
    }),
    submitUpdate: (id, data) => updateCustomerType(id, {
      customer_type_id: id,
      type_name: data.type_name,
      status: data.status === '' || data.status === undefined ? undefined : Number(data.status),
    }),
    tabs: [
      {
        label: '基本信息',
        fields: [
          { key: 'type_name', label: '类型名称', type: 'input', required: true, placeholder: '请输入客户类型名称', span: 12 },
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '停用', value: 0 }
          ], span: 12 },
        ]
      }
    ]
  },

  logisticsCompany: {
    title: '新增物流公司',
    editTitle: '编辑物流公司',
    type: 'logisticsCompany',
    module: 'delivery/company',
    successRoute: '/delivery/company',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getLogisticsCompanyDetail(id)
      const row = (res.data as any).logistics_company
      const item = Array.isArray(row) ? row[0] : row
      if (!item) throw new Error('物流公司不存在')
      return item as unknown as Record<string, any>
    },
    submitCreate: (data) => createLogisticsCompany({
      company_name: data.company_name,
      sort_no: Number(data.sort_no) || 0,
      remark: data.remark || undefined,
    }),
    submitUpdate: (id, data) => updateLogisticsCompany(id, {
      logistics_company_id: id,
      company_name: data.company_name,
      sort_no: data.sort_no !== undefined && data.sort_no !== '' ? Number(data.sort_no) : undefined,
      status: data.status === '' || data.status === undefined ? undefined : Number(data.status),
      remark: data.remark || undefined,
    }),
    tabs: [
      {
        label: '基本信息',
        fields: [
          { key: 'company_name', label: '公司名称', type: 'input', required: true, placeholder: '请输入物流公司名称', span: 12 },
          { key: 'sort_no', label: '排序号', type: 'number', required: true, placeholder: '请输入排序号', span: 12 },
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '停用', value: 0 }
          ], span: 12 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  customerRegion: {
    title: '新增区域',
    editTitle: '编辑区域',
    type: 'customerRegion',
    module: 'customer/region',
    successRoute: '/customer/region',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getCustomerRegionDetail(id)
      const row = (res.data as any).region
      const item = Array.isArray(row) ? row[0] : row
      if (!item) throw new Error('区域不存在')
      return item as unknown as Record<string, any>
    },
    submitCreate: (data) => createCustomerRegion({
      region_name: data.region_name,
      remark: data.remark || undefined,
    }),
    submitUpdate: (id, data) => updateCustomerRegion(id, {
      region_id: id,
      region_name: data.region_name,
      status: data.status === '' || data.status === undefined ? undefined : Number(data.status),
      remark: data.remark || undefined,
    }),
    tabs: [
      {
        label: '区域信息',
        fields: [
          { key: 'region_name', label: '区域名称', type: 'input', required: true, placeholder: '请输入区域名称', span: 12 },
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '停用', value: 0 }
          ], span: 12 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  customerInfo: {
    title: '新增正式客户',
    editTitle: '编辑正式客户',
    type: 'customerInfo',
    module: 'customer/info',
    successRoute: '/customer/info',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getCustomerDetail(id)
      const row = (res.data as any).customer
      const item = Array.isArray(row) ? row[0] : row
      if (!item) throw new Error('客户不存在')
      return item as unknown as Record<string, any>
    },
    submitCreate: (data) => createCustomer({
      customer_name: data.customer_name,
      // 客户代号（external_code）：后端 TenantCreateCustomerRequest 必传
      external_code: data.external_code,
      area_id: data.area_id || '',
      detail_address: data.detail_address || '',
      company_leader_name: data.company_leader_name || '',
      leader_phone: data.leader_phone || '',
      customer_type_id: data.customer_type_id || '',
      region_id: data.region_id || '',
      logistics_company_id: data.logistics_company_id || '',
      follower_user_id: data.follower_user_id || undefined,
      salesman_user_id: data.salesman_user_id || undefined,
      is_monthly_settlement: Number(data.is_monthly_settlement) ?? 0,
      monthly_days: Number(data.monthly_days) || 0,
      settlement_day: Number(data.settlement_day) || 0,
      credit_amount: String(data.credit_amount ?? 0),
      gift_amount: String(data.gift_amount ?? 0),
      customer_scale: data.customer_scale || undefined,
      remark: data.remark || undefined,
    }),
    submitUpdate: (id, data) => updateCustomer({
      customer_id: id,
      customer_name: data.customer_name,
      // 客户代号（external_code）：后端 TenantUpdateCustomerRequest 必传（唯一性校验排除自身）
      external_code: data.external_code,
      area_id: data.area_id || '',
      detail_address: data.detail_address || '',
      company_leader_name: data.company_leader_name || '',
      leader_phone: data.leader_phone || '',
      customer_type_id: data.customer_type_id || '',
      region_id: data.region_id || '',
      logistics_company_id: data.logistics_company_id || '',
      follower_user_id: data.follower_user_id || undefined,
      salesman_user_id: data.salesman_user_id || undefined,
      is_monthly_settlement: Number(data.is_monthly_settlement) ?? 0,
      monthly_days: Number(data.monthly_days) || 0,
      settlement_day: Number(data.settlement_day) || 0,
      credit_amount: String(data.credit_amount ?? 0),
      customer_scale: data.customer_scale || undefined,
      status: Number(data.status) ?? 0,
      remark: data.remark || undefined,
    }),
    tabs: [
      {
        label: '基本信息',
        fields: [
          { key: 'section-base', label: '客户基本信息', type: 'section', span: 24 },
          { key: 'customer_name', label: '客户名称', type: 'input', required: true, placeholder: '请输入客户名称', span: 8 },
          // 客户代号（external_code）：与外部系统对照用，后端 TenantCreateCustomerRequest 必传、租户内未删唯一
          { key: 'external_code', label: '客户代号', type: 'input', required: true, placeholder: '请输入客户代号', span: 8 },
          { key: 'area_id', label: '行政区划', type: 'tree-select', required: true, placeholder: '请选择行政区划', span: 8, filterable: true, checkStrictly: true, treeProps: { label: 'area_name', children: 'children', value: 'area_id' }, loadTreeData: async () => { try { const res = await getAreaListAll(); return res.data.area || [] } catch { return [] } } },
          { key: 'detail_address', label: '详细地址', type: 'input', required: true, placeholder: '请输入详细地址', span: 8 },
          { key: 'company_leader_name', label: '公司负责人', type: 'input', required: true, placeholder: '请输入负责人名称', span: 8 },
          { key: 'leader_phone', label: '负责人电话', type: 'input', required: true, placeholder: '请输入负责人电话', span: 8 },
          { key: 'customer_type_id', label: '客户类型', type: 'select', required: true, placeholder: '请选择客户类型', options: [], span: 8, loadOptions: async () => { try { const res = await getCustomerTypeList({ page: 1 }); return res.data.customer_type.map((t: any) => ({ label: t.type_name, value: t.customer_type_id })) } catch { return [] } } },
          { key: 'region_id', label: '所属区域', type: 'select', required: true, placeholder: '请选择所属区域', options: [], span: 8, loadOptions: async () => { try { const res = await getCustomerRegionList({ page: 1 }); return res.data.region.map((r: any) => ({ label: r.region_name, value: r.region_id })) } catch { return [] } } },
          { key: 'logistics_company_id', label: '物流公司', type: 'select', required: true, placeholder: '请选择物流公司', options: [], span: 8, loadOptions: async () => { try { const res = await getLogisticsCompanyList({ page: 1 }); return res.data.logistics_company.map((l: any) => ({ label: l.company_name, value: l.logistics_company_id })) } catch { return [] } } },
          { key: 'follower_user_id', label: '跟单员', type: 'input-suffix', dialogType: 'employee', labelKey: 'follower_user_name', placeholder: '请选择跟单员', span: 8 },
          { key: 'salesman_user_id', label: '销售员', type: 'input-suffix', dialogType: 'employee', labelKey: 'salesman_user_name', placeholder: '请选择销售员', span: 8 },
          { key: 'customer_scale', label: '客户规模', type: 'select', placeholder: '请选择客户规模', options: [
            { label: '大型', value: '大型' }, { label: '中型', value: '中型' }, { label: '小型', value: '小型' }
          ], span: 8 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      },
      {
        label: '业务信息',
        fields: [
          { key: 'section-biz', label: '业务配置', type: 'section', span: 24 },
          { key: 'is_monthly_settlement', label: '是否月结', type: 'radio', requiredMark: true, defaultValue: 0, options: [
            { label: '是', value: 1 }, { label: '否', value: 0 }
          ], span: 8 },
          { key: 'credit_amount', label: '授信额度', type: 'number', precision: 2, requiredMark: true, min: 0, rules: [{ transform: (value: any) => value == null || value === '' ? value : Number(value), type: 'number', min: 0, message: '金额不得小于0', trigger: [] }], defaultValue: 0, span: 8, disabledInEdit: true },
          { key: 'gift_amount', label: '赠送金额', type: 'number', precision: 2, min: 0, rules: [{ transform: (value: any) => value == null || value === '' ? value : Number(value), type: 'number', min: 0, message: '金额不得小于0', trigger: [] }], defaultValue: 0, span: 8, disabledInEdit: true },
          { key: 'monthly_days', requiredMark: (data) => Number(data.is_monthly_settlement) === 1, label: '月结时长(天)', type: 'number', defaultValue: 0, span: 8 },
          { key: 'settlement_day', requiredMark: (data) => Number(data.is_monthly_settlement) === 1, label: '结算日', type: 'number', defaultValue: 0, span: 8 },
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '停用', value: 0 }
          ], span: 8 },
        ]
      }
    ]
  },

  customerNew: {
    title: '新增开拓客户',
    editTitle: '编辑开拓客户',
    type: 'customerNew',
    module: 'customer/new',
    successRoute: '/customer/new',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getCustomerLeadDetail(id)
      const row = (res.data as any).customer_lead
      const item = Array.isArray(row) ? row[0] : row
      if (!item) throw new Error('开拓客户不存在')
      return item as unknown as Record<string, any>
    },
    submitCreate: (data) => createCustomerLead({
      lead_name: data.lead_name,
      external_code: String(data.external_code ?? "").trim() || undefined,
      area_id: data.area_id || '',
      detail_address: data.detail_address || '',
      contact_name: data.contact_name || '',
      contact_phone: data.contact_phone || '',
      customer_type_id: data.customer_type_id || '',
      region_id: data.region_id || '',
      customer_scale: data.customer_scale || undefined,
      remark: data.remark || undefined,
    }),
    submitUpdate: (id, data) => updateCustomerLead({
      lead_id: id,
      lead_name: data.lead_name,
      external_code: String(data.external_code ?? "").trim() || undefined,
      area_id: data.area_id || undefined,
      detail_address: data.detail_address || undefined,
      contact_name: data.contact_name || undefined,
      contact_phone: data.contact_phone || undefined,
      customer_type_id: data.customer_type_id || undefined,
      region_id: data.region_id || undefined,
      customer_scale: data.customer_scale || undefined,
      remark: data.remark || undefined,
      status: data.status === '' || data.status === undefined ? 1 : Number(data.status),
    }),
    tabs: [
      {
        label: '客户信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'lead_name', label: '客户名称', type: 'input', required: true, placeholder: '请输入客户名称', span: 8 },
          { key: 'external_code', label: '客户代号', type: 'input', placeholder: '选填，同名不同主体请填写独立代号', span: 8, rules: [{ max: 64, message: '客户代号最多64个字符', trigger: 'blur' }] },
          { key: 'area_id', label: '行政区划', type: 'tree-select', requiredMark: true, placeholder: '请选择行政区划', span: 8, filterable: true, checkStrictly: true, treeProps: { label: 'area_name', children: 'children', value: 'area_id' }, loadTreeData: async () => { if (!usePermissionStore().hasPerm('perm_api_emp_query_areas')) return []; try { const res = await getAreaListAll(); return res.data.area || [] } catch { return [] } } },
          { key: 'detail_address', label: '详细地址', type: 'input', requiredMark: true, placeholder: '请输入详细地址', span: 8 },
          { key: 'contact_name', label: '负责人名称', type: 'input', requiredMark: true, placeholder: '请输入负责人名称', span: 8 },
          { key: 'contact_phone', label: '负责人电话', type: 'input', requiredMark: true, placeholder: '请输入负责人电话', span: 8 },
          { key: 'customer_type_id', label: '客户类型', type: 'select', requiredMark: true, placeholder: '请选择客户类型', options: [], span: 8, loadOptions: async () => { try { const res = await getCustomerTypeList({ page: 1 }); return res.data.customer_type.map((t: any) => ({ label: t.type_name, value: t.customer_type_id })) } catch { return [] } } },
          { key: 'region_id', label: '所属区域', type: 'select', requiredMark: true, placeholder: '请选择所属区域', options: [], span: 8, loadOptions: async () => { try { const res = await getCustomerRegionList({ page: 1 }); return res.data.region.map((r: any) => ({ label: r.region_name, value: r.region_id })) } catch { return [] } } },
          { key: 'customer_scale', label: '客户规模', type: 'select', placeholder: '请选择客户规模', options: [
            { label: '大型', value: '大型' }, { label: '中型', value: '中型' }, { label: '小型', value: '小型' }
          ], span: 8 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  customerVisit: {
    title: '新增拜访任务',
    editTitle: '编辑拜访任务',
    type: 'customerVisit',
    module: 'customer/task/visit',
    successRoute: '/customer/task/visit',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getVisitTaskDetail(id)
      return res.data.visit_task as unknown as Record<string, any>
    },
    submitCreate: (data) => createVisitTask({
      task_type: data.task_type || '上门拜访',
      customer_id: data.customer_id || '',
      contact_name: data.contact_name || '',
      contact_phone: data.contact_phone || '',
      visit_address: data.visit_address || '',
      salesman_user_id: data.salesman_user_id || '',
      visit_plan: data.visit_plan || '',
      status: 1,
      visit_time: data.visit_time || '',
      remark: data.remark || '',
    }),
    submitUpdate: (id, data) => updateVisitTask({
      visit_task_id: id,
      task_type: data.task_type || '上门拜访',
      customer_id: data.customer_id || '',
      contact_name: data.contact_name || '',
      contact_phone: data.contact_phone || '',
      visit_address: data.visit_address || '',
      salesman_user_id: data.salesman_user_id || '',
      visit_plan: data.visit_plan || '',
      status: data.status === '' || data.status === undefined ? 1 : Number(data.status),
      visit_time: data.visit_time || '',
      remark: data.remark || '',
    }),
    tabs: [
      {
        label: '任务信息',
        fields: [
          { key: 'section-base', label: '拜访信息', type: 'section', span: 24 },
          { key: 'customer_name', label: '客户', type: 'input', required: true, disabledInEdit: true, placeholder: '客户名称', span: 8 },
          { key: 'contact_name', rules: [{ type: 'string', whitespace: true, message: '请填写有效内容', trigger: [] }], label: '联系人', type: 'input', required: true, placeholder: '请输入联系人', span: 8 },
          { key: 'contact_phone', rules: [{ type: 'string', whitespace: true, message: '请填写有效内容', trigger: [] }], label: '电话', type: 'input', required: true, placeholder: '请输入联系电话', span: 8 },
          { key: 'visit_address', rules: [{ type: 'string', whitespace: true, message: '请填写有效内容', trigger: [] }], label: '拜访地址', type: 'input', required: true, placeholder: '请输入拜访地址', span: 8 },
          { key: 'task_type', label: '任务类型', type: 'select', required: true, placeholder: '请选择任务类型', options: [
            { label: '上门拜访', value: '上门拜访' },
            { label: '电话回访', value: '电话回访' },
            { label: '视频会议', value: '视频会议' },
            { label: '其他', value: '其他' }
          ], span: 8 },
          { key: 'salesman_user_id', label: '销售员', type: 'input-suffix', required: true, dialogType: 'employee', labelKey: 'salesman_user_name', placeholder: '请选择销售员', span: 8 },
          { key: 'visit_time', label: '拜访时间', type: 'date', required: true, placeholder: '请选择拜访时间', span: 8 },
          { key: 'visit_plan', rules: [{ type: 'string', whitespace: true, message: '请填写有效内容', trigger: [] }], label: '拜访计划', type: 'textarea', required: true, placeholder: '请输入拜访计划', rows: 3, span: 24 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  // ==================== 产品管理 ====================
  productCategory: {
    title: '新增产品类别',
    editTitle: '编辑产品类别',
    type: 'productCategory',
    module: 'product/category',
    successRoute: '/product/category',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getProductCategoryDetail(id)
      return res.data.category
    },
    submitCreate: (data) => createProductCategory(data),
    submitUpdate: (id, data) => updateProductCategory(id, data),
    tabs: [
      {
        label: '类别信息',
        fields: [
          { key: 'name', label: '类别名称', type: 'input', required: true, placeholder: '请输入类别名称', span: 8 },
          // 业务规则：上级类别只在新增时确定，事后调整层级请走「新增子类 + 删除原类」而不是原地改父级。
          { key: 'parent_id', label: '上级产品类别', type: 'input-suffix', placeholder: '请选择上级产品类别（无则留空）', span: 8, suffixIcon: 'ArrowDown', clearable: true, disabledInEdit: true, hint: '上级产品类别仅在新增时指定，创建后不可修改', labelKey: 'parent_name', loadTreeData: async () => { try { const res = await getProductCategoryTree(); return res.data } catch { const cached = sessionStorage.getItem('treeCache:productCategory'); return cached ? JSON.parse(cached) : [] } } },
          { key: 'sort_no', label: '排序号', type: 'number', defaultValue: 0, span: 8 },
          // 外部分类号（天心中类代号 IDX1）：产品同步按此匹配分类；同租户活跃分类唯一，
          // 传空字符串=清除（后端 update 语义）。选填——非天心租户不填不影响既有功能。
          { key: 'external_code', label: '外部分类号', type: 'input', placeholder: '请输入外部分类号（选填）', span: 8 },
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '禁用', value: 0 }
          ], span: 8 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  productUnit: {
    title: '新增计量单位',
    editTitle: '编辑计量单位',
    type: 'productUnit',
    module: 'product/unit',
    successRoute: '/product/unit',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getProductUnitDetail(id)
      return res.data.unit?.[0] || {}
    },
    submitCreate: (data) => createProductUnit({
      unit_name: data.unit_name,
      remark: data.remark
    }),
    submitUpdate: (id, data) => updateProductUnit({
      unit_id: id,
      status: Number(data.status),
      unit_name: data.unit_name,
      remark: data.remark
    }),
    tabs: [
      {
        label: '单位信息',
        fields: [
          { key: 'unit_name', label: '单位名称', type: 'input', required: true, placeholder: '请输入单位名称', span: 8 },
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '停用', value: 0 }
          ], span: 8 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  productInfo: {
    title: '新增产品资料',
    editTitle: '编辑产品资料',
    detailTitle: '滞销产品详细页',
    type: 'productInfo',
    module: 'product/info',
    successRoute: '/product/info',
    // 新增时勾选「是否为组合产品 = 是」→ 保存后跳「组合产品资料」，便于接着绑定子产品
    successRouteByData: (data: Record<string, any>) => (Number(data.is_combined) === 1 ? '/product/combined' : undefined),
    // 图片识别：仅新增态开放（编辑态留作 P3，防止误覆盖已录入数据），置于头部操作区（重置/保存左侧）
    extraActions: [
      { key: 'productRecognize', placement: 'header', show: ({ isEdit }) => !isEdit },
    ],
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getProductDetail(id)
      const data = res.data as any
      const uploadFiles = normalizeUploadDetailFiles(data)
      // 主供应商：后端不返回顶层 supplier_id，从 suppliers[0] 提取供字段回显
      if (data.suppliers?.length) {
        data.supplier_id = data.suppliers[0].supplier_id
        data.supplier_name = data.suppliers[0].supplier_name || ''
      }
      // 关联供应商列表映射到 product_suppliers（供 dynamic-table 回显）
      if (Array.isArray(data.suppliers)) data.product_suppliers = data.suppliers
      // 编辑态回显：产品详情仅返回 supplier_id/name/model，需逐个回查供应商详情补全
      // 编码(supplier_code) / 详细地址(detail_address) / 电话(phone1) / 状态(status, status_name) 展示字段
      if (Array.isArray(data.product_suppliers)) {
        await Promise.all(data.product_suppliers.map(async (s: any) => {
          if (!s.supplier_id) return
          try {
            const sdRes = await getSupplierDetail(s.supplier_id)
            const sd = sdRes.data?.supplier?.[0]
            if (sd) {
              s.supplier_code = sd.supplier_code || ''
              s.detail_address = sd.detail_address || ''
              s.phone1 = sd.phone1 || ''
              s.status = sd.status
              s.status_name = sd.status === 1 ? '启用' : (sd.status === 0 ? '禁用' : '')
            }
          } catch {
            // 单条回查失败不阻断整体回显，缺失字段显示 '-'
          }
        }))
      }
      return {
        ...data,
        ...uploadFiles,
      }
    },
    submitCreate: async (data, files) => {
      const policy = (await getProductMaintenancePolicy()).data
      const normalized = normalizeProductRelations(data, policy)
      data = normalized.data
      if (normalized.skippedPrices) ElMessage.info('未填写价格的客户类型不会保存，产品资料可正常保存')
      // 提交前统一行级校验（价格行/供应商行）：产品创建成功后价格或供应商接口
      // 才报错，会造成「产品已创建、价格/供应商未写入」的半提交状态
      validateProductFormTables(data, undefined, { maintenancePolicy: policy })
      // 关联供应商表格：第一条 → create 接口的 supplier_id（必填）；其余行 → 新增接口(接口26)
      const associatedSuppliers: any[] = (data.product_suppliers || []).filter((s: any) => s.supplier_id)
      const res = await createProduct({
        product_name: data.product_name,
        product_type: data.product_type,
        category_id: data.category_id,
        // 供应商绑定（2026-09-15 契约）：必须传「对象数组字符串」，价格随供应商逐个传入；
        // 后端 create 会在同一事务内遍历数组写入绑定与预设采购价，故一次传全部即可，
        // 无需再逐行调 suppliers/add（旧写法传裸 ID + 顶层 preset_purchase_price 会被后端判为"缺少价格"）
        supplier_id: associatedSuppliers.length ? buildSupplierBindPayload(associatedSuppliers.map((s: any) => ({
          supplier_id: s.supplier_id,
          preset_purchase_price: s.preset_purchase_price,
          supplier_model: s.supplier_model,
        }))) : undefined,
        unit_id: data.unit_id,
        is_weighing: Number(data.is_weighing),
        factory_price: String(data.factory_price),
        fifo_flag: Number(data.fifo_flag),
        is_combined: Number(data.is_combined),
        // 2026-09 价格体系改造：改传 min_sale_price（必填，须≥出厂价），毛利由后端反推存储
        min_sale_price: String(data.min_sale_price),
        product_status: data.product_status,
        // 经营模式：空值不传键，后端默认 SALE_ONLY（只售卖）
        sale_mode: data.sale_mode || undefined,
        item_no: data.item_no,
        specification: data.specification,
        origin_place: data.origin_place,
        color: data.color,
        unit_weight: data.unit_weight ? String(data.unit_weight) : undefined,
        weight_tolerance: data.weight_tolerance ? String(data.weight_tolerance) : undefined,
        assist_unit_id: data.assist_unit_id,
        convert_ratio: data.convert_ratio ? String(data.convert_ratio) : undefined,
        package_qty: data.package_qty ? String(data.package_qty) : undefined,
        production_cycle_days: data.production_cycle_days ? String(data.production_cycle_days) : undefined,
        stock_warning_qty: data.stock_warning_qty ? String(data.stock_warning_qty) : undefined,
        remark: data.remark
      }, files).catch((error: any) => {
        if (!error.response || error.response.status >= 500) error.submissionUnknown = true
        throw error
      })
      // 绑定客户类型销售价格（接口17）
      const salePrices = data.sale_prices || []
      if (salePrices.length > 0 && res.data?.product_id) {
        try { await bindProductSalePrices(res.data.product_id, salePrices.map((r: any) => ({
          customer_type_id: r.customer_type_id,
          sale_price: String(r.sale_price),
          remark: r.remark || undefined
        }))) } catch (error: any) {
          error.partialSave = true
          error.savedProductId = res.data.product_id
          error.message = `产品已创建，客户价格保存失败：${error.message || '请打开该产品继续维护'}`
          throw error
        }
      }
      // 关联供应商已随 create 的 supplier_id 一次性写入（同事务，原子），此处无需再补调用。
      return res
    },
    submitUpdate: async (id, data, files, context) => {
      const policy = (await getProductMaintenancePolicy()).data
      const normalized = normalizeProductRelations(data, policy)
      data = normalized.data
      if (normalized.skippedPrices) ElMessage.info('未填写价格的客户类型不会保存')
      if (!context || context.originalData.product_id !== id) throw new Error('产品详情快照不匹配，请重新打开编辑页')
      const changes = productRelationChanges(data, context, { ignoreBlankPrices: !policy.supplier_price_required })
      const originalPrices: Record<string, string | null> = {}
      for (const row of context.originalData.product_suppliers ?? []) {
        if (Object.hasOwn(row, 'preset_purchase_price')) originalPrices[row.supplier_id] = row.preset_purchase_price == null ? null : String(row.preset_purchase_price)
      }
      validateProductFormTables(data, originalPrices, {
        maintenancePolicy: policy,
        skipSalePrice: !changes.saleWritable,
        skipSupplierPrice: !changes.supplierWritable,
        skipSuppliers: changes.suppliers === null || (!changes.suppliers.length && !context.originalData.product_suppliers?.length),
      })
      let baseSaved = false
      let requestStarted = false
      try {
        context.assertCurrent?.()
        requestStarted = true
        const res = await updateProduct(context.sanitizeFor('/tenant-products/update', {
          product_id: id,
          product_name: data.product_name,
          product_type: data.product_type,
          category_id: data.category_id,
          unit_id: data.unit_id,
          is_weighing: data.is_weighing !== undefined ? Number(data.is_weighing) : undefined,
          factory_price: data.factory_price != null && data.factory_price !== '' ? String(data.factory_price) : undefined,
          fifo_flag: data.fifo_flag !== undefined ? Number(data.fifo_flag) : undefined,
          is_combined: data.is_combined !== undefined ? Number(data.is_combined) : undefined,
          // 2026-09 价格体系改造：更新接口改传可选 min_sale_price（与出厂价按最终生效值互验），毛利由后端反推
          min_sale_price: data.min_sale_price != null && data.min_sale_price !== '' ? String(data.min_sale_price) : undefined,
          product_status: data.product_status,
          // 经营模式：后端契约"未传=不修改、传空串=400"，空值必须兜底为不传键（toMultipart 跳过 undefined）
          sale_mode: data.sale_mode || undefined,
          item_no: data.item_no,
          specification: data.specification,
          origin_place: data.origin_place,
          color: data.color,
          unit_weight: data.unit_weight ? String(data.unit_weight) : undefined,
          weight_tolerance: data.weight_tolerance ? String(data.weight_tolerance) : undefined,
          assist_unit_id: data.assist_unit_id,
          convert_ratio: data.convert_ratio ? String(data.convert_ratio) : undefined,
          package_qty: data.package_qty ? String(data.package_qty) : undefined,
          production_cycle_days: data.production_cycle_days ? String(data.production_cycle_days) : undefined,
          stock_warning_qty: data.stock_warning_qty != null && data.stock_warning_qty !== '' ? String(data.stock_warning_qty) : undefined,
          remark: data.remark
        }), files)
        baseSaved = true
        context.assertCurrent?.()
        const salePriceErrorConfig = { errorMessagePrefix: '产品基本资料已保存，但客户价格保存失败' }
        const supplierErrorConfig = { errorMessagePrefix: '产品基本资料已保存，但关联供应商保存失败' }
        for (const sid of changes.removedPrices) { context.assertCurrent?.(); await deleteProductSalePrice(sid) }
        if (changes.addedPrices.length) {
          context.assertCurrent?.()
          await bindProductSalePrices(id, changes.addedPrices.map(row => ({
            customer_type_id: row.customer_type_id, sale_price: String(row.sale_price), remark: row.remark ?? '',
          })), salePriceErrorConfig)
        }
        const pricePayload = context.sanitizeFor('/tenant-products/sale-prices/update', { items: changes.updatedPrices })
        const pricePatches = pricePayload.items.filter(row => Object.keys(row).length > 1)
        if (pricePatches.length) { context.assertCurrent?.(); await updateProductSalePrices(id, pricePatches, salePriceErrorConfig) }
        for (const row of changes.addedSuppliers) {
          context.assertCurrent?.()
          await addProductSupplier({ product_id: id, supplier_id: row.supplier_id, preset_purchase_price: row.preset_purchase_price == null ? undefined : String(row.preset_purchase_price), supplier_model: row.supplier_model || undefined }, supplierErrorConfig)
        }
        for (const supplier_id of changes.removedSuppliers) { context.assertCurrent?.(); await deleteProductSupplier({ product_id: id, supplier_id }) }
        for (const row of changes.updatedSuppliers) {
          context.assertCurrent?.()
          const payload = context.sanitizeFor('/tenant-products/suppliers/update-price', { product_id: id, supplier_id: [{ supplier_id: row.supplier_id, preset_purchase_price: String(row.preset_purchase_price) }] })
          if (payload.supplier_id.every(item => Object.hasOwn(item, 'preset_purchase_price'))) await updateSupplierPresetPrice(payload, supplierErrorConfig)
        }
        context.assertCurrent?.()
        return res
      } catch (error: any) {
        // 多接口没有事务：失败后原快照已可能过期，阻止用旧快照重复新增或误删。
        if (baseSaved) {
          error.partialSave = true
          if (!error.__handledMessage) error.message = `产品基本资料已保存，关联资料未全部保存：${error.message || '请重新核对详情'}`
        } else if (requestStarted && (!error.response || error.response.status >= 500)) error.submissionUnknown = true
        throw error
      }
    },
    tabs: [
      {
        label: '基本信息',
        fields: [
          { key: 'section-base', label: '产品基本信息', type: 'section', span: 24 },
          { key: 'product_name', label: '产品名称', type: 'input', required: true, placeholder: '请输入产品名称', span: 8 },
          { key: 'product_type', label: '产品类型', type: 'select', required: true, placeholder: '请选择产品类型', options: [
            { label: '实物商品', value: 'GOODS' }, { label: '虚拟商品', value: 'VIRTUAL' }
          ], span: 8 },
          { key: 'product_status', label: '产品状态', type: 'select', required: true, placeholder: '请选择产品状态', options: [
            { label: '在售', value: 'ON_SALE' }, { label: '停售', value: 'OFF_SALE' }, { label: '停产', value: 'DISCONTINUED' }
          ], span: 8 },
          // 经营模式（2026-10 后端新增，可选）：默认只售卖；编辑回填依赖后端返回的 sale_mode
          { key: 'sale_mode', label: '经营模式', type: 'select', defaultValue: 'SALE_ONLY', placeholder: '请选择经营模式', options: [
            { label: '只售卖', value: 'SALE_ONLY' }, { label: '半售卖半加工', value: 'SALE_AND_PROCESS' }, { label: '只加工', value: 'PROCESS_ONLY' }
          ], span: 8 },
          // 是否为组合产品：基础属性，放在基本信息区（原在「价格与库存」区不易被发现）。
          // 选「是」并保存成功后，会跳转到「组合产品资料」页以便继续绑定子产品（见本场景 successRouteByData）。
          { key: 'is_combined', label: '是否为组合产品', type: 'radio', required: true, defaultValue: 0, options: [
            { label: '是', value: 1 as any }, { label: '否', value: 0 as any }
          ], span: 8 },
          { key: 'item_no', label: '货号', type: 'input', requiredMark: true, placeholder: '请输入货号', span: 8 },
          { key: 'category_id', label: '产品类别', type: 'input-suffix', required: true, placeholder: '请选择产品类别', span: 8, suffixIcon: 'ArrowDown', labelKey: 'category_name', loadTreeData: async () => { try { const res = await getProductCategoryTree(); const data = res.data; sessionStorage.setItem('treeCache:productCategory', JSON.stringify(data)); return data } catch { const c = sessionStorage.getItem('treeCache:productCategory'); return c ? JSON.parse(c) : [] } } },
          { key: 'specification', label: '规格型号', type: 'input', placeholder: '请输入规格型号', span: 8 },
          { key: 'origin_place', label: '产地', type: 'input', placeholder: '请输入产地', span: 8 },
          { key: 'color', label: '颜色', type: 'input', placeholder: '请输入颜色', span: 8 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 },
          { key: 'section-price-bind', label: '客户价格绑定', type: 'section', span: 24 },
          { key: 'sale_prices', label: '客户价格', type: 'dynamic-table', showIndex: true, addLabel: '新增价格', span: 24, columns: [
            { key: 'sale_price', label: '销售价格', type: 'input', required: true },
            { key: 'gross_profit_rate', label: '毛利率(%)', type: 'display' },
            { key: 'customer_type_id', label: '客户类型', type: 'select', required: true, loadOptions: async () => {
              // 客户价格绑定跨页依赖客户类型查询权限：纯产品权限角色进表单时静默走缓存/空选项，避免挂载即 403 弹窗
              if (!usePermissionStore().hasPerm('perm_api_crm_query_customer_types')) {
                const c = sessionStorage.getItem('optionsCache:customerType')
                return c ? JSON.parse(c) : []
              }
              try {
                const res = await getCustomerTypeList({})
                // 过滤停用类型：后端 sale-prices/create 会拒绝失效客户类型（:3297），
                // 从选项源头屏蔽，避免用户选到注定被驳回的项
                const opts = res.data.customer_type.filter((t: any) => t.status === 1).map((t: any) => ({ label: t.type_name, value: t.customer_type_id }))
                sessionStorage.setItem('optionsCache:customerType', JSON.stringify(opts))
                return opts
              } catch {
                const c = sessionStorage.getItem('optionsCache:customerType')
                return c ? JSON.parse(c) : []
              }
            } },
            { key: 'remark', label: '备注', type: 'input' }
          ] },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '产品图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteProductImages(editId, [file.url]) } },
          { key: 'attachments', label: '产品附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteProductAttachments(editId, [file.url]) } },
          { key: 'section-suppliers', label: '关联供应商（首行即为主供应商）', type: 'section', span: 24 },
          { key: 'product_suppliers', label: '关联供应商', type: 'dynamic-table', showIndex: true, addLabel: '新增供应商', span: 24, columns: [
            { key: 'supplier_name', label: '供应商名称', type: 'dialog-select', dialogType: 'supplier', dialogMultiple: true, labelKey: 'supplier_name' },
            { key: 'supplier_code', label: '编码', type: 'display' },
            { key: 'preset_purchase_price', label: '供应商预设价', type: 'input', required: true, width: 140, placeholder: '必填，>0' },
            { key: 'detail_address', label: '详细地址', type: 'display' },
            { key: 'phone1', label: '电话', type: 'display' },
            { key: 'status_name', label: '状态', type: 'display' },
          ] },
        ]
      },
      {
        label: '单位与重量',
        fields: [
          { key: 'section-unit', label: '计量单位', type: 'section', span: 24 },
          { key: 'unit_id', label: '主计量单位', type: 'select', required: true, placeholder: '请选择主计量单位', options: [], span: 8, fallbackLabelKey: 'unit_name', loadOptions: () => loadProductUnitOptions() },
          { key: 'unit_weight', label: '单位重量', type: 'number', defaultValue: 0, span: 8 },
          { key: 'is_weighing', label: '是否称重', type: 'radio', required: true, defaultValue: 0, options: [
            { label: '是', value: 1 as any }, { label: '否', value: 0 as any }
          ], span: 24 },
          { key: 'weight_tolerance', label: '重量公差', type: 'number', defaultValue: 0, span: 8 },
          { key: 'assist_unit_id', label: '辅助计量单位', type: 'select', placeholder: '请选择辅助计量单位', options: [], span: 8, fallbackLabelKey: 'assist_unit_name', loadOptions: () => loadProductUnitOptions() },
          { key: 'convert_ratio', label: '换算比例', type: 'number', defaultValue: 1, span: 8 }
        ]
      },
      {
        label: '价格与库存',
        fields: [
          { key: 'section-price', label: '价格设置', type: 'section', span: 24 },
          // 2026-09 价格体系改造：
          // ① 最低销售金额改为**直接录入**（后端须 ≥ 出厂价），毛利控制比例不再作为入参；
          // ② 毛利由后端按 (1 − 出厂价/最低销售金额) × 100 反推存储，此处仅作只读展示。
          { key: 'factory_price', label: '预设出厂价', type: 'number', required: true, span: 8,
            rules: [{ validator: (_r: any, value: any, cb: (err?: Error) => void) => {
              if (value === '' || value === null || value === undefined) return cb()
              // 后端契约：出厂价 ≥ 0（允许为 0，用于零成本定价场景）
              if (Number(value) >= 0) cb()
              else cb(new Error('预设出厂价不能为负数'))
            }, trigger: 'blur' }] },
          { key: 'min_sale_price', label: '最低销售金额', type: 'number', required: true, placeholder: '须≥预设出厂价', span: 8,
            rules: [{ validator: (_r: any, value: any, cb: (err?: Error) => void) => {
              if (value === '' || value === null || value === undefined) return cb()
              const minSale = Number(value)
              if (Number.isNaN(minSale)) return cb(new Error('最低销售金额必须为数字'))
              if (minSale < 0) return cb(new Error('最低销售金额不能为负数'))
              const factoryPrice = Number(_r?.model?.factory_price) || 0
              if (minSale < factoryPrice) {
                return cb(new Error(`最低销售金额（${minSale}）不得低于出厂价（${factoryPrice}）`))
              }
              cb()
            }, trigger: 'blur' }] },
          { key: 'gross_profit_ctrl_rate', label: '毛利率(%)', type: 'computed', span: 8,
            compute: (fd: Record<string, any>) => {
              if (fd.factory_price == null || fd.factory_price === '' || fd.min_sale_price == null || fd.min_sale_price === '') return undefined
              const factoryPrice = Number(fd.factory_price)
              const minSale = Number(fd.min_sale_price)
              // 与后端反推同式：出厂价 0 且 min>0 → 100.00；两者均 0 → 0.00
              if (minSale <= 0) return '0.00'
              if (factoryPrice <= 0) return '100.00'
              return ((1 - factoryPrice / minSale) * 100).toFixed(2)
            } },
          { key: 'section-inventory', label: '库存与生产', type: 'section', span: 24 },
          // { key: 'available_stock', label: '可用库存', type: 'computed', span: 8 },
          { key: 'fifo_flag', label: '是否先进先出', type: 'radio', required: true, defaultValue: 1, options: [
            { label: '是', value: 1 as any }, { label: '否', value: 0 as any }
          ], span: 24 },
          { key: 'package_qty', label: '包装数量', type: 'number', defaultValue: 0, span: 8 },
          { key: 'stock_warning_qty', label: '库存预警数量', type: 'number', defaultValue: 0, span: 8 },
          { key: 'production_cycle_days', label: '生产周期(天)', type: 'number', defaultValue: 0, span: 8 }
        ]
      }
    ]
  },

  // ==================== 仓库管理 ====================
  warehouseLocation: {
    title: '新增仓库',
    editTitle: '编辑仓库',
    type: 'warehouseLocation',
    module: 'warehouse/location',
    successRoute: '/warehouse/location',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getWarehouseDetail(id)
      const d = res.data as unknown as Record<string, any>
      // 后端返回枚举英文值（如 EAST/OWN），表单下拉选项 value 是中文，用 _label 回填
      if (d.warehouse_region_label) d.warehouse_region = d.warehouse_region_label
      if (d.warehouse_type_label) d.warehouse_type = d.warehouse_type_label
      return d
    },
    submitCreate: (data) => createWarehouse({
      warehouse_region: data.warehouse_region,
      area_id: data.area_id || '',
      warehouse_name: data.warehouse_name,
      warehouse_no: data.warehouse_no,
      warehouse_type: data.warehouse_type,
      warehouse_address: data.warehouse_address || '',
      contact_name: data.contact_name || '',
      contact_phone: data.contact_phone || '',
      status: String(data.status ?? 1),
      remark: data.remark || undefined,
    }),
    submitUpdate: (id, data) => updateWarehouse(id, {
      warehouse_region: data.warehouse_region || undefined,
      area_id: data.area_id || undefined,
      warehouse_name: data.warehouse_name || undefined,
      warehouse_no: data.warehouse_no || undefined,
      warehouse_type: data.warehouse_type || undefined,
      warehouse_address: data.warehouse_address || undefined,
      contact_name: data.contact_name || undefined,
      contact_phone: data.contact_phone || undefined,
      status: data.status !== '' && data.status !== undefined ? String(data.status) : undefined,
      remark: data.remark || undefined,
    }),
    tabs: [
      {
        label: '仓库信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          // 仓库名称创建后不可修改：仓库是库位树/单据/打印的引用根，改名会让历史引用语义漂移；
          // 编辑态置灰只读（沿用 mobile / login_name 同款 disabledInEdit 口径）
          { key: 'warehouse_name', label: '仓库名称', type: 'input', required: true, placeholder: '请输入仓库名称', span: 8, disabledInEdit: true },
          { key: 'warehouse_no', label: '仓库编号', type: 'input', required: true, placeholder: '请输入仓库编号', span: 8 },
          { key: 'warehouse_region', label: '仓库区域', type: 'select', required: true, placeholder: '请选择仓库区域', options: [
            { label: '东北', value: '东北' }, { label: '华东', value: '华东' }, { label: '华中', value: '华中' },
            { label: '华南', value: '华南' }, { label: '西南', value: '西南' }, { label: '西北', value: '西北' }
          ], span: 8 },
          { key: 'warehouse_type', label: '仓库类型', type: 'select', required: true, placeholder: '请选择仓库类型', options: [
            { label: '自营仓库', value: '自营仓库' }, { label: '合作仓库', value: '合作仓库' }
          ], span: 8 },
          { key: 'area_id', label: '行政区划', type: 'tree-select', required: true, placeholder: '请选择行政区划', span: 8, filterable: true, checkStrictly: true, treeProps: { label: 'area_name', children: 'children', value: 'area_id' }, loadTreeData: async () => { try { const res = await getAreaListAll(); return res.data.area || [] } catch { return [] } } },
          { key: 'warehouse_address', label: '仓库地址', type: 'input', required: true, placeholder: '请输入仓库地址', span: 16 },
          { key: 'contact_name', label: '联系人', type: 'input', required: true, placeholder: '请输入联系人名称', span: 8 },
          { key: 'contact_phone', label: '联系电话', type: 'input', required: true, placeholder: '请输入联系人电话', span: 8 },
          { key: 'status', label: '状态', type: 'radio', required: true, defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '停用', value: 0 }
          ], span: 8 },
          { key: 'section-extra', label: '附加信息', type: 'section', span: 24 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  warehouseShelf: {
    title: '新增放货货位',
    editTitle: '编辑放货货位',
    type: 'warehouseShelf',
    module: 'warehouse/shelf',
    successRoute: '/warehouse/shelf',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getStagingSpotDetail(id)
      return res.data as unknown as Record<string, any>
    },
    submitCreate: (data) => createStagingSpot({
      spot_name: data.spot_name,
      remark: data.remark || undefined,
    }),
    submitUpdate: (id, data) => updateStagingSpot(id, {
      spot_name: data.spot_name || undefined,
      remark: data.remark !== undefined ? (data.remark || '') : undefined,
    }),
    tabs: [
      {
        label: '放货货位信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'spot_name', label: '货位名称', type: 'input', required: true, placeholder: '请输入货位名称（不可重命）', span: 12 },
          { key: 'section-extra', label: '附加信息', type: 'section', span: 24 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  consolidationSpot: {
    title: '新增集散位',
    editTitle: '编辑集散位',
    type: 'consolidationSpot',
    module: 'warehouse/consolidation-spot',
    successRoute: '/warehouse/consolidation-spot',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getConsolidationSpotDetail(id)
      return res.data as unknown as Record<string, any>
    },
    submitCreate: (data) => createConsolidationSpot({
      warehouse_id: data.warehouse_id || '',
      spot_no: data.spot_no,
      spot_name: data.spot_name,
      simple_code: data.simple_code || undefined,
      status: String(data.status ?? 1),
      remark: data.remark || undefined,
    }),
    submitUpdate: (id, data) => updateConsolidationSpot(id, {
      // 归属仓库必绑不可清空：编辑时可换仓库（后端校验存在性），不传则不变
      warehouse_id: data.warehouse_id || undefined,
      spot_no: data.spot_no || undefined,
      spot_name: data.spot_name || undefined,
      simple_code: data.simple_code || undefined,
      status: data.status !== '' && data.status !== undefined ? String(data.status) : undefined,
      remark: data.remark !== undefined ? (data.remark || '') : undefined,
    }),
    tabs: [
      {
        label: '集散位信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          // 集散位与货位同级、直属仓库（必填，后端第八轮强制）；编辑可换仓库但不可清空
          { key: 'warehouse_id', label: '所属仓库', type: 'tree-select', required: true, placeholder: '请选择归属仓库（必选）', span: 8, filterable: true, treeProps: { label: 'name', children: 'children', value: 'id' }, loadTreeData: async () => { try { const res = await getWarehouseTreeAll(); const warehouses = (res.data.warehouse as any[]) || []; // 树只到仓库层（集散位直属仓库，不含货位层级）
            return warehouses.map((n: any) => ({ id: n.warehouse_id || n.id, name: n.warehouse_name || n.name, children: [] })); } catch { return [] } } },
          { key: 'spot_no', label: '集散位编号', type: 'input', required: true, placeholder: '请输入集散位编号（不可重复）', span: 8 },
          { key: 'spot_name', label: '集散位名称', type: 'input', required: true, placeholder: '请输入集散位名称（不可重复）', span: 8 },
          { key: 'simple_code', label: '简码', type: 'input', placeholder: '请输入简码', span: 8 },
          { key: 'status', label: '状态', type: 'radio', required: true, defaultValue: 1, options: [
            { label: '有效', value: 1 }, { label: '无效', value: 0 }
          ], span: 8 },
          { key: 'section-extra', label: '附加信息', type: 'section', span: 24 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  warehouseLocationChild: {
    title: '新增下级库位',
    editTitle: '编辑下级库位',
    type: 'warehouseLocationChild',
    module: 'warehouse/location-child',
    successRoute: '/warehouse/location',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getLocationDetail(id)
      const d = res.data as unknown as Record<string, any>
      // 后端返回枚举英文值（如 SHELF），表单下拉选项 value 是中文，用 _label 回填
      if (d.location_type_label) d.location_type = d.location_type_label
      return d
    },
    submitCreate: (data) => createLocation({
      parent_id: data.parent_id || '',
      location_no: data.location_no,
      location_name: data.location_name,
      simple_code: data.simple_code,
      location_type: data.location_type,
      location_desc: data.location_desc || '',
      status: String(data.status ?? 1),
      sort_no: String(data.sort_no ?? 1),
      remark: data.remark || undefined,
    }),
    submitUpdate: (id, data) => updateLocation(id, {
      parent_id: data.parent_id || undefined,
      location_no: data.location_no || undefined,
      location_name: data.location_name || undefined,
      simple_code: data.simple_code || undefined,
      location_type: data.location_type || undefined,
      location_desc: data.location_desc || undefined,
      status: data.status !== '' && data.status !== undefined ? String(data.status) : undefined,
      sort_no: data.sort_no !== '' && data.sort_no !== undefined ? String(data.sort_no) : undefined,
      remark: data.remark || undefined,
    }),
    tabs: [
      {
        label: '货位信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          // 上级库位（仓库或货位）创建后不可迁移：库位编号/简码/条码与父级路径强绑定，
          // 换父级等于换了一条物理货位；编辑态置灰只读（与仓库名称同款 disabledInEdit 口径）
          { key: 'parent_id', label: '上级库位名称', type: 'tree-select', required: true, placeholder: '请选择上级仓库或货位', span: 8, checkStrictly: true, filterable: true, disabledInEdit: true, treeProps: { label: 'name', children: 'children', value: 'id' }, loadTreeData: async () => { try { const res = await getWarehouseTreeAll(); const warehouses = (res.data.warehouse as any[]) || []; const normalize = (nodes: any[]): any[] => nodes.map(n => ({ id: n.warehouse_id || n.location_id || n.id, name: n.warehouse_name || n.location_name || n.name, children: n.children?.length ? normalize(n.children) : [] })); return normalize(warehouses); } catch { return [] } } },
          { key: 'location_no', label: '货位编号', type: 'input', required: true, placeholder: '请输入货位编号', span: 8 },
          { key: 'location_name', label: '货位名称', type: 'input', required: true, placeholder: '请输入货位名称（不可重命）', span: 8 },
          { key: 'simple_code', label: '简码', type: 'input', required: true, placeholder: '请输入简码', span: 8 },
          { key: 'location_type', label: '货位类型', type: 'select', required: true, placeholder: '请选择货位类型', options: [
            { label: '货架', value: '货架' }, { label: '托盘', value: '托盘' }
          ], span: 8 },
          { key: 'sort_no', label: '排序号', type: 'number', required: true, defaultValue: 1, span: 8, rules: [{ type: 'number', min: 1, message: '排序号必须大于0的整数', trigger: 'blur' }] },
          { key: 'status', label: '状态', type: 'radio', required: true, defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '停用', value: 0 }
          ], span: 8 },
          { key: 'location_desc', label: '货位描述', type: 'textarea', required: true, placeholder: '请输入货位描述', rows: 3, span: 24 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  warehousePlastic: {
    title: '新增塑料盒',
    editTitle: '编辑塑料盒',
    type: 'warehousePlastic',
    module: 'warehouse/plastic',
    successRoute: '/warehouse/plastic',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getPlasticBoxDetail(id)
      const data = res.data as unknown as Record<string, any>
      // 指定长度归一化：0=不指定 → 表单显示为空更直观；同时把「加载时原值」快照到
      // __spec_length_snapshot，提交时仅当用户真改过才传 spec_length——
      // 未绑定/失效产品的盒一旦传了非空长度就会撞后端守卫 400（2026-10-13）。
      // 快照经 Object.assign 进入 formData，submitUpdate 从 submitData 里取用。
      data.__spec_length_snapshot = boxLengthEditValue(data)
      data.spec_length = data.__spec_length_snapshot
      return data
    },
    submitCreate: (data) => createPlasticBox({
      box_name: data.box_name,
      box_code: data.box_code,
      remark: data.remark || undefined,
      // 建档不再接收指定长度（后端 2026-10-13 定稿：长度只在绑定时刻由 PDA 附加）
    }),
    submitUpdate: (id, data) => updatePlasticBox(id, {
      box_name: data.box_name || undefined,
      box_code: data.box_code || undefined,
      // 备注允许显式传空串（后端传空即清空）；undefined/null 由序列化层过滤为「不修改」
      remark: data.remark === undefined || data.remark === null ? undefined : String(data.remark),
      // 仅「用户真改过长度」才传：未绑定/失效产品的盒改名称/备注时绝不带出长度字段；
      // 清空 = 显式传 '0' 解除指定（后端既有能力，仅绑定有效产品且无库存时放行）
      ...boxLengthUpdate(data),
    }),
    tabs: [
      {
        label: '塑料盒信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'box_name', label: '塑料盒名称', type: 'input', required: true, placeholder: '请输入塑料盒名称', span: 8 },
          { key: 'box_code', label: '塑料盒编码', type: 'input', required: true, placeholder: '请输入塑料盒编码', span: 8 },
          { key: 'spec_length_text', label: '当前长度', type: 'input', disabled: true, hiddenInCreate: true, span: 8 },
          { key: 'product_assist_unit_name', label: '产品长度单位', type: 'input', disabled: true, hiddenInCreate: true, span: 8 },
          {
            key: 'spec_length',
            label: '指定长度',
            type: 'input',
            min: 0,
            placeholder: '例如 2.5；0 或留空解除指定',
            span: 8,
            // 建档不再设置长度（后端不接收）；仅编辑态展示，供维护 PDA 已设的长度
            hiddenInCreate: true,
            // 与后端六位小数契约一致；字符串输入避免 Number 精度损失。
            rules: [{
              validator: (_rule: unknown, value: unknown, callback: (err?: Error) => void) => {
                if (value === null || value === undefined || value === '') return callback()
                if (!isValidBoxLength(value)) return callback(new Error('指定长度须为非负数字，最多十二位整数、六位小数'))
                callback()
              },
              trigger: 'blur',
            }],
            // 编辑态按「库存 / 绑定状态」三态置灰，与后端 update 守卫一一对应，避免用户点下去才撞 400
            disabledInEditWhen: (formData: Record<string, any>) => plasticBoxLengthState(formData) !== 'editable',
            hint: (formData: Record<string, any>) => plasticBoxLengthHint(formData),
          },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  // ==================== 销售管理 ====================
  salesOrder: {
    title: '新增销售订单',
    editTitle: '编辑销售订单',
    detailTitle: '销售订单详情',
    type: 'salesOrder',
    module: 'sales/order',
    successRoute: '/sales/order',
    labelWidth: '110px',
    labelPosition: 'top',
    // 动态表格行内动作注册表：AddTemplate 操作列按钮通过它回调（如缺货行「生成订货单」）
    __tableActionHandlers: { shortageBulk: onSalesOrderShortageGenerate },
    // 已有订单的查看、编辑态共用下游单据创建入口。
    extraActions: [
      { key: 'createReceipt', placement: 'header', showInReadonly: true, show: ({ isEdit }) => isEdit },
    ],
    loadDetail: async (id: string) => {
      const res = await getSalesOrderDetailV2(id)
      const data = res.data as any
      // 后端契约：枚举字段返回双份（中文显示名 + 标准值 *_value）。
      // 表单 select 的 value 为标准值，此处将中文回显转为标准值，保证下拉回显与提交判断（如 PREPAYMENT）一致。
      if (data && data.settlement_method_value) {
        data.settlement_method = data.settlement_method_value
      }
      // 明细行补充「可用库存」：销售订单详情不含库存字段，逐行调用产品资料接口获取
      // （/tenant-products/detail 返回 available_stock，已扣减采购退货预占量，与产品列表口径一致）
      if (Array.isArray(data?.items)) {
        await Promise.all(data.items.map(async (item: any) => {
          // 长度录入回显：绑定后端明细 length 原文（写侧入参），记录原值供 items/update 变更判定
          item.length = item.length ?? ''
          item._originalLength = item.length
          item._originalXjxc = item.xjxc
          if (!item.product_id) return
          try {
            const p = await getProductDetail(item.product_id)
            item.available_stock = p.data?.available_stock
          } catch {
            item.available_stock = undefined
          }
        }))
      }
      // 订单图片/附件：详情接口返回的 images/attachments 归一化为 upload 组件可回显的 { url, name }
      return { ...data, ...normalizeUploadDetailFiles(data) }
    },
    // 选中客户 / 编辑态加载完成后，按客户回填只读的预存款余额与赠送余额
    refreshDerivedFields: async (formData: Record<string, any>) => {
      await fillPartyBalances(formData, {
        party: 'customer',
        prepayKey: 'customer_prepayment_balance',
        giftKey: 'customer_gift_balance',
      })
    },
    submitCreate: (data, files) => {
      validateSalesOrderLineGift(Array.isArray(data.items) ? data.items : [])
      // images / attachments 只经 files 走 multipart 文件通道；若把回显的 URL 字符串也带进表单字段，
      // 会与后端 list[UploadFile] 参数冲突导致 422，故显式剔除
      const header = { ...data } as Record<string, any>
      delete header.images
      delete header.attachments
      return createSalesOrderV2({
      ...header,
      prepayment_ratio: header.settlement_method === 'PREPAYMENT' ? (header.prepayment_ratio ?? 0) : undefined,
      items: JSON.stringify(
        (Array.isArray(header.items) ? header.items : []).map((item: any) => ({
          product_id: item.product_id,
          xjxc: item.xjxc ?? 1,
          qty: item.qty,
          discount_price: item.discount_price,
          tax_rate: item.tax_rate,
          // 行级赠送金额（明细级实值）；主单 use_gift_amount 由后端按 Σ明细重算回写，前端不传主单值
          line_use_gift_amount: item.line_use_gift_amount !== undefined && item.line_use_gift_amount !== ''
            ? String(item.line_use_gift_amount)
            : '0',
          line_remark: item.line_remark,
          // 长度（阶段二可选录入）：空值不传，后端按产品默认长度快照处理
          ...(String(item.length ?? '').trim() ? { length: String(item.length).trim() } : {}),
        }))
      ),
      } as any, files)
    },
    submitUpdate: async (_id, data, files) => updateDocumentAndResetAudit('salesOrder', _id, async () => {
      const { items, ...headerData } = data as any
      // 行级赠送校验前置：主单已更新、明细被驳回会留下半截状态
      validateSalesOrderLineGift(Array.isArray(items) ? items : [])
      // 结算方式后端不支持变更（更新接口无该参数），表单编辑态已置灰，此处再从提交体剔除，避免误传；
      // 预付款比例是否回传仍需依据结算方式判断，故先取出再删除。
      const settlementMethod = headerData.settlement_method
      delete headerData.settlement_method
      delete headerData.settlement_method_value
      // images / attachments 同样只走 files 文件通道，剔除回显 URL 字符串（否则与 list[UploadFile] 冲突 422）
      delete headerData.images
      delete headerData.attachments
      // 非预付方式不发送预付款比例，避免把表单默认值0传给后端（与 submitCreate 口径一致）
      headerData.prepayment_ratio = settlementMethod === 'PREPAYMENT' ? (headerData.prepayment_ratio ?? undefined) : undefined
      await updateSalesOrderV2(headerData as any, files as { images?: File[]; attachments?: File[] } | undefined)
      if (!Array.isArray(items) || items.length === 0) return

      const existingItems = items.filter((item: any) => String(item?.sales_order_item_id || '').trim())
      const newItems = items.filter((item: any) => !String(item?.sales_order_item_id || '').trim())

      if (existingItems.length > 0) {
        await updateSalesOrderItems(
          headerData.sales_order_id,
          existingItems.map((item: any) => ({
            sales_order_item_id: item.sales_order_item_id,
            xjxc: item.xjxc !== item._originalXjxc ? item.xjxc : undefined,
            qty: item.qty,
            discount_price: item.discount_price,
            tax_rate: item.tax_rate,
            line_use_gift_amount: item.line_use_gift_amount,
            line_remark: item.line_remark,
            // 长度 None-skip：未变更不传；清空传空串；已发送仓库（ws==1）变更由后端 400 拦截
            length: String(item.length ?? '').trim() !== String(item._originalLength ?? '').trim()
              ? String(item.length ?? '').trim()
              : undefined,
          }))
        )
      }

      if (newItems.length > 0) {
        await addSalesOrderItems(
          headerData.sales_order_id,
          newItems.map((item: any) => ({
            product_id: item.product_id,
            xjxc: item.xjxc ?? 1,
            qty: item.qty,
            discount_price: item.discount_price,
            tax_rate: item.tax_rate,
            line_use_gift_amount: item.line_use_gift_amount,
            line_remark: item.line_remark,
            ...(String(item.length ?? '').trim() ? { length: String(item.length).trim() } : {}),
          }))
        )
      }
    }),
    tabs: [
      {
        label: '基本信息',
        fields: [
          { key: 'section-base', label: '订单信息', type: 'section', span: 24 },
          { key: 'bill_type', label: '单据类型', type: 'select', required: true, placeholder: '请选择单据类型', options: [
            { label: '销售', value: 'SALES' }, { label: '售后', value: 'AFTER_SALE' }
          ], span: 8 },
          { key: 'settlement_method', label: '结算方式', type: 'select', required: true, placeholder: '请选择结算方式', disabledInEdit: true, valueLabels: { CREDIT: '挂账' }, options: [
            { label: '现结', value: 'CASH' }, { label: '月结', value: 'MONTHLY' }, { label: '预付款', value: 'PREPAYMENT' }
          ], span: 8 },
          { key: 'customer_id', label: '客户', type: 'input-suffix', required: true, placeholder: '请选择客户', dialogType: 'customer', labelKey: 'customer_name', span: 8 },
          { key: 'outbound_date', label: '出库日期', type: 'date', placeholder: '请选择出库日期', span: 8 },
          { key: 'prepayment_ratio', label: '预付款比例(%)', type: 'number', defaultValue: 0, span: 8,
            visible: (formData: Record<string, any>) => formData.settlement_method === 'PREPAYMENT' },
          { key: 'section-delivery', label: '收货与配送', type: 'section', span: 24 },
          { key: 'city', label: '所在城市', type: 'tree-select', placeholder: '请选择省份 / 城市', span: 8, filterable: true, clearable: true, treeProps: { label: 'label', children: 'children', value: 'value' }, loadTreeData: () => loadCityTree(), regionSource: true, syncTo: 'receive_address', syncTransform: (v: any) => (v ? String(v).replace(/\s*\/\s*/g, '') : v) },
          { key: 'receive_address', label: '收货地址', type: 'input', placeholder: '请输入收货地址', span: 16 },
          { key: 'delivery_method', label: '配送方式', type: 'select', placeholder: '请选择配送方式', options: [
            { label: '配送', value: 'DELIVERY' }, { label: '快递', value: 'EXPRESS' }, { label: '自提', value: 'SELF_PICKUP' }
          ], span: 8 },
          { key: 'carrier_company_id', label: '承运公司', type: 'select', placeholder: '请选择承运公司', span: 8,
            loadOptions: async () => {
              if (!usePermissionStore().hasPerm('perm_api_crm_query_logistics')) return []
              const res = await getLogisticsCompanyList({})
              return (res.data?.logistics_company || []).map((c: any) => ({ label: c.company_name, value: c.logistics_company_id }))
            }
          },
          { key: 'settlement_bank_id', label: '结算银行', type: 'select', placeholder: '请选择结算银行', span: 8,
            loadOptions: async () => {
              if (!usePermissionStore().hasPerm('perm_api_fin_list_bank')) return []
              const res = await getBankAccountList({ page_size: 100 } as any)
              return (res.data?.items || []).map((b: any) => ({ label: `${b.bank_name} - ${b.account_name}`, value: b.bank_account_id }))
            }
          },
          { key: 'customer_remark', label: '客户备注', type: 'textarea', placeholder: '请输入客户备注', rows: 3, span: 24 }
        ]
      },
      {
        label: '订单明细',
        fields: [
          { key: 'items', label: '', type: 'dynamic-table', span: 24,
            addLabel: '添加产品',
            addViaDialog: true,
            addDialogType: 'product',
            // 产品弹窗多选：一次勾选多个产品，按勾选顺序逐行追加为销售明细
            addDialogMultiple: true,
            showIndex: true,
            columns: [
              { key: 'product_code', label: '产品编号', width: 130, type: 'display' },
              { key: 'product_name', label: '产品名称', width: 160, type: 'display' },
              { key: 'xjxc', label: '先进先出', width: 110, type: 'select',
                options: [{ label: '已启用', value: 1 }, { label: '未启用', value: 0 }] },
              { key: 'category_name', label: '分类', width: 110 },
              { key: 'unit_name', label: '单位', width: 80 },
              { key: 'length', label: '长度', width: 110, type: 'input', placeholder: '如 2.5m' },
              { key: 'available_stock', label: '可用库存', width: 110, type: 'display' },
              { key: 'qty', label: '数量', required: true, width: 100, type: 'input', onInput: onSalesOrderQtyInput },
              { key: 'actual_out_qty', label: '实际出库', width: 100, type: 'display' },
              { key: 'pending_out_qty', label: '待出库', width: 100, type: 'display' },
              { key: 'pending_return_qty', label: '待退货', width: 100, type: 'display' },
              { key: 'discount_price', label: '折后单价', required: true, width: 120, type: 'input' },
              { key: 'tax_rate', label: '税率', width: 90, type: 'input' },
              { key: 'line_sales_amount', label: '总原价', width: 100, type: 'computed',
                compute: (row: Record<string, any>) => {
                  const ls = Number(row.line_sales_amount)
                  if (row.line_sales_amount !== undefined && row.line_sales_amount !== null && row.line_sales_amount !== '' && !isNaN(ls)) return ls.toFixed(2)
                  const sp = Number(row.sale_price) * Number(row.qty)
                  if (!isNaN(sp) && sp > 0) return sp.toFixed(2)
                  return ((Number(row.discount_price) || 0) * (Number(row.qty) || 0)).toFixed(2)
                } },
              { key: 'line_payable_amount', label: '总应支付价', width: 100, type: 'computed',
                compute: (row: Record<string, any>) => {
                  const lr = Number(row.line_receivable_amount)
                  if (row.line_receivable_amount !== undefined && row.line_receivable_amount !== null && row.line_receivable_amount !== '' && !isNaN(lr)) return lr.toFixed(2)
                  return ((Number(row.discount_price) || 0) * (Number(row.qty) || 0)).toFixed(2)
                } },
              { key: 'line_gift_amount', label: '总优惠金额', width: 100, type: 'computed',
                compute: (row: Record<string, any>) => {
                  const ls = Number(row.line_sales_amount)
                  const lr = Number(row.line_receivable_amount)
                  if (row.line_sales_amount !== undefined && row.line_receivable_amount !== undefined && row.line_receivable_amount !== null && row.line_receivable_amount !== '' && !isNaN(ls) && !isNaN(lr)) return (ls - lr).toFixed(2)
                  const ug = Number(row.use_gift_amount)
                  if (!isNaN(ug) && ug > 0) return ug.toFixed(2)
                  return '0.00'
                } },
              // 行级「使用赠送金额」：明细级实值，主单 use_gift_amount = 各行之和（后端重算回写）
              // 校验口径（与后端一致）：非负、≤ 本行含税金额（折后单价 × 数量 × (1 + 税率)）；
              // 另受行级联合校验约束：行赠送 + 行应摊预存款 ≤ 本行应付（应付为 0 的行不可使用赠送）
              { key: 'line_use_gift_amount', label: '使用赠送金额', width: 130, type: 'input', placeholder: '0.00' },
              { key: 'line_remark', label: '备注', width: 140, type: 'input' }
            ]
          },
          { key: 'section-amount', label: '金额调整', type: 'section', span: 24 },
          { key: 'use_prepayment_amount', label: '使用预付款', type: 'number', defaultValue: 0, span: 8 },
          // 客户余额（只读展示，来源：客户详情接口；选中客户时自动回填）
          // 说明：主单「使用赠送金额」已由后端改为 Σ明细行赠送的派生只读值，不再接受主单入参，故此处只做展示。
          { key: 'use_gift_amount', label: '使用赠送金额', type: 'computed', defaultValue: '0.00', span: 8,
            compute: (fd: Record<string, any>) => sumLineGiftAmount(fd.items) },
          { key: 'customer_prepayment_balance', label: '客户预存款余额', type: 'computed', money: true, span: 8 },
          { key: 'customer_gift_balance', label: '客户赠送余额', type: 'computed', money: true, span: 8 },
          { key: 'rounding_amount', label: '抹零金额', type: 'number', defaultValue: 0, span: 8 },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          // 后端契约：create 全量写入；update 为「追加上传」（已有数量 + 新增 ≤ 5），不改不传。
          // 编辑态删除已有文件会即时调用 images/delete（已审核 / 仓库已完成单据会被后端拦截）。
          { key: 'images', label: '订单图片', type: 'image-upload', maxImages: 5, span: 24,
            uploadTip: (maxMb) => `支持图片文件，单张不超过 ${maxMb}MB，最多 5 张；编辑时删除立即生效，新上传的图片在保存后追加`,
            onDeleteRemote: async (file: { url: string; name?: string }, editId: string) => { await deleteSalesOrderImages(editId, [file.url]) } },
          { key: 'attachments', label: '订单附件', type: 'file-upload', maxFiles: 5, span: 24,
            uploadTip: (maxMb) => `单个附件不超过 ${maxMb}MB，最多 5 个；编辑时删除立即生效，新上传的附件在保存后追加`,
            onDeleteRemote: async (file: { url: string; name?: string }, editId: string) => { await deleteSalesOrderAttachments(editId, [file.url]) } }
        ]
      }
    ]
  },

  salesReturn: {
    title: '新增销售退货单',
    editTitle: '编辑销售退货单',
    type: 'salesReturn',
    module: 'sales/return',
    successRoute: '/sales/return',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getSalesReturnDetailV2(id)
      const data = res.data as any
      const uploadFiles = normalizeUploadDetailFiles(data)
      return {
        ...data,
        ...uploadFiles,
        return_method: data.return_method_label || data.return_method,
        has_sales_record: String(data.has_sales_record ?? '1'),
        items: Array.isArray(data.items)
          ? data.items.map((item: any) => ({
              ...item,
              // 产品状态统一规范成中文：后端可能返回标准值/旧枚举，历史脏值（如 coroutine 串）
              // 不能直接展示；未知值按「完好」兜底，保存后会回写为标准值
              product_status: normalizeSalesReturnProductStatus(item.product_status, item.product_status_label),
              // 后端 _serialize_sr_item 不返回订单维度字段，但「选择可退明细」弹窗依赖
              // sales_order_id 做同单锁定（后端 items/create 要求明细必须属于本退货单
              // 关联的销售订单）。这里从主单补齐，避免锁定退化导致选到他单明细被 400 驳回。
              sales_order_id: item.sales_order_id || data.sales_order_id || '',
              sales_order_no: item.sales_order_no || data.sales_order_no || '',
              // 长度录入回显：绑定明细 length 原文（写侧入参）；记录原值供 items/update 变更判定。
              // 关联明细长度由后端强制快照上游销售明细，前端只读展示、提交时禁传。
              length: item.length ?? '',
              _originalLength: item.length ?? '',
            }))
          : data.items,
      }
    },
    submitCreate: async (data, files, extra?: { recreateSource?: { source_doc_id: string; source_doc_type: string } | null }) => {
      if (!data.customer_id) throw new Error('请选择客户')
      if (!data.return_method) throw new Error('请选择退货方式')
      const rows: any[] = data.items || []
      const returnMethod = normalizeReturnMethod(data.return_method)
      // 主单级模式判定：明细全部无销售明细ID = 无销售记录退货（走 product_id 分支）
      const noSalesRecord = rows.length > 0 && !rows.some((r: any) => String(r?.sales_order_item_id || '').trim())
      if (noSalesRecord && returnMethod === 'REFUND_ONLY') {
        throw new Error('仅退款退货请选择关联销售明细，不能添加无销售订单产品')
      }
      if (noSalesRecord) {
        const badRow = rows.find((r: any) => !String(r?.product_id || '').trim())
        if (badRow) throw new Error(`明细「${badRow.product_name || ''}」缺少产品信息，请重新选择`)
        const items = rows.map((row: any) => ({
          product_id: row.product_id,
          product_code: row.product_code || undefined,
          product_name: row.product_name || undefined,
          specification: row.specification || undefined,
          color: row.color || undefined,
          unit_id: row.unit_id || undefined,
          unit_name: row.unit_name || undefined,
          return_qty: String(row.return_qty ?? 1),
          return_price: String(row.return_price || '0'),
          product_status: row.product_status || undefined,
          // 无单据货：可选录入长度（非空才传；后端按产品辅助单位 m/mm 校验，缺失/非法 400）
          ...(String(row.length ?? '').trim() ? { length: String(row.length).trim() } : {}),
          remark: row.remark || undefined,
        }))
        return createSalesReturnV2({
          customer_id: data.customer_id,
          return_method: returnMethod,
          items: JSON.stringify(items),
          // 无销售记录：不传 sales_order_id（传了会被后端 400）
          has_sales_record: '0',
          return_date: formatDate(data.return_date) || undefined,
          inbound_date: formatDate(data.inbound_date) || undefined,
          remark: data.remark || undefined,
          source_sales_return_id: extra?.recreateSource?.source_doc_id && extra.recreateSource.source_doc_type === 'sales_return'
            ? extra.recreateSource.source_doc_id
            : undefined,
        }, files)
      }
      if (returnMethod === 'REFUND_ONLY') {
        validateRefundOnlyReturnItems(rows, { orderIdKey: 'sales_order_id' })
      }
      const items = (data.items as any[] || []).map((row: any) => ({
        sales_order_item_id: row.sales_order_item_id,
        return_qty: String(row.return_qty ?? 1),
        return_price: String(row.return_price || '0'),
        product_status: row.product_status || undefined,
        remark: row.remark || undefined,
      }))
      if (!items.length) throw new Error('请至少添加一条退货明细')
      const salesOrderId = (data.items as any[])[0]?.sales_order_id
      if (!salesOrderId) throw new Error('退货明细缺少关联销售订单信息，请重新选择')
      return createSalesReturnV2({
        customer_id: data.customer_id,
        return_method: returnMethod,
        items: JSON.stringify(items),
        has_sales_record: '1',
        sales_order_id: salesOrderId,
        return_date: formatDate(data.return_date) || undefined,
        inbound_date: formatDate(data.inbound_date) || undefined,
        remark: data.remark || undefined,
        // 重置创建：携带源退货单ID（后端校验 2/3 状态且未被重新创建过，成功后写映射记录）
        source_sales_return_id: extra?.recreateSource?.source_doc_id && extra.recreateSource.source_doc_type === 'sales_return'
          ? extra.recreateSource.source_doc_id
          : undefined,
      }, files)
    },
    submitUpdate: async (id, data, files) => {
      const { items, ...headerData } = data as any
      const returnMethod = normalizeReturnMethod(headerData.return_method) || undefined
      const isReturnOnly = returnMethod === 'RETURN_ONLY'
      const isRefundOnly = returnMethod === 'REFUND_ONLY'
      const existingItems = Array.isArray(items) ? items.filter((item: any) => String(item?.sales_return_item_id || '').trim()) : []
      const newItems = Array.isArray(items) ? items.filter((item: any) => !String(item?.sales_return_item_id || '').trim()) : []
      if (isRefundOnly) {
        validateRefundOnlyReturnItems(existingItems, { orderIdKey: 'sales_order_id', checkCaps: false })
        const noOrder = newItems.find((item: any) => !String(item?.sales_order_item_id || '').trim())
        if (noOrder) throw new Error('仅退款退货请选择关联销售明细，不能添加无销售订单产品')
        validateRefundOnlyReturnItems(newItems, { orderIdKey: 'sales_order_id' })
      }

      // 行级校验统一前置到主单更新之前：否则主单已保存、明细却被驳回，会留下半截状态
      if (existingItems.length > 0 || newItems.length > 0) {
        const updatableExisting = existingItems.filter((item: any) => Number(item?.warehouse_task_status || 0) !== 1)
        // 已入库明细：改后数量不得低于仓库已操作数量（后端 items/update 同口径校验）
        const qtyConflict = updatableExisting.find(
          (item: any) => Number(item.actual_in_stock_qty || 0) > 0 && Number(item.return_qty || 0) < Number(item.actual_in_stock_qty || 0)
        )
        if (qtyConflict) {
          throw new Error(`「${qtyConflict.product_name || '退货明细'}」退货数量不得小于仓库已操作数量（${qtyConflict.actual_in_stock_qty}）`)
        }
        // 仅退货的单价必须为 0，其余方式要求正数。
        const priceInvalid = [...updatableExisting.filter((item: any) => Number(item.actual_in_stock_qty || 0) <= 0), ...newItems]
          .find((item: any) => {
            const price = Number(item.return_price || 0)
            return isReturnOnly ? price !== 0 : !(price > 0)
          })
        if (priceInvalid) {
          const requirement = isReturnOnly ? '仅退货的单价必须为 0' : isRefundOnly ? '退款金额必须大于 0' : '退货单价必须大于 0'
          throw new Error(`「${priceInvalid.product_name || '退货明细'}」${requirement}`)
        }
      }

      await updateSalesReturnV2({
        sales_return_id: id,
        return_method: returnMethod,
        return_date: formatDate(headerData.return_date) || undefined,
        inbound_date: formatDate(headerData.inbound_date) || undefined,
        remark: headerData.remark || undefined,
      }, files)

      if (!Array.isArray(items) || items.length === 0) return

      // 后端 items/update 为批量接口，且按「明细级仓库操作状态」分级拦截：
      // - warehouse_task_status === 1（仓库已确认完成）→ 整条禁改，出现即整批 400
      // - actual_in_stock_qty > 0（已入库未确认）→ 只许改数量，提交非数量字段即整批 400
      // 因此提交前必须按同一口径分流，否则一条不可改的明细会连带让新增明细也存不进去。
      const lockedItems = existingItems.filter((item: any) => Number(item?.warehouse_task_status || 0) === 1)
      const updatableItems = existingItems.filter((item: any) => Number(item?.warehouse_task_status || 0) !== 1)

      if (lockedItems.length > 0) {
        showErrorDialog(`${lockedItems.length} 条明细仓库已确认完成，本次保存未包含其改动`)
      }

      if (updatableItems.length > 0) {
        await updateSalesReturnItems(
          id,
          updatableItems.map((item: any) => {
            const payload: any = {
              sales_return_item_id: item.sales_return_item_id,
              return_qty: String(item.return_qty ?? 1),
            }
            // 已有仓库入库操作的明细，后端只允许修改数量（多传非数量字段即 400）
            if (Number(item.actual_in_stock_qty || 0) <= 0) {
              payload.return_price = String(item.return_price || '0')
              payload.product_status = item.product_status || undefined
              payload.remark = item.remark || undefined
              // 无单据明细长度：仅变更才传（None-skip / 原值幂等）；关联明细禁传（后端强制快照）。
              // 控件可编辑性已由 ReturnDetailTable 按「主单 ws=0 且明细 wts=0」锁定，此处变更判定双保险。
              if (!String(item.sales_order_item_id || '').trim()) {
                const nextLength = String(item.length ?? '').trim()
                if (nextLength !== String(item._originalLength ?? '').trim()) payload.length = nextLength
              }
            }
            return payload
          })
        )
      }

      if (newItems.length > 0) {
        await addSalesReturnItems(
          id,
          newItems.map((item: any) => {
            // 无销售记录模式：后端 items/create 按主单 has_sales_record 走 product_id 分支，
            // 传 sales_order_item_id 会被判为缺失产品ID
            if (!String(item.sales_order_item_id || '').trim()) {
              return {
                product_id: item.product_id,
                product_code: item.product_code || undefined,
                product_name: item.product_name || undefined,
                specification: item.specification || undefined,
                color: item.color || undefined,
                unit_id: item.unit_id || undefined,
                unit_name: item.unit_name || undefined,
                return_qty: String(item.return_qty ?? 1),
                return_price: String(item.return_price || '0'),
                product_status: item.product_status || undefined,
                // 无单据货新增明细：可选录入长度（非空才传）
                ...(String(item.length ?? '').trim() ? { length: String(item.length).trim() } : {}),
                remark: item.remark || undefined,
              }
            }
            return {
              sales_order_item_id: item.sales_order_item_id,
              return_qty: String(item.return_qty ?? 1),
              return_price: String(item.return_price || '0'),
              product_status: item.product_status || undefined,
              remark: item.remark || undefined,
            }
          })
        )
      }
    },
    tabs: [
      {
        label: '退货信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'customer_id', label: '客户', type: 'input-suffix', required: true, placeholder: '请选择客户', dialogType: 'customer', labelKey: 'customer_name', span: 8 },
          { key: 'return_method', label: '退货方式', type: 'select', required: true, placeholder: '请选择退货方式', options: [
            { label: '退货退款', value: '退货退款' }, { label: '仅退货', value: '仅退货' }, { label: '仅退款', value: '仅退款' }
          ], span: 8 },
          { key: 'return_date', label: '退货日期', type: 'date', placeholder: '请选择退货日期', span: 8 },
          { key: 'inbound_date', label: '预计入库日期', type: 'date', placeholder: '请选择预计入库日期', span: 8 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 2, span: 24 },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '单据图片', type: 'image-upload', maxImages: 5, span: 24 },
          { key: 'attachments', label: '单据附件', type: 'file-upload', maxFiles: 5, span: 24 },
        ]
      },
      {
        label: '退货明细',
        fields: [
          { key: 'items', label: '', type: 'dynamic-table', span: 24,
            addLabel: '选择退货明细',
            addViaDialog: true,
            addDialogType: 'sales-return-item',
            // 无销售记录退货：直接选产品，不关联销售订单（与主入口互斥，见 AddTemplate 模式锁定）
            extraAdd: { label: '添加无销售订单产品', dialogType: 'no-order-product', supplierFilter: false },
            showIndex: true,
            columns: [
              { key: 'sales_order_no', label: '销售单号', width: 170 },
              { key: 'product_code', label: '产品编码', width: 120 },
              { key: 'product_name', label: '产品名称', width: 150 },
              { key: 'unit_name', label: '单位', width: 70 },
              { key: 'remaining', label: '可退余量', width: 80 },
              { key: 'return_qty', label: '退货数量', required: true, width: 100, type: 'input' },
              { key: 'return_price', label: '退货单价', required: true, width: 110, type: 'input' },
              { key: 'product_status', label: '产品状态', width: 110, type: 'select', options: [
                { label: '完好', value: '完好' }, { label: '轻微损坏', value: '轻微损坏' },
                { label: '严重损坏', value: '严重损坏' }, { label: '报废', value: '报废' }
              ] },
              { key: 'remark', label: '备注', type: 'input' },
            ]
          }
        ]
      }
    ]
  },

  salesAfterSales: {
    title: '新增售后单',
    editTitle: '编辑售后单',
    type: 'salesAfterSales',
    module: 'sales/after-sales',
    successRoute: '/sales/after-sales',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getAfterSaleDetail(id)
      return res.data
    },
    submitCreate: (data) => createAfterSale(data),
    submitUpdate: (id, data) => updateAfterSale(id, data),
    tabs: [
      {
        label: '售后信息',
        fields: [
          { key: 'section-base', label: '售后基本信息', type: 'section', span: 24 },
          { key: 'serviceNo', label: '单据编号', type: 'input', required: true, placeholder: '请输入单据编号', span: 8 },
          { key: 'urgency', label: '紧急程度', type: 'select', required: true, placeholder: '请选择紧急程度', options: [
            { label: '紧急', value: '紧急' }, { label: '一般', value: '一般' }, { label: '低', value: '低' }
          ], span: 8 },
          { key: 'customerName', label: '客户', type: 'input', required: true, placeholder: '请输入客户名称', span: 8 },
          { key: 'contactPerson', label: '客户联系人', type: 'input', placeholder: '请输入客户联系人', span: 8 },
          { key: 'contactPhone', label: '联系电话', type: 'input', placeholder: '请输入联系电话', span: 8 },
          { key: 'repairAddress', label: '维修地址', type: 'input', placeholder: '请输入维修地址', span: 8 },
          { key: 'handler', label: '指派人', type: 'input', placeholder: '请输入指派人', span: 8 },
          { key: 'serviceDate', label: '售后日期', type: 'date', placeholder: '请选择售后日期', span: 8 },
          { key: 'section-detail', label: '售后明细', type: 'section', span: 24 },
          { key: 'serviceType', label: '售后类型', type: 'select', placeholder: '请选择售后类型', options: [
            { label: '维修', value: '维修' }, { label: '换货', value: '换货' }, { label: '退货', value: '退货' }, { label: '补发', value: '补发' }
          ], span: 8 },
          { key: 'responsiblePerson', label: '责任人', type: 'input', placeholder: '请输入责任人', span: 8 },
          { key: 'salesOrderNo', label: '销售单号', type: 'input', placeholder: '请输入关联销售单号', span: 8 },
          { key: 'productCode', label: '产品编号', type: 'input', placeholder: '请输入产品编号', span: 8 },
          { key: 'productName', label: '产品名称', type: 'input', placeholder: '请输入产品名称', span: 8 },
          { key: 'productType', label: '产品类型', type: 'input', placeholder: '请输入产品类型', span: 8 },
          { key: 'spec', label: '产品规格', type: 'input', placeholder: '请输入产品规格', span: 8 },
          { key: 'color', label: '颜色', type: 'input', placeholder: '请输入颜色', span: 8 },
          { key: 'unit', label: '计量单位', type: 'select', placeholder: '请选择计量单位', options: [], span: 8, loadOptions: () => loadProductUnitNameOptions() },
          { key: 'quantity', label: '数量', type: 'number', defaultValue: 1, span: 8 },
          { key: 'serviceFee', label: '售后费用', type: 'number', defaultValue: 0, span: 8 },
          { key: 'serviceReason', label: '售后原因', type: 'textarea', placeholder: '请输入售后原因', rows: 2, span: 24 },
          { key: 'solution', label: '解决方案', type: 'textarea', placeholder: '请输入解决方案', rows: 2, span: 24 },
          { key: 'finalResult', label: '最终结果', type: 'input', placeholder: '请输入最终结果', span: 8 },
          { key: 'detailRemark', label: '明细备注', type: 'textarea', placeholder: '请输入明细备注', rows: 2, span: 24 },
          { key: 'auditStatus', label: '审核状态', type: 'radio', defaultValue: '待审核', options: [
            { label: '待审核', value: '待审核' }, { label: '审核通过', value: '审核通过' }, { label: '审核驳回', value: '审核驳回' }
          ], span: 8 }
        ]
      }
    ]
  },

  salesReconciliation: {
    title: '新增对账单',
    editTitle: '编辑对账单',
    type: 'salesReconciliation',
    module: 'sales/reconciliation',
    successRoute: '/sales/reconciliation',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getReconciliationDetail(id)
      return res.data
    },
    submitCreate: (data) => createReconciliation(data),
    submitUpdate: (id, data) => updateReconciliation(id, data),
    tabs: [
      {
        label: '对账信息',
        fields: [
          { key: 'section-base', label: '对账基本信息', type: 'section', span: 24 },
          { key: 'reconciliationNo', label: '单据编号', type: 'input', required: true, placeholder: '请输入单据编号', span: 8 },
          { key: 'customerName', label: '客户', type: 'input', required: true, placeholder: '请输入客户名称', span: 8 },
          { key: 'settleDays', label: '月结时长(天)', type: 'number', defaultValue: 30, span: 8 },
          { key: 'settleDate', label: '结算日', type: 'input', placeholder: '请输入结算日', span: 8 },
          { key: 'period', label: '对账月份', type: 'date', placeholder: '请选择对账月份', span: 8 },
          { key: 'section-amount', label: '金额信息', type: 'section', span: 24 },
          { key: 'reconciliationAmount', label: '本次对账金额', type: 'number', required: true, defaultValue: 0, span: 8 },
          { key: 'discountRate', label: '折扣比例', type: 'number', defaultValue: 0, span: 8 },
          { key: 'discountAmount', label: '折扣金额', type: 'number', defaultValue: 0, span: 8 },
          { key: 'adjustAmount', label: '加减金额', type: 'number', defaultValue: 0, span: 8 },
          { key: 'receivableAmount', label: '应收金额', type: 'number', defaultValue: 0, span: 8 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  purchaseSupplierType: {
    title: '新增供应商类型',
    editTitle: '编辑供应商类型',
    type: 'purchaseSupplierType',
    module: 'purchase/supplier-type',
    successRoute: '/purchase/supplier-type',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getSupplierTypeDetail(id)
      const data = res.data as any
      return Array.isArray(data.supplier_type) ? (data.supplier_type[0] || {}) : data.supplier_type
    },
    submitCreate: (data) => createSupplierType({
      type_name: data.type_name,
      status: Number(data.status),
      remark: data.remark
    }),
    submitUpdate: (id, data) => updateSupplierType({
      supplier_type_id: id,
      type_name: data.type_name,
      status: Number(data.status),
      remark: data.remark
    }),
    tabs: [
      {
        label: '供应商类型',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'type_name', label: '类型名称', type: 'input', required: true, placeholder: '请输入类型名称', span: 12 },
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '禁用', value: 0 }
          ], span: 12 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  purchaseSupplier: {
    title: '新增供应商档案',
    editTitle: '编辑供应商档案',
    type: 'purchaseSupplier',
    module: 'purchase/supplier',
    successRoute: '/purchase/supplier',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getSupplierDetail(id)
      const data = res.data as any
      const detail = Array.isArray(data.supplier) ? (data.supplier[0] || {}) : (data.supplier || {})
      if (!Array.isArray(data.supplier) || data.supplier.length !== 1 || detail.supplier_id !== id) throw new Error('供应商详情返回不完整，请刷新重试')
      return {
        ...detail,
        ...normalizeUploadDetailFiles(detail),
        restricted_sensitive_fields: data.restricted_sensitive_fields,
      }
    },
    submitCreate: (data, files) => createSupplier({
      supplier_name: data.supplier_name,
      // 供应商代号（external_code）：后端 TenantCreateSupplierRequest 必传
      external_code: data.external_code,
      short_name: data.short_name,
      supplier_type_id: data.supplier_type_id,
      area_id: data.area_id,
      detail_address: data.detail_address,
      phone1: data.phone1,
      phone2: data.phone2,
      fax_no: data.fax_no,
      email: data.email,
      principal_phone: data.principal_phone,
      business_contact: data.business_contact,
      contact_phone: data.contact_phone,
      bank_name: data.bank_name,
      bank_account: data.bank_account,
      payee_name: data.payee_name,
      purchaser_user_id: data.purchaser_user_id,
      is_monthly_settlement: Number(data.is_monthly_settlement ?? 0),
      monthly_days: Number(data.is_monthly_settlement) === 1 ? data.monthly_days : 0,
      settlement_day: Number(data.is_monthly_settlement) === 1 ? data.settlement_day : 0,
      status: Number(data.status),
      credit_amount: data.credit_amount,
      gift_amount: data.gift_amount,
      remark: data.remark
    }, files),
    submitUpdate: (id, data, files) => updateSupplier({
      supplier_id: id,
      supplier_name: data.supplier_name,
      // 供应商代号（external_code）：后端 TenantUpdateSupplierRequest 必传（唯一性校验排除自身）
      external_code: data.external_code,
      short_name: data.short_name,
      supplier_type_id: data.supplier_type_id,
      area_id: data.area_id,
      detail_address: data.detail_address,
      phone1: data.phone1,
      phone2: data.phone2,
      fax_no: data.fax_no,
      email: data.email,
      principal_phone: data.principal_phone,
      business_contact: data.business_contact,
      contact_phone: data.contact_phone,
      bank_name: data.bank_name,
      bank_account: data.bank_account,
      payee_name: data.payee_name,
      purchaser_user_id: data.purchaser_user_id,
      is_monthly_settlement: data.is_monthly_settlement != null && data.is_monthly_settlement !== '' ? Number(data.is_monthly_settlement) : undefined,
      monthly_days: data.is_monthly_settlement == null || data.is_monthly_settlement === '' ? undefined : Number(data.is_monthly_settlement) === 1 ? data.monthly_days : 0,
      settlement_day: data.is_monthly_settlement == null || data.is_monthly_settlement === '' ? undefined : Number(data.is_monthly_settlement) === 1 ? data.settlement_day : 0,
      status: data.status != null && data.status !== '' ? Number(data.status) : undefined,
      remark: data.remark
    }, files),
    tabs: [
      {
        label: '基础资料',
        fields: [
          { key: 'section-base', label: '基础信息', type: 'section', span: 24 },
          { key: 'supplier_name', label: '供应商名称', type: 'input', required: true, rules: [{ type: 'string', whitespace: true, message: '请输入供应商名称', trigger: [] }], placeholder: '请输入供应商名称', span: 8 },
          // 供应商代号（external_code）：与外部系统对照用，后端 TenantCreateSupplierRequest 必传、租户内未删唯一
          { key: 'external_code', label: '供应商代号', type: 'input', required: true, rules: [{ type: 'string', whitespace: true, message: '请输入供应商代号', trigger: [] }], placeholder: '请输入供应商代号', span: 8 },
          { key: 'short_name', label: '简称', type: 'input', required: true, rules: [{ type: 'string', whitespace: true, message: '请输入简称', trigger: [] }], placeholder: '请输入简称', span: 8 },
          { key: 'supplier_type_id', label: '供应商类型', type: 'select', required: true, placeholder: '请选择供应商类型', clearable: true, filterable: true, options: [], span: 8, loadOptions: async () => { try { const res = await getSupplierTypeList(); return (res.data.supplier_type || []).map((t: any) => ({ label: t.type_name, value: t.supplier_type_id })) } catch { return [] } } },
          { key: 'area_id', label: '所在区域', type: 'tree-select', required: true, placeholder: '请选择所在区域', clearable: true, filterable: true, span: 8, checkStrictly: true, treeProps: { label: 'area_name', children: 'children', value: 'area_id' }, loadTreeData: async () => { if (!usePermissionStore().hasPerm('perm_api_emp_query_areas')) return []; try { const res = await getAreaListAll(); return res.data.area || [] } catch { return [] } } },
          { key: 'detail_address', label: '详细地址', type: 'input', required: true, rules: [{ type: 'string', whitespace: true, message: '请输入详细地址', trigger: [] }], placeholder: '请输入详细地址', span: 16 },
          { key: 'phone1', label: '电话1', type: 'input', required: true, rules: [{ type: 'string', whitespace: true, message: '请输入电话1', trigger: [] }], placeholder: '请输入电话', span: 8 },
          { key: 'phone2', label: '电话2', type: 'input', placeholder: '请输入电话', span: 8 },
          { key: 'fax_no', label: '传真号', type: 'input', placeholder: '请输入传真号', span: 8 },
          { key: 'email', label: '邮箱', type: 'input', required: true, rules: [{ type: 'string', whitespace: true, message: '请输入邮箱', trigger: [] }], placeholder: '请输入邮箱', span: 8 },
          { key: 'status', label: '状态', type: 'radio', defaultValue: 1, options: [
            { label: '启用', value: 1 }, { label: '禁用', value: 0 }
          ], span: 8 },
          { key: 'is_monthly_settlement', label: '是否月结', type: 'radio', required: true, defaultValue: 0, options: [
            { label: '是', value: 1 }, { label: '否', value: 0 }
          ], span: 8 },
          { key: 'monthly_days', label: '月结天数', type: 'number', required: true, defaultValue: 0, min: 0, visible: (data) => Number(data.is_monthly_settlement) === 1, rules: [{ transform: (value: any) => value == null || value === '' ? value : Number(value), type: 'integer', min: 1, message: '月结天数必须为大于0的整数', trigger: [] }], span: 8 },
          { key: 'settlement_day', label: '结算日', type: 'number', required: true, defaultValue: 0, min: 0, visible: (data) => Number(data.is_monthly_settlement) === 1, rules: [{ transform: (value: any) => value == null || value === '' ? value : Number(value), type: 'integer', min: 1, message: '结算日必须为大于0的整数', trigger: [] }], span: 8 },
          { key: 'principal_phone', label: '负责人电话', type: 'input', required: true, rules: [{ type: 'string', whitespace: true, message: '请输入负责人电话', trigger: [] }], placeholder: '请输入负责人电话', span: 8 },
          { key: 'business_contact', label: '业务联系人', type: 'input', required: true, rules: [{ type: 'string', whitespace: true, message: '请输入业务联系人', trigger: [] }], placeholder: '请输入业务联系人', span: 8 },
          { key: 'contact_phone', label: '联系人电话', type: 'input', required: true, rules: [{ type: 'string', whitespace: true, message: '请输入联系人电话', trigger: [] }], placeholder: '请输入联系人电话', span: 8 },
          { key: 'bank_name', label: '开户行', type: 'input', placeholder: '请输入开户行', span: 8 },
          { key: 'bank_account', label: '银行账号', type: 'input', required: true, rules: [{ type: 'string', whitespace: true, message: '请输入银行账号', trigger: [] }], placeholder: '请输入银行账号', span: 8 },
          { key: 'payee_name', label: '收款人', type: 'input', placeholder: '请输入收款人', span: 8 },
          { key: 'purchaser_user_id', label: '采购员', type: 'input-suffix', required: true, placeholder: '请选择采购员', span: 8, suffixIcon: 'Search', dialogType: 'employee', labelKey: 'purchaser_user_name' },
          { key: 'remark', label: '备注信息', type: 'textarea', placeholder: '请输入备注信息', rows: 3, span: 24 },
          { key: 'section-balance', label: '余额初始化', type: 'section', span: 24 },
          { key: 'credit_amount', label: '授信额度', type: 'number', precision: 2, required: true, min: 0, rules: [{ transform: (value: any) => value == null || value === '' ? value : Number(value), type: 'number', precision: 2, min: 0, message: '金额不得小于0', trigger: [] }], defaultValue: 0, disabledInEdit: true, placeholder: '初始授信额度，不得为负', span: 8 },
          { key: 'gift_amount', label: '赠送金额', type: 'number', precision: 2, required: true, min: 0, rules: [{ transform: (value: any) => value == null || value === '' ? value : Number(value), type: 'number', precision: 2, min: 0, message: '金额不得小于0', trigger: [] }], defaultValue: 0, disabledInEdit: true, placeholder: '初始赠送金额，不得为负', span: 8 },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '供应商图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteSupplierImages(editId, [file.url]) } },
          { key: 'attachments', label: '供应商附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteSupplierAttachments(editId, [file.url]) } }
        ]
      }
    ]
  },

  purchaseOrder: {

    title: '新增采购订单',
    editTitle: '编辑采购订单',
    type: 'purchaseOrder',
    module: 'purchase/order',
    successRoute: '/purchase/order',
    labelWidth: '110px',
    labelPosition: 'top',
    extraActions: [
      { key: 'createPayment', placement: 'header', showInReadonly: true, show: ({ isEdit }) => isEdit },
    ],
    loadDetail: async (id: string) => {
      const res = await getPurchaseOrderDetail(id)
      // 后端详情返回裸对象（无 purchase_order wrapper key），直接使用 res.data
      const data = res.data as Record<string, any>
      // 长度录入回显：绑定明细 length 原文（写侧入参），记录原值供 items/update 变更判定
      if (Array.isArray(data?.items)) {
        data.items = data.items.map((item: any) => ({
          ...item,
          length: item.length ?? '',
          _originalLength: item.length ?? '',
        }))
      }
      return {
        ...data,
        prepayment_ratio: data.prepayment_ratio,
        ...normalizeUploadDetailFiles(data),
      }
    },
    // 选中供应商 / 编辑态加载完成后，按供应商回填只读的预存款余额与赠送余额
    refreshDerivedFields: async (formData: Record<string, any>) => {
      await fillPartyBalances(formData, {
        party: 'supplier',
        prepayKey: 'supplier_prepayment_balance',
        giftKey: 'supplier_gift_balance',
      })
    },
    submitCreate: async (data, files) => {
      const rawItems: any[] = data.items || []
      // 后端要求明细至少 1 条；行级规则详见 validatePurchaseOrderItems
      if (rawItems.length === 0) throw new Error('请至少添加一条采购明细')
      validatePurchaseOrderItems(rawItems)
      await validatePurchaseSupplierGift(data, rawItems)
      return createPurchaseOrder({
        supplier_id: data.supplier_id || '',
        order_date: formatDate(data.order_date) || '',
        delivery_days: Number(data.delivery_days) || 0,
        freight_bear_type: data.freight_bear_type || '',
        payment_method: data.payment_method || '',
        prepayment_ratio: isPurchasePrepayment(data.payment_method_value ?? data.payment_method) ? (data.prepayment_ratio ?? 100) : undefined,
        items: JSON.stringify((data.items || []).map((it: any) => ({
          product_id: it.product_id || '',
          qty: it.qty ?? '',
          purchase_price: it.purchase_price ?? '',
          delivery_status: it.delivery_status ?? 0,
          delivery_date: it.delivery_date || '',
          unit_id: it.unit_id || '',
          last_purchase_price: it.last_purchase_price || '',
          logistics_no: it.logistics_no || '',
          // 行级赠送金额（明细级实值）：主单 use_gift_amount 由后端按 Σ明细 重算回写，前端不传主单值
          line_use_gift_amount: it.line_use_gift_amount !== undefined && it.line_use_gift_amount !== ''
            ? String(it.line_use_gift_amount)
            : '0',
          // 长度（阶段二可选录入）：空值不传，后端按产品默认长度快照处理
          ...(String(it.length ?? '').trim() ? { length: String(it.length).trim() } : {}),
          remark: it.remark || '',
          ...(it.purchase_order_item_id ? { purchase_order_item_id: it.purchase_order_item_id } : {})
        }))),
        use_prepayment_amount: data.use_prepayment_amount !== undefined ? String(data.use_prepayment_amount) : undefined,
        remark: data.remark || undefined,
      }, files as { images?: File[]; attachments?: File[] } | undefined)
    },
    submitUpdate: async (id, data, files) => updateDocumentAndResetAudit('purchaseOrder', id, async () => {
      // 0. 明细先行校验：编辑是「主单 + 明细」多个接口先后提交，若明细接口在后报错，
      //    会造成主单已更新、明细未写入的半提交状态，故任何请求前统一拦截
      validatePurchaseOrderItems(data.items || [])
      await validatePurchaseSupplierGift(data, data.items || [])
      // 1. 更新主单基本信息
      await updatePurchaseOrder({
        purchase_order_id: id,
        supplier_id: data.supplier_id || undefined,
        order_date: formatDate(data.order_date),
        delivery_days: data.delivery_days !== undefined ? Number(data.delivery_days) : undefined,
        freight_bear_type: data.freight_bear_type || undefined,
        // 付款方式后端已禁止变更（传不同值返回 400「采购订单创建后不允许变更付款方式」），故更新时不回传
        use_prepayment_amount: data.use_prepayment_amount !== undefined ? String(data.use_prepayment_amount) : undefined,
        prepayment_ratio: isPurchasePrepayment(data.payment_method_value ?? data.payment_method) ? data.prepayment_ratio : undefined,
        // use_gift_amount 不传：主单值由后端按 Σ明细行赠送重算回写（明细级化改造），传了会被忽略
        remark: data.remark !== undefined ? (data.remark || '') : undefined,
      }, files as { images?: File[]; attachments?: File[] } | undefined)
      // 2. 处理明细行：区分新增行（无 purchase_order_item_id）和已有行（有 purchase_order_item_id）
      const allItems: any[] = data.items || []
      const newItems = allItems.filter((it: any) => !it.purchase_order_item_id)
      const existingItems = allItems.filter((it: any) => !!it.purchase_order_item_id)
      if (newItems.length > 0) {
        await addPurchaseOrderItems(id, newItems.map((it: any) => {
          const row: any = { product_id: it.product_id || '' }
          if (it.qty !== undefined && it.qty !== '') row.qty = it.qty
          if (it.purchase_price !== undefined && it.purchase_price !== '') row.purchase_price = it.purchase_price
          row.delivery_status = it.delivery_status ?? 0
          if (it.delivery_date) row.delivery_date = it.delivery_date
          if (it.unit_id) row.unit_id = it.unit_id
          if (it.last_purchase_price !== undefined && it.last_purchase_price !== '') row.last_purchase_price = it.last_purchase_price
          if (it.logistics_no) row.logistics_no = it.logistics_no
          if (it.line_use_gift_amount !== undefined && it.line_use_gift_amount !== '') row.line_use_gift_amount = String(it.line_use_gift_amount)
          if (String(it.length ?? '').trim()) row.length = String(it.length).trim()
          row.remark = it.remark || ''
          return row
        }))
      }
      if (existingItems.length > 0) {
        await updatePurchaseOrderItems(id, existingItems.map((it: any) => {
          const row: any = { purchase_order_item_id: it.purchase_order_item_id }
          if (it.product_id) row.product_id = it.product_id
          if (it.qty !== undefined && it.qty !== '') row.qty = it.qty
          if (it.purchase_price !== undefined && it.purchase_price !== '') row.purchase_price = it.purchase_price
          if (it.delivery_status !== undefined) row.delivery_status = it.delivery_status
          if (it.delivery_date) row.delivery_date = it.delivery_date
          if (it.unit_id) row.unit_id = it.unit_id
          if (it.last_purchase_price !== undefined && it.last_purchase_price !== '') row.last_purchase_price = it.last_purchase_price
          if (it.logistics_no) row.logistics_no = it.logistics_no
          if (it.line_use_gift_amount !== undefined && it.line_use_gift_amount !== '') row.line_use_gift_amount = String(it.line_use_gift_amount)
          // 长度 None-skip：未变更不传；清空传空串；已产生入库记录时长度冻结由后端 400 拦截
          const nextLength = String(it.length ?? '').trim()
          if (nextLength !== String(it._originalLength ?? '').trim()) row.length = nextLength
          if (it.remark !== undefined) row.remark = it.remark || ''
          return row
        }))
      }
    }),
    tabs: [
      {
        label: '订单信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'supplier_id', label: '供应商', type: 'input-suffix', required: true, placeholder: '请选择供应商', span: 12, suffixIcon: 'Search', dialogType: 'supplier', labelKey: 'supplier_name' },
          { key: 'order_date', label: '订单日期', type: 'date', required: true, placeholder: '请选择订单日期', span: 12 },
          { key: 'delivery_days', label: '送货天数', type: 'number', requiredMark: true, defaultValue: 0, span: 8 },
          { key: 'freight_bear_type', label: '运费承担', type: 'select', required: true, placeholder: '请选择运费承担', options: [
            { label: '有需方承担运费', value: '有需方承担运费' }, { label: '由发货方承担运费', value: '由发货方承担运费' }
          ], span: 8 },
          { key: 'payment_method', label: '付款方式', type: 'select', required: true, placeholder: '请选择付款方式', disabledInEdit: true, options: [
            { label: '月结', value: '月结' }, { label: '现结', value: '现结' }, { label: '预付款使用', value: '预付款使用' }
          ], span: 8 },
          { key: 'prepayment_ratio', label: '预付款比例(%)', type: 'number', defaultValue: 100, min: 1, max: 100, span: 8,
            visible: (fd) => isPurchasePrepayment(fd.payment_method_value ?? fd.payment_method),
            rules: [{ transform: (value: any) => value == null || value === '' ? value : Number(value), type: 'integer', min: 1, max: 100, message: '预付款比例应为1至100的整数', trigger: [] }],
            hint: (fd) => fd.prepayment_ratio == null ? '原比例暂未返回；未填写将保留后端原值' : '仅用于计算变更采购状态前需补齐的预付款，不减少应付总额' },
          { key: 'required_prepayment_amount', label: '应付预付款', type: 'computed', span: 8,
            visible: (fd) => isPurchasePrepayment(fd.payment_method_value ?? fd.payment_method),
            compute: (fd) => requiredPurchasePrepayment(fd.payable_amount, fd.prepayment_ratio) },
          // ── 金额实时联动（2026-11-27）─────────────────────────────────────────
          // 用户填完采购单价 / 采购数量后，订单金额与应付金额立即刷新，无需保存再打开。
          // 机制复用 AddTemplate 既有的 `watch(formData, recalcComputedFields, { deep: true })`：
          // 明细数组与 formData.items 是同一引用，行内改单价/数量即可触发全部 computed 重算。
          //
          // 口径对齐后端 purchase_order_service.py：
          //   行金额 = round(采购单价 × 采购数量, 2)（逐行舍入）→ 订单金额 = Σ行金额
          //   应付金额 = 订单金额 − Σ行赠送金额 − 使用预付款（采购订单无抹零录入项）
          // ⚠️ 应付金额的 compute 内必须**现算赠送合计**，不能读 formData.use_gift_amount：
          //    该字段声明在本字段之后，compute 按声明顺序执行，读到的是上一轮的值（差一次渲染）。
          //
          // fallback 传当前表单值：明细行缺少 purchase_price/qty 字段说明被敏感权限裁剪
          // （角色被限制「采购单价」），此时沿用后端原值，绝不能用 0 覆盖真实金额。
          { key: 'order_amount', label: '订单金额', type: 'computed', defaultValue: '0.00', span: 8,
            compute: (fd: Record<string, any>) => computePurchaseOrderAmounts(
              fd.items, undefined, { order: fd.order_amount, payable: fd.payable_amount },
              { allowFallback: true },
            ).orderAmountText },
          { key: 'payable_amount', label: '应付金额', type: 'computed', defaultValue: '0.00', span: 8,
            compute: (fd: Record<string, any>) => computePurchaseOrderAmounts(
              fd.items, fd.use_prepayment_amount, { order: fd.order_amount, payable: fd.payable_amount },
              { allowFallback: true },
            ).payableAmountText,
            // 扣减（赠送 + 预付款）超过订单金额时后端会以「应付金额不能为负数」拦截保存，
            // 前端不阻断录入，只在控件下方提前把原因摆出来，避免用户改完才发现保存不了。
            hint: (fd: Record<string, any>) => computePurchaseOrderAmounts(
              fd.items, fd.use_prepayment_amount, { order: fd.order_amount, payable: fd.payable_amount },
              { allowFallback: true },
            ).negative
              ? `赠送金额（${sumLineGiftAmount(fd.items)}）与使用预付款之和已超过订单金额，应付按 0.00 展示；请调小扣减项后再保存`
              : '' },
          { key: 'use_prepayment_amount', label: '使用预付款', type: 'number', defaultValue: 0, span: 8 },
          // 供应商余额（只读展示，来源：供应商详情接口；选中供应商时自动回填）
          // 说明：主单「使用赠送金额」已由后端改为 Σ明细行赠送的派生只读值，不再接受主单入参，故此处只做展示。
          { key: 'use_gift_amount', label: '使用赠送金额', type: 'computed', defaultValue: '0.00', span: 8,
            compute: (fd: Record<string, any>) => sumLineGiftAmount(fd.items) },
          { key: 'supplier_prepayment_balance', label: '供应商预存款余额', type: 'computed', money: true, span: 8 },
          { key: 'supplier_gift_balance', label: '供应商赠送余额', type: 'computed', money: true, span: 8 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 },
          { key: 'items', label: '采购明细', type: 'dynamic-table', addLabel: '新增产品明细',
            addViaDialog: true,
            addDialogType: 'product',
            // 产品弹窗多选：一次勾选多个产品，按勾选顺序逐行追加为采购明细
            // （批量加行时 qty 默认 1，仍满足 validatePurchaseOrderItems 的 qty>0 校验）
            addDialogMultiple: true,
            columns: [
            { key: 'product_code', label: '产品编号', width: 140, type: 'display' },
            { key: 'product_name', label: '产品名称', width: 140, type: 'display' },
            { key: 'category_name', label: '产品类型', width: 120, type: 'display' },
            { key: 'purchase_price', label: '采购单价', required: true, width: 120 },
            { key: 'qty', label: '采购数量', required: true, width: 100 },
            { key: 'length', label: '长度', width: 110, type: 'input', placeholder: '如 2.5m' },
            { key: 'line_total_amount', label: '总原价', width: 100, type: 'computed',
              // 与主单「订单金额」同源、同步率：始终按当日填的单价 × 数量现算。
              // 不优先读 row.amount —— 那是后端保存时的快照，编辑态改完单价/数量不会更新，
              // 会与上方实时汇总的订单金额对不上。
              compute: (row: Record<string, any>) => lineGrossText(row) },
            { key: 'line_payable_total', label: '总应支付价', width: 100, type: 'computed',
              // 未改动时沿用后端分摊抹零后的 payable_amount（保住历史单的分摊差异），
              // 单价/数量一旦改动、快照失效即按新金额现算。
              compute: (row: Record<string, any>) => linePayableText(row) },
            { key: 'line_gift_total', label: '总优惠金额', width: 100, type: 'computed',
              // 与上两列同源，避免三列各算一套互相打架
              compute: (row: Record<string, any>) => lineDiscountText(row) },
            // 行级「使用赠送金额」：明细级实值，主单 use_gift_amount = 各行之和（后端重算回写）
            // 校验口径（与后端一致）：非负、≤ 本行金额（采购单价 × 采购数量）
            { key: 'line_use_gift_amount', label: '使用赠送金额', width: 130, type: 'input', placeholder: '0.00' },
            { key: 'delivery_status', label: '发货状态', width: 120, type: 'select', options: [
              { label: '未发货', value: 0 }, { label: '已发货', value: 1 }
            ] },
            { key: 'unit_id', label: '计量单位', required: true, width: 120, type: 'dialog-select', dialogType: 'unit', labelKey: 'unit_name', disabled: true },
            { key: 'delivery_date', label: '发货日期', width: 140, type: 'date' },
            { key: '_supplier_avg_cost_price', label: '平均采购价', width: 120, type: 'display' },
            { key: 'logistics_no', label: '物流单号', width: 140 },
            { key: 'remark', label: '备注', width: 160 }
          ], span: 24 },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '订单图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deletePurchaseOrderImages(editId, [file.url]) } },
          { key: 'attachments', label: '订单附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deletePurchaseOrderAttachments(editId, [file.url]) } }
        ]
      }
    ]
  },

  purchaseInbound: {
    title: '新增采购入库单',
    editTitle: '编辑采购入库单',
    type: 'purchaseInbound',
    module: 'purchase/inbound',
    successRoute: '/purchase/inbound',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getPurchaseInboundDetail(id)
      // 后端详情返回裸对象（无 purchase_receipt wrapper key），直接使用 res.data
      const detail = (res.data as any) ?? {}
      const uploadFiles = normalizeUploadDetailFiles(detail)
      return {
        ...detail,
        supplier_id: detail.supplier_id,
        supplier_id_label: detail.supplier_name,
        items: detail.items ?? [],
        ...uploadFiles,
      }
    },
    submitCreate: async (data: Record<string, any>, files?: Record<string, File[]>) => {
      if (!data.supplier_id) throw new Error('请选择供应商')
      const rawItems: any[] = data.items || []
      if (rawItems.length === 0) throw new Error('请至少添加一条入库明细')
      const items = rawItems.map((row: any) => ({
        purchase_order_item_id: row.purchase_order_item_id,
        in_stock_qty: Number(row.in_stock_qty) || 0,
        remark: row.remark || ''
      }))
      return createPurchaseInbound(
        { supplier_id: data.supplier_id, items: JSON.stringify(items), remark: data.remark || '' },
        { images: files?.images, attachments: files?.attachments }
      )
    },
    submitUpdate: async (id: string, data: Record<string, any>, files?: Record<string, File[]>) => {
      await updatePurchaseInbound(
        id,
        { supplier_id: data.supplier_id || undefined, remark: data.remark || undefined },
        { images: files?.images, attachments: files?.attachments }
      )
      const allItems: any[] = data.items || []
      const newItems = allItems.filter((it: any) => !it.purchase_receipt_item_id)
      const existingItems = allItems.filter((it: any) => !!it.purchase_receipt_item_id)
      if (newItems.length > 0) {
        await addPurchaseInboundItems(id, newItems.map((it: any) => {
          const row: any = { purchase_order_item_id: it.purchase_order_item_id }
          if (it.in_stock_qty !== undefined && it.in_stock_qty !== '') row.in_stock_qty = it.in_stock_qty
          if (it.remark !== undefined) row.remark = it.remark || ''
          return row
        }))
      }
      if (existingItems.length > 0) {
        await updatePurchaseInboundItems(id, existingItems.map((it: any) => {
          const row: any = { purchase_receipt_item_id: it.purchase_receipt_item_id }
          if (it.in_stock_qty !== undefined && it.in_stock_qty !== '') row.in_stock_qty = it.in_stock_qty
          if (it.remark !== undefined) row.remark = it.remark || ''
          return row
        }))
      }
    },
    tabs: [
      {
        label: '入库信息',
        fields: [
          { key: 'section-base', label: '单据信息', type: 'section', span: 24 },
          { key: 'supplier_id', label: '供应商', type: 'input-suffix', required: true, placeholder: '请选择供应商', span: 8, suffixIcon: 'Search', dialogType: 'supplier', labelKey: 'supplier_name' },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '入库图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deletePurchaseInboundImages(editId, [file.url]) } },
          { key: 'attachments', label: '入库附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deletePurchaseInboundAttachments(editId, [file.url]) } },
          { key: 'section-items', label: '入库明细', type: 'section', span: 24 },
          { key: 'items', label: '入库明细', type: 'dynamic-table', addLabel: '新增入库明细', addViaDialog: true, addDialogType: 'pending-receipt', columns: [
            { key: 'purchase_order_no', label: '采购单号', width: 150 },
            { key: 'product_code', label: '产品编号', width: 130 },
            { key: 'product_name', label: '产品名称', width: 150 },
            { key: 'category_name', label: '产品类型', width: 100 },
            { key: 'specification', label: '规格', width: 90 },
            { key: 'color', label: '颜色', width: 80 },
            { key: 'unit_name', label: '计量单位', width: 90 },
            { key: 'purchase_price', label: '采购单价', width: 110 },
            { key: 'in_stock_qty', label: '入库数量', required: true, width: 110 },
            { key: 'remark', label: '备注', width: 160 }
          ], span: 24 }
        ]
      }
    ]
  },

  purchaseReturn: {
    title: '新增采购退货单',
    editTitle: '编辑采购退货单',
    type: 'purchaseReturn',
    module: 'purchase/return',
    successRoute: '/purchase/return',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getPurchaseReturnDetail(id)
      // 详情接口直接返回裸对象，无 wrapper key
      const detail = res.data
      // 后端用错了映射表，payment_method 返回英文标准值，需转成中文与 select 选项对齐
      const RETURN_METHOD_MAP: Record<string, string> = {
        RETURN_AND_REFUND: '退货退款',
        RETURN_ONLY: '仅退货',
        REFUND_ONLY: '仅退款'
      }
      return {
        ...detail,
        supplier_id_label: detail.supplier_name,
        payment_method: RETURN_METHOD_MAP[detail.payment_method] ?? detail.payment_method,
        // 主单级开关：'0' = 无采购记录退货（明细按 product_id 走，不关联采购订单）；编辑态据此锁定明细模式
        has_purchase_record: String(detail.has_purchase_record ?? '1'),
        items: (detail.items ?? []).map((it: any) => ({
          ...it,
          // 更新接口接收退货总量；详情 return_qty 是扫码后剩余待出库量。
          return_qty: it.planned_return_qty ?? it.return_qty,
          // 无采购记录模式下后端不返回采购单号/可退余量，用可用库存占位，避免「待补冲减」误判
          remaining: it.remaining ?? it.available_stock ?? '',
        })),
      }
    },
    submitCreate: async (data: Record<string, any>, files?: Record<string, File[]>, extra?: { recreateSource?: { source_doc_id: string; source_doc_type: string } | null }) => {
      if (!data.supplier_id) throw new Error('请选择供应商')
      if (!data.payment_method) throw new Error('请选择退货方式')
      if (!data.return_address) throw new Error('请输入退货地址')
      const rawItems: any[] = data.items || []
      if (rawItems.length === 0) throw new Error('请至少添加一条退货明细')
      const returnMethod = normalizeReturnMethod(data.payment_method)
      // 主单级模式判定：明细全部无采购明细ID = 无采购记录退货（走 product_id 分支）
      const noPurchaseRecord = rawItems.length > 0 && !rawItems.some((r: any) => String(r?.purchase_order_item_id || '').trim())
      if (noPurchaseRecord && returnMethod === 'REFUND_ONLY') {
        throw new Error('仅退款退货请选择关联采购明细，不能添加无采购订单产品')
      }
      if (noPurchaseRecord) {
        const badRow = rawItems.find((r: any) => !String(r?.product_id || '').trim())
        if (badRow) throw new Error(`明细「${badRow.product_name || ''}」缺少产品信息，请重新选择`)
        const noOrderItems = rawItems.map((row: any) => ({
          product_id: row.product_id,
          return_qty: row.return_qty !== undefined && row.return_qty !== '' ? row.return_qty : undefined,
          return_price: row.return_price !== undefined && row.return_price !== '' ? row.return_price : undefined,
          remark: row.remark || undefined,
        }))
        const noOrderData: any = {
          supplier_id: data.supplier_id,
          // 无采购记录：禁止传 purchase_order_id（传了会被后端 400）
          has_purchase_record: '0',
          payment_method: returnMethod,
          return_address: data.return_address,
          items: JSON.stringify(noOrderItems),
          remark: data.remark || undefined,
        }
        if (extra?.recreateSource?.source_doc_id && extra.recreateSource.source_doc_type === 'purchase_return') {
          noOrderData.source_purchase_return_id = extra.recreateSource.source_doc_id
        }
        return createPurchaseReturn(noOrderData, { images: files?.images, attachments: files?.attachments })
      }
      if (returnMethod === 'REFUND_ONLY') {
        validateRefundOnlyReturnItems(rawItems, { orderIdKey: 'purchase_order_id' })
      }
      for (const row of rawItems) {
        const deductionStatus = getPurchaseReturnDeductionStatus(row)
        if (deductionStatus === '超过可退数量') {
          throw new Error(`明细"${row.product_name || ''}"退货数量 ${row.return_qty} 超过可退余量 ${row.remaining}，请调整退货数量`)
        }
        if (deductionStatus === '状态待确认') {
          throw new Error(`明细"${row.product_name || ''}"的可退数量信息不完整，请重新选择采购明细后重试`)
        }
        if (!hasSufficientPurchaseReturnDeduction(row)) {
          throw new Error(`明细"${row.product_name || ''}"所需冲减数量尚未补足，请补充冲减入库明细`)
        }
      }
      const items = rawItems.map((row: any) => {
        const item: any = { purchase_order_item_id: row.purchase_order_item_id }
        if (row.return_price !== undefined && row.return_price !== '') item.return_price = row.return_price
        if (row.return_qty !== undefined && row.return_qty !== '') item.return_qty = row.return_qty
        if (row.remark) item.remark = row.remark
        if (row.receipt_item_deductions && row.receipt_item_deductions.length > 0) {
          item.receipt_item_deductions = row.receipt_item_deductions.map((d: any) => ({
            purchase_receipt_item_id: d.purchase_receipt_item_id,
            deduction_qty: String(d.deduction_qty)
          }))
        }
        return item
      })
      const submitData: any = {
        supplier_id: data.supplier_id,
        purchase_order_id: rawItems[0]?.purchase_order_id || '',
        payment_method: returnMethod,
        return_address: data.return_address,
        items: JSON.stringify(items),
        remark: data.remark || undefined
      }
      // 重置创建：携带源退货单ID（后端校验 2/3 状态且未被重新创建过，成功后写映射记录）
      if (extra?.recreateSource?.source_doc_id && extra.recreateSource.source_doc_type === 'purchase_return') {
        submitData.source_purchase_return_id = extra.recreateSource.source_doc_id
      }
      return createPurchaseReturn(submitData, { images: files?.images, attachments: files?.attachments })
    },
    submitUpdate: async (id: string, data: Record<string, any>, files?: Record<string, File[]>) => {
      const allItems: any[] = data.items || []
      // 已有行由更新接口按计划总量的增量校验库存及冲减。
      // 详情不保证返回 remaining，且它不包含本行已占用量，不能与退货总量直接比较。
      // 新增明细需校验冲减
      const newItems = allItems.filter((it: any) => !it.purchase_return_item_id)
      const existingItems = allItems.filter((it: any) => !!it.purchase_return_item_id)
      const returnMethod = normalizeReturnMethod(data.payment_method)
      if (returnMethod === 'REFUND_ONLY') {
        validateRefundOnlyReturnItems(existingItems, { orderIdKey: 'purchase_order_id', checkCaps: false })
      }
      for (const row of newItems) {
        if (!String(row.purchase_order_item_id || '').trim()) {
          if (returnMethod === 'REFUND_ONLY') throw new Error('仅退款退货请选择关联采购明细，不能添加无采购订单产品')
          continue
        }
        if (returnMethod === 'REFUND_ONLY') {
          validateRefundOnlyReturnItems([row], { orderIdKey: 'purchase_order_id' })
        }
        const deductionStatus = getPurchaseReturnDeductionStatus(row)
        if (deductionStatus === '超过可退数量') {
          throw new Error(`明细"${row.product_name || ''}"退货数量 ${row.return_qty} 超过可退余量 ${row.remaining}，请调整退货数量`)
        }
        if (deductionStatus === '状态待确认') {
          throw new Error(`明细"${row.product_name || ''}"的可退数量信息不完整，请重新选择采购明细后重试`)
        }
        if (!hasSufficientPurchaseReturnDeduction(row)) {
          throw new Error(`明细"${row.product_name || ''}"所需冲减数量尚未补足，请补充冲减入库明细`)
        }
      }
      // 1. 更新主单
      // 说明：退货方式（payment_method）后端更新接口已删除该参数（创建后不可变更），故不再回传；
      //      退款信息（is_refund_prepayment/refund_prepayment_amount/is_refund_gift_amount/refund_gift_amount）
      //      已由后端移除，改由退货明细与其他付款单侧管理，不再回传。
      const updateData: any = {
        supplier_id: data.supplier_id || undefined,
        return_address: data.return_address || undefined,
        remark: data.remark || undefined
      }
      await updatePurchaseReturn(id, updateData, { images: files?.images, attachments: files?.attachments })
      // 2. 明细 diff：有 purchase_return_item_id 为已有行，无则为新增行
      if (newItems.length > 0) {
        await addPurchaseReturnItems(id, newItems.map((it: any) => {
          // 无采购记录：后端 items/create 走 product_id 分支，传 purchase_order_item_id 会被判缺失
          if (!String(it.purchase_order_item_id || '').trim()) {
            const noOrderRow: any = { product_id: it.product_id }
            if (it.return_price !== undefined && it.return_price !== '') noOrderRow.return_price = it.return_price
            if (it.return_qty !== undefined && it.return_qty !== '') noOrderRow.return_qty = it.return_qty
            if (it.remark) noOrderRow.remark = it.remark
            return noOrderRow
          }
          const row: any = { purchase_order_item_id: it.purchase_order_item_id }
          if (it.return_price !== undefined && it.return_price !== '') row.return_price = it.return_price
          if (it.return_qty !== undefined && it.return_qty !== '') row.return_qty = it.return_qty
          if (it.remark) row.remark = it.remark
          if (it.receipt_item_deductions && it.receipt_item_deductions.length > 0) {
            row.receipt_item_deductions = it.receipt_item_deductions.map((d: any) => ({
              purchase_receipt_item_id: d.purchase_receipt_item_id,
              deduction_qty: String(d.deduction_qty)
            }))
          }
          return row
        }))
      }
      if (existingItems.length > 0) {
        await updatePurchaseReturnItems(id, existingItems.map((it: any) => {
          const row: any = { purchase_return_item_id: it.purchase_return_item_id }
          if (it.return_price !== undefined && it.return_price !== '') row.return_price = it.return_price
          if (it.return_qty !== undefined && it.return_qty !== '') row.return_qty = it.return_qty
          if (it.remark !== undefined) row.remark = it.remark || ''
          return row
        }))
      }
    },
    tabs: [
      {
        label: '退货信息',
        fields: [
          { key: 'section-base', label: '单据信息', type: 'section', span: 24 },
          { key: 'supplier_id', label: '供应商', type: 'input-suffix', required: true, placeholder: '请选择供应商', span: 8, suffixIcon: 'Search', dialogType: 'supplier', labelKey: 'supplier_name' },
          { key: 'payment_method', label: '退货方式', type: 'select', required: true, placeholder: '请选择退货方式', disabledInEdit: true, options: [
            { label: '退货退款', value: '退货退款' }, { label: '仅退货', value: '仅退货' }, { label: '仅退款', value: '仅退款' }
          ], span: 8 },
          { key: 'return_address', label: '退货地址', type: 'input', required: true, placeholder: '请输入退货地址', span: 8 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '退货图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deletePurchaseReturnImages(editId, [file.url]) } },
          { key: 'attachments', label: '退货附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deletePurchaseReturnAttachments(editId, [file.url]) } },
          { key: 'section-items', label: '退货明细', type: 'section', span: 24 },
          { key: 'items', label: '退货明细', type: 'dynamic-table', addLabel: '新增退货明细', addViaDialog: true, addDialogType: 'pending-return',
            // 无采购记录退货：直接选产品（按供应商过滤），不关联采购订单（与主入口互斥）
            extraAdd: { label: '添加无采购订单产品', dialogType: 'no-order-product', supplierFilter: true }, columns: [
            { key: 'purchase_order_no', label: '采购单号', width: 150 },
            { key: 'product_code', label: '产品编号', width: 130 },
            { key: 'product_name', label: '产品名称', width: 150 },
            { key: 'category_name', label: '产品类型', width: 100 },
            { key: 'specification', label: '规格', width: 90 },
            { key: 'color', label: '颜色', width: 80 },
            { key: 'unit_name', label: '计量单位', width: 90 },
            { key: 'purchase_price', label: '采购单价', width: 110 },
            { key: 'return_price', label: '退货单价', required: true, width: 110 },
            { key: 'return_qty', label: '退货数量', required: true, width: 110 },
            { key: 'deducted_receipt_qty', label: '冲减数量', width: 110, type: 'computed' },
            { key: 'warehouse_out_qty', label: '需出库数量', width: 110, type: 'computed' },
            { key: 'remaining', label: '可退余量', width: 100, type: 'computed' },
            { key: 'remark', label: '备注', width: 160 }
          ], span: 24 }
        ]
      }
    ]
  },

  // ==================== 财务管理 - 银行账户 ====================
  bankAccount: {
    title: '新增银行账户',
    editTitle: '编辑银行账户',
    type: 'bankAccount',
    module: 'finance/bank-account',
    successRoute: '/finance/bank-account',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getBankAccountDetail(id)
      const data = res.data
      const uploadFiles = normalizeUploadDetailFiles(data)
      return {
        ...data,
        // 后端详情返回 account_status 为英文标准值（NORMAL 等）+ account_status_display 中文；
        // 表单 select 的 value 用中文（后端接口1/2 接受中文并自动映射），故回显用中文名
        account_status: data.account_status_display || data.account_status,
        ...uploadFiles,
      }
    },
    submitCreate: async (data, files) => {
      return createBankAccount({
        account_name: data.account_name,
        account_no: data.account_no,
        bank_name: data.bank_name,
        opening_balance: data.opening_balance != null ? String(data.opening_balance) : undefined,
        account_status: data.account_status,
        open_date: formatDate(data.open_date),
        close_date: formatDate(data.close_date),
        remark: data.remark || undefined
      }, files)
    },
    submitUpdate: async (id, data, files) => {
      return updateBankAccount(id, {
        account_name: data.account_name,
        account_no: data.account_no,
        bank_name: data.bank_name,
        opening_balance: data.opening_balance != null ? String(data.opening_balance) : undefined,
        account_status: data.account_status,
        open_date: formatDate(data.open_date),
        close_date: formatDate(data.close_date),
        remark: data.remark || undefined
      }, files)
    },
    tabs: [
      {
        label: '账户信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'account_name', label: '账户名称', type: 'input', required: true, placeholder: '请输入账户名称', span: 8 },
          { key: 'account_no', label: '账户账号', type: 'input', required: true, placeholder: '请输入账户账号', span: 8 },
          { key: 'bank_name', label: '开户银行', type: 'input', required: true, placeholder: '请输入开户银行', span: 8 },
          { key: 'opening_balance', label: '期初金额', type: 'number', required: true, placeholder: '请输入期初金额（不能为负）', span: 8 },
          { key: 'account_status', label: '账户状态', type: 'select', required: true, placeholder: '请选择账户状态', options: [
            { label: '正常', value: '正常' }, { label: '停用', value: '停用' }, { label: '销户', value: '销户' }
          ], span: 8 },
          { key: 'open_date', label: '开户时间', type: 'date', placeholder: '请选择开户时间', span: 8 },
          { key: 'close_date', requiredMark: (data) => data.account_status === '\u9500\u6237' || data.account_status === 'CLOSED', label: '销户时间', type: 'date', placeholder: '销户状态时必填', span: 8 },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '账户图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteBankAccountImages(editId, [file.url]) } },
          { key: 'attachments', label: '账户附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteBankAccountAttachments(editId, [file.url]) } },
          { key: 'section-remark', label: '备注', type: 'section', span: 24 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },

  // ==================== 财务管理 - 预付款单（主表） ====================
  // 说明：主表表单仅管主表字段（E1/E2），明细在列表页"明细"按钮弹窗里用 E9/E10/E11 独立管理。
  prepaymentOrder: {
    title: '新增预付款单',
    editTitle: '编辑预付款单',
    type: 'prepaymentOrder',
    module: 'finance/prepayment',
    successRoute: '/finance/prepayment',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getPrepaymentOrderDetail(id)
      const data = res.data
      const uploadFiles = normalizeUploadDetailFiles(data)
      return {
        ...data,
        payment_method: paymentMethodLabel(data.payment_method),
        bank_account_id_label: data.bank_account_name,
        ...uploadFiles,
      }
    },
    submitCreate: async (data, files) => {
      const items: any[] = (data.items as any[] || []).map((row: any) => ({
        supplier_id: row.supplier_id,
        supplier_name: row.supplier_name,
        supplier_bank_account: row.supplier_bank_account || undefined,
        supplier_bank_name: row.supplier_bank_name || undefined,
        prepayment_amount: String(row.prepayment_amount),
        gift_amount: String(row.gift_amount || '0'),
        // 后端要求 actual_amount>0，且契约上实付 = 预付 + 赠送；明细行不再单列实付录入，
        // 统一在此按行计算，避免用户在两处填不一致。
        actual_amount: String(Number(row.prepayment_amount || 0) + Number(row.gift_amount || 0)),
        remark: row.remark || undefined
      }))
      if (items.length === 0) throw new Error('请至少添加一条预付款明细')
      for (const item of items) {
        if (!item.supplier_id) throw new Error('预付款明细缺少供应商，请重新选择')
        if (!(Number(item.prepayment_amount) > 0)) throw new Error(`供应商「${item.supplier_name || item.supplier_id}」的预付金额必须大于0`)
      }
      return createPrepaymentOrder({
        subject_id: data.subject_id,
        payment_date: formatDate(data.payment_date),
        payment_method: data.payment_method,
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined
      }, items as any, files)
    },
    submitUpdate: async (id, data, files) => {
      // 主单与明细分开提交：先把明细校验全部跑完再发任何请求，
      // 否则明细接口后置失败会留下「主单已改、明细未写入」的半提交状态。
      const allItems: any[] = data.items || []
      const newItems = allItems.filter((it: any) => !it.prepayment_item_id)
      const existingItems = allItems.filter((it: any) => !!it.prepayment_item_id)
      for (const row of allItems) {
        if (!row.supplier_id) throw new Error('预付款明细缺少供应商，请重新选择')
        if (!(Number(row.prepayment_amount) > 0)) throw new Error(`供应商「${row.supplier_name || row.supplier_id}」的预付金额必须大于0`)
      }
      // 1. 主单字段
      const res = await updatePrepaymentOrder(id, {
        subject_id: data.subject_id,
        payment_date: formatDate(data.payment_date),
        payment_method: data.payment_method,
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined
      }, files)
      // 2. 新增行
      if (newItems.length > 0) {
        await addPrepaymentOrderItems(id, newItems.map((it: any) => ({
          supplier_id: it.supplier_id,
          supplier_bank_account: it.supplier_bank_account || undefined,
          supplier_bank_name: it.supplier_bank_name || undefined,
          prepayment_amount: String(it.prepayment_amount),
          gift_amount: String(it.gift_amount || '0'),
          actual_amount: String(Number(it.prepayment_amount || 0) + Number(it.gift_amount || 0)),
          remark: it.remark || undefined
        })) as any)
      }
      // 3. 已有行：仅在内容确实变化时提交，避免无意义地触发后端余额增量调整
      for (const it of existingItems) {
        const amountChanged = String(it.prepayment_amount ?? '') !== String(it._original_prepayment_amount ?? it.prepayment_amount ?? '')
        const giftChanged = String(it.gift_amount ?? '0') !== String(it._original_gift_amount ?? it.gift_amount ?? '0')
        const bankChanged = String(it.supplier_bank_account || '') !== String(it._original_supplier_bank_account || '')
        const bankNameChanged = String(it.supplier_bank_name || '') !== String(it._original_supplier_bank_name || '')
        const remarkChanged = String(it.remark || '') !== String(it._original_remark || '')
        if (!amountChanged && !giftChanged && !bankChanged && !bankNameChanged && !remarkChanged) continue
        await updatePrepaymentOrderItem(it.prepayment_item_id, {
          supplier_bank_account: it.supplier_bank_account || undefined,
          supplier_bank_name: it.supplier_bank_name || undefined,
          prepayment_amount: String(it.prepayment_amount),
          gift_amount: String(it.gift_amount || '0'),
          actual_amount: String(Number(it.prepayment_amount || 0) + Number(it.gift_amount || 0)),
          remark: it.remark || undefined
        })
      }
      return res
    },
    tabs: [
      {
        label: '主表信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'subject_id', label: '科目', type: 'tree-select', required: true, placeholder: '请选择科目', span: 8, treeData: [], checkStrictly: true, loadTreeData: async () => {
            try { const res = await getAccountSubjectTreeAll(); return res.data?.items || [] } catch { return [] }
          }, treeProps: { label: 'name', children: 'children', value: 'subject_id' } },
          { key: 'payment_date', label: '付款日期', type: 'date', required: true, placeholder: '请选择付款日期', span: 8 },
          { key: 'payment_method', label: '付款方式', type: 'select', required: true, placeholder: '请选择付款方式', options: [
            { label: '现金', value: '现金' }, { label: '银行转账', value: '银行转账' }
          ], span: 8 },
          { key: 'bank_account_id', requiredMark: (data) => ['TRANSFER', '\u94f6\u884c\u8f6c\u8d26'].includes(data.payment_method), label: '银行账户', type: 'select', placeholder: '银行转账时必填', span: 8, clearable: true, filterable: true, loadOptions: async () => {
            if (!usePermissionStore().hasPerm('perm_api_fin_list_bank')) return []
            try {
              const res = await getBankAccountList({ page: 1, page_size: 100 })
              return (res.data.items || []).map((b: any) => ({ label: b.account_name, value: b.bank_account_id }))
            } catch { return [] }
          } },
          { key: 'remark', label: '备注', type: 'input', placeholder: '请输入备注', span: 8 },
          { key: 'section-items', label: '预付款明细', type: 'section', span: 24 },
          { key: 'items', label: '', type: 'dynamic-table', span: 24, addLabel: '选择供应商', addViaDialog: true, addDialogType: 'supplier', showIndex: true,
            deleteByIdKey: 'prepayment_item_id', deleteById: (itemId: string) => deletePrepaymentOrderItem(itemId),
            columns: [
              { key: 'supplier_name', label: '供应商', width: 180, type: 'display' },
              { key: 'supplier_bank_account', label: '供应商银行账号', width: 170, type: 'input' },
              { key: 'supplier_bank_name', label: '供应商开户银行', width: 150, type: 'input' },
              { key: 'prepayment_amount', label: '预付金额', width: 130, type: 'input', required: true, placeholder: '>0' },
              { key: 'gift_amount', label: '赠送预付金额', width: 120, type: 'input', placeholder: '0.00' },
              { key: 'actual_amount', label: '实付金额', width: 120, type: 'computed', compute: (row: Record<string, any>) => (Number(row.prepayment_amount || 0) + Number(row.gift_amount || 0)).toFixed(2) },
              { key: 'remark', label: '备注', width: 160, type: 'input' }
            ]
          },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '单据图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deletePrepaymentOrderFiles(editId, 'image', [file.url]) } },
          { key: 'attachments', label: '单据附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deletePrepaymentOrderFiles(editId, 'attachment', [file.url]) } }
        ]
      }
    ]
  },

  paymentOrder: {
    title: '新增付款单',
    editTitle: '编辑付款单',
    type: 'paymentOrder',
    module: 'finance/payment-order',
    successRoute: '/finance/payment-order',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getPaymentOrderDetail(id)
      const data = res.data
      const items = await loadPaymentPendingAmounts(data.items || [], data.supplier_id,
        params => searchUnpaidOrdersForSupplier(params, { silent: true }))
      if (items.some(item => item.pending_payable_amount === undefined)) {
        ElMessage.warning('部分采购订单的当前待付金额未能核实，已显示为“—”，请核对后操作')
      }
      const uploadFiles = normalizeUploadDetailFiles(data)
      return {
        ...data,
        // 结算方式使用快照；待付金额单独查询财务接口，不使用 order_amount 代替。
        items: items.map(item => ({
          ...item,
          payment_method_display: ({ MONTHLY: '月结', CASH: '现金', CREDIT: '挂账', PREPAYMENT: '预存款' } as Record<string, string>)[item.po_payment_method || ''] ?? item.po_payment_method ?? '',
        })),
        payment_method: paymentMethodLabel(data.payment_method),
        bank_account_id_label: data.bank_account_name,
        ...uploadFiles,
      }
    },
    submitCreate: async (data, files) => {
      const items = (data.items as any[] || []).map((row: any) => ({
        purchase_order_id: row.purchase_order_id,
        payment_amount: String(row.payment_amount || '0'),
        remark: row.remark || undefined
      }))
      return createPaymentOrder({
        supplier_id: data.supplier_id,
        subject_id: data.subject_id || '',
        payment_date: formatDate(data.payment_date) || '',
        payment_method: data.payment_method === '现金' ? 'CASH' : data.payment_method === '银行转账' ? 'TRANSFER' : data.payment_method,
        items: JSON.stringify(items),
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined
      }, files)
    },
    submitUpdate: async (id, data, files) => {
      // 明细先行校验：编辑是「主单 + 明细」多个接口先后提交，若明细接口在后报错，
      // 会造成主单已更新、明细未写入的半提交状态，故任何请求前统一拦截
      const allItems: any[] = data.items || []
      for (const row of allItems) {
        if (!(Number(row.payment_amount) > 0)) throw new Error('付款金额必须大于0')
        if (!row.purchase_order_id) throw new Error(`明细"${row.order_no || ''}"缺少关联采购订单，请重新选择`)
      }
      // 1. 更新主单基本信息（后端 update 接口只管主表字段，不涉及明细）
      await updatePaymentOrder({
        payment_order_id: id,
        subject_id: data.subject_id || undefined,
        payment_date: formatDate(data.payment_date),
        payment_method: data.payment_method === '现金' ? 'CASH' : data.payment_method === '银行转账' ? 'TRANSFER' : data.payment_method,
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined
      }, files)
      // 2. 处理明细行：区分新增行（无 payment_item_id）和已有行（有 payment_item_id）
      const newItems = allItems.filter((it: any) => !it.payment_item_id)
      const existingItems = allItems.filter((it: any) => !!it.payment_item_id)
      if (newItems.length > 0) {
        await addPaymentOrderItems(id, newItems.map((it: any) => ({
          purchase_order_id: it.purchase_order_id,
          payment_amount: String(it.payment_amount || '0'),
          remark: it.remark || undefined
        })))
      }
      for (const it of existingItems) {
        await updatePaymentOrderItem(it.payment_item_id, {
          payment_amount: String(it.payment_amount || '0'),
          remark: it.remark || undefined
        })
      }
    },
    tabs: [
      {
        label: '主表信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'supplier_id', label: '供应商', type: 'input-suffix', required: true, placeholder: '请选择供应商', span: 8, dialogType: 'supplier', labelKey: 'supplier_name' },
          { key: 'subject_id', label: '科目', type: 'tree-select', required: true, placeholder: '请选择科目', span: 8, treeData: [], checkStrictly: true, loadTreeData: async () => {
            try { const res = await getAccountSubjectTreeAll(); return res.data?.items || [] } catch { return [] }
          }, treeProps: { label: 'name', children: 'children', value: 'subject_id' } },
          { key: 'payment_date', label: '付款日期', type: 'date', required: true, placeholder: '请选择付款日期', span: 8 },
          { key: 'payment_method', label: '付款方式', type: 'select', required: true, placeholder: '请选择付款方式', options: [
            { label: '现金', value: '现金' }, { label: '银行转账', value: '银行转账' }
          ], span: 8 },
          { key: 'bank_account_id', requiredMark: (data) => ['TRANSFER', '\u94f6\u884c\u8f6c\u8d26'].includes(data.payment_method), label: '银行账户', type: 'select', placeholder: '银行转账时必填', span: 8, clearable: true, filterable: true, loadOptions: async () => {
            if (!usePermissionStore().hasPerm('perm_api_fin_list_bank')) return []
            try {
              const res = await getBankAccountList({ page: 1, page_size: 100 })
              return (res.data.items || []).map((b: any) => ({ label: b.account_name, value: b.bank_account_id }))
            } catch { return [] }
          } },
          { key: 'remark', label: '备注', type: 'input', placeholder: '请输入备注', span: 16 },
          { key: 'section-items', label: '付款明细', type: 'section', span: 24 },
          { key: 'items', label: '', type: 'dynamic-table', span: 24, addLabel: '选择采购订单', addViaDialog: true, addDialogType: 'unpaid-order', showIndex: true,
            columns: [
              { key: 'order_no', label: '采购订单号', width: 180, type: 'display' },
              { key: 'payment_method_display', label: '结算方式', width: 110, type: 'display' },
              { key: 'pending_payable_amount', label: '待付金额', width: 125, type: 'display' },
              { key: 'payment_amount', label: '付款金额', required: true, width: 130, type: 'input' },
              { key: 'remark', label: '备注', width: 150, type: 'input' }
            ]
          },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '单据图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deletePaymentOrderFiles(editId, 'image', [file.url]) } },
          { key: 'attachments', label: '单据附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deletePaymentOrderFiles(editId, 'attachment', [file.url]) } }
        ]
      }
    ]
  },

  monthlyPaymentOrder: {
    title: '新增月结付款单',
    editTitle: '编辑月结付款单',
    type: 'monthlyPaymentOrder',
    module: 'finance/monthly-payment',
    successRoute: '/finance/monthly-payment',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getMonthlyPaymentOrderDetail(id)
      const data = res.data
      const uploadFiles = normalizeUploadDetailFiles(data)
      return {
        ...data,
        payment_method: paymentMethodLabel(data.payment_method),
        bank_account_id_label: data.bank_account_name,
        // 已有明细行的原值快照：保存时只提交真正改动过的行，
        // 避免无改动却调用 items/update 触发后端余额/授信增量调整。
        items: (data.items || []).map((item: any) => ({
          ...item,
          _original_payment_amount: item.payment_amount,
          _original_remark: item.remark ?? '',
        })),
        return_items: (data.return_items || []).map((item: any) => ({
          ...item,
          _original_remark: item.remark ?? '',
        })),
        ...uploadFiles,
      }
    },
    submitCreate: async (data, files) => {
      // 先按表格原始行校验（需要 order_no 等展示字段做报错文案），再映射成纯接口字段，
      // 避免把 order_no / pending_* 之类的展示快照一起提交给后端。
      const rawItems: any[] = data.items || []
      const rawReturns: any[] = data.return_items || []
      // 后端契约：items 与 return_items 至少传一项，不能同时为空
      if (rawItems.length === 0 && rawReturns.length === 0) throw new Error('请至少添加一条付款明细或退货抵扣明细')
      for (const row of rawItems) {
        if (!row.purchase_order_id) throw new Error('付款明细缺少采购订单，请重新选择')
        if (!(Number(row.payment_amount) > 0)) throw new Error(`采购订单「${row.order_no || row.purchase_order_id}」的付款金额必须大于0`)
      }
      const items = rawItems.map((row: any) => ({
        purchase_order_id: row.purchase_order_id,
        payment_amount: String(row.payment_amount || '0'),
        remark: row.remark || undefined
      }))
      const returnItems = rawReturns.map((row: any) => ({
        purchase_return_id: row.purchase_return_id,
        remark: row.remark || undefined
      }))
      return createMonthlyPaymentOrder({
        supplier_id: data.supplier_id,
        subject_id: data.subject_id,
        payment_date: formatDate(data.payment_date) || '',
        payment_method: data.payment_method,
        items: items.length ? JSON.stringify(items) : undefined,
        return_items: returnItems.length ? JSON.stringify(returnItems) : undefined,
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined
      }, files)
    },
    submitUpdate: async (id, data, files) => {
      // 明细先行校验：主单与明细是多个接口先后提交，明细后置报错会留下半提交状态。
      const allItems: any[] = data.items || []
      for (const row of allItems) {
        if (!row.purchase_order_id) throw new Error('付款明细缺少采购订单，请重新选择')
        if (!(Number(row.payment_amount) > 0)) throw new Error(`采购订单「${row.order_no || row.purchase_order_id}」的付款金额必须大于0`)
      }
      const res = await updateMonthlyPaymentOrder({
        monthly_payment_id: id,
        subject_id: data.subject_id || undefined,
        payment_date: formatDate(data.payment_date),
        payment_method: data.payment_method,
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined
      }, files)
      const newItems = allItems.filter((it: any) => !it.monthly_payment_item_id)
      const existingItems = allItems.filter((it: any) => !!it.monthly_payment_item_id)
      if (newItems.length > 0) {
        await addMonthlyPaymentItems(id, newItems.map((it: any) => ({
          purchase_order_id: it.purchase_order_id,
          payment_amount: String(it.payment_amount || '0'),
          remark: it.remark || undefined
        })))
      }
      for (const it of existingItems) {
        const amountChanged = String(it.payment_amount ?? '') !== String(it._original_payment_amount ?? it.payment_amount ?? '')
        const remarkChanged = String(it.remark || '') !== String(it._original_remark || '')
        if (!amountChanged && !remarkChanged) continue
        await updateMonthlyPaymentItem(it.monthly_payment_item_id, {
          payment_amount: String(it.payment_amount || '0'),
          remark: it.remark || undefined
        })
      }
      // 退货抵扣明细：表格只可改备注，新增/改动分别走 add/update（行的增删已在删行时即时落库）
      const allReturns: any[] = data.return_items || []
      const newReturns = allReturns.filter((it: any) => !it.monthly_return_id)
      if (newReturns.length > 0) {
        await addMonthlyPaymentReturnItems(id, newReturns.map((it: any) => ({
          purchase_return_id: it.purchase_return_id,
          remark: it.remark || undefined
        })))
      }
      for (const it of allReturns.filter((r: any) => !!r.monthly_return_id)) {
        if (String(it.remark || '') === String(it._original_remark || '')) continue
        await updateMonthlyPaymentReturnItem(it.monthly_return_id, {
          purchase_return_id: it.purchase_return_id,
          remark: it.remark || undefined
        })
      }
      return res
    },
    tabs: [
      {
        label: '主表信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'supplier_id', disabledInEdit: true, label: '供应商', type: 'input-suffix', required: true, placeholder: '请选择月结供应商', span: 8, dialogType: 'supplier', labelKey: 'supplier_name', monthlyOnly: true },
          { key: 'subject_id', label: '科目', type: 'tree-select', required: true, placeholder: '请选择科目', span: 8, treeData: [], checkStrictly: true, loadTreeData: async () => {
            try { const res = await getAccountSubjectTreeAll(); return res.data?.items || [] } catch { return [] }
          }, treeProps: { label: 'name', children: 'children', value: 'subject_id' } },
          { key: 'payment_date', label: '付款日期', type: 'date', required: true, placeholder: '请选择付款日期', span: 8 },
          { key: 'payment_method', label: '付款方式', type: 'select', required: true, placeholder: '请选择付款方式', options: [
            { label: '现金', value: '现金' }, { label: '银行转账', value: '银行转账' }
          ], span: 8 },
          { key: 'bank_account_id', requiredMark: (data) => ['TRANSFER', '\u94f6\u884c\u8f6c\u8d26'].includes(data.payment_method), label: '银行账户', type: 'select', placeholder: '银行转账时必填', span: 8, clearable: true, filterable: true, loadOptions: async () => {
            if (!usePermissionStore().hasPerm('perm_api_fin_list_bank')) return []
            try {
              const res = await getBankAccountList({ page: 1, page_size: 100 })
              return (res.data.items || []).map((b: any) => ({ label: b.account_name, value: b.bank_account_id }))
            } catch { return [] }
          } },
          { key: 'remark', label: '备注', type: 'input', placeholder: '请输入备注', span: 8 },
          { key: 'section-items', label: '付款明细', type: 'section', span: 24 },
          { key: 'items', label: '', type: 'dynamic-table', span: 24, addLabel: '选择月结采购订单', addViaDialog: true, addDialogType: 'monthly-unpaid-order', showIndex: true,
            deleteByIdKey: 'monthly_payment_item_id', deleteById: (itemId: string) => deleteMonthlyPaymentItem(itemId),
            // 列按后端 detail.items 实际返回的字段配置（order_amount / payment_amount / paid_amount），
            // 「待付金额」只在选单加行时用于预填 payment_amount，不做成列（详情不返回，回显会是空）。
            columns: [
              { key: 'order_no', label: '采购订单号', width: 190, type: 'display' },
              { key: 'order_amount', label: '订单金额', width: 125, type: 'display' },
              { key: 'paid_amount', label: '已付金额', width: 125, type: 'display' },
              { key: 'payment_amount', label: '付款金额', width: 130, type: 'input', required: true },
              { key: 'remark', label: '备注', width: 160, type: 'input' }
            ]
          },
          { key: 'section-returns', label: '退货抵扣明细', type: 'section', span: 24 },
          { key: 'return_items', label: '', type: 'dynamic-table', span: 24, addLabel: '选择采购退货单', addViaDialog: true, addDialogType: 'purchase-return', showIndex: true,
            deleteByIdKey: 'monthly_return_id', deleteById: (itemId: string) => deleteMonthlyPaymentReturnItem(itemId),
            columns: [
              { key: 'return_no', label: '退货单号', width: 180, type: 'display' },
              { key: 'return_amount', label: '退货金额', width: 125, type: 'display' },
              { key: 'actual_credit_adjust_amount', label: '实际调增授信', width: 135, type: 'display' },
              { key: 'remark', label: '备注', width: 150, type: 'input' }
            ]
          },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '单据图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteMonthlyPaymentOrderFiles(editId, 'image', [file.url]) } },
          { key: 'attachments', label: '单据附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteMonthlyPaymentOrderFiles(editId, 'attachment', [file.url]) } }
        ]
      }
    ]
  },

  // ==================== 客户财务 ====================
  customerGiftAdd: {
    title: '新增赠送金额',
    type: 'customerGiftAdd',
    module: 'customer/finance/gift',
    successRoute: '/customer/finance/gift',
    labelWidth: '110px',
    labelPosition: 'top',
    submitCreate: (data) => addGiftLog({
      customer_id: data.customer_id,
      amount: Number(data.amount) || 0,
      remark: data.remark || undefined,
    }),
    tabs: [
      {
        label: '赠送信息',
        fields: [
          { key: 'customer_id', label: '客户ID', type: 'input', required: true, placeholder: '请输入客户ID', span: 12 },
          { key: 'amount', label: '赠送金额', type: 'number', required: true, defaultValue: 0, span: 12 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注', rows: 3, span: 24 }
        ]
      }
    ]
  },
  otherReceipt: {
    title: '新增其他收款单',
    editTitle: '编辑其他收款单',
    type: 'otherReceipt',
    module: 'finance/other-receipt',
    successRoute: '/finance/other-receipt',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getOtherReceiptDetail(id)
      const data = res.data as any
      const uploadFiles = normalizeUploadDetailFiles(data)
      return {
        ...otherReceiptEditData(data),
        collection_method: paymentMethodLabel(data.collection_method),
        receipt_type: data.receipt_type,
        original_receipt_type: data.receipt_type,
        bank_account_id_label: data.bank_account_name,
        supplier_id_label: data.supplier_name,
        customer_id_label: data.customer_name,
        purchase_return_id_label: data.purchase_return_no,
        ...uploadFiles,
      }
    },
    submitCreate: async (data, files) => {
      const preview = otherReceiptRefundPreview(data)
      if (preview.error) throw new Error(preview.error)
      return createOtherReceipt({
        subject_id: data.subject_id || '',
        receipt_date: formatDate(data.receipt_date) || '',
        collection_method: data.collection_method === '现金' ? 'CASH' : data.collection_method === '银行转账' ? 'TRANSFER' : data.collection_method,
        receipt_type: data.receipt_type,
        actual_receipt_amount: String(data.actual_receipt_amount),
        bank_account_id: data.bank_account_id || undefined,
        customer_id: data.customer_id || undefined,
        supplier_id: data.supplier_id || undefined,
        purchase_return_id: data.purchase_return_id || undefined,
        remark: data.remark || undefined
      }, files)
    },
    submitUpdate: async (id, data, files) => {
      // 退款分项由后端按实际收款字段承载的总额计算。
      return updateOtherReceipt({
        other_receipt_id: id,
        subject_id: data.subject_id || undefined,
        receipt_date: formatDate(data.receipt_date),
        collection_method: data.collection_method === '现金' ? 'CASH' : data.collection_method === '银行转账' ? 'TRANSFER' : data.collection_method,
        actual_receipt_amount: data.actual_receipt_amount ? String(data.actual_receipt_amount) : undefined,
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined
      }, files)
    },
    tabs: [
      {
        label: '主表信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'receipt_type', label: '收款类型', type: 'select', required: true, disabledInEdit: true, placeholder: '请选择收款类型', valueLabels: {
            CUSTOMER_RECEIPT: '客户收款',
            SUPPLIER_RECEIPT: '供应商收款',
            PURCHASE_REFUND: '采购退款'
          }, options: [
            { label: '采购退款', value: 'PURCHASE_REFUND' }
          ], span: 8 },
          { key: 'subject_id', label: '科目', type: 'tree-select', required: true, placeholder: '请选择科目', span: 8, checkStrictly: true, loadTreeData: async () => {
            try { const res = await getAccountSubjectTreeAll(); return res.data?.items || [] } catch { return [] }
          }, treeProps: { label: 'name', children: 'children', value: 'subject_id' } },
          { key: 'receipt_date', label: '收款日期', type: 'date', required: true, placeholder: '请选择收款日期', span: 8 },
          { key: 'collection_method', label: '收款方式', type: 'select', required: true, placeholder: '请选择收款方式', options: [
            { label: '现金', value: '现金' }, { label: '银行转账', value: '银行转账' }
          ], span: 8 },
          { key: 'bank_account_id', requiredMark: (data) => ['TRANSFER', '\u94f6\u884c\u8f6c\u8d26'].includes(data.collection_method) && Number(data._refund_balance_amount) > 0, label: '银行账户', type: 'select', placeholder: '银行转账且退回余额大于0时必填', span: 8, clearable: true, filterable: true, loadOptions: async () => {
            if (!usePermissionStore().hasPerm('perm_api_fin_list_bank')) return []
            try {
              const res = await getBankAccountList({ page: 1, page_size: 100 })
              return (res.data.items || []).map((b: any) => ({ label: b.account_name, value: b.bank_account_id }))
            } catch { return [] }
          } },
          { key: 'actual_receipt_amount', label: '实际收款金额', type: 'input', required: true, placeholder: '请输入实际收款金额', span: 8, hint: (data) => data.receipt_type === 'PURCHASE_REFUND' && !data.original_receipt_type ? (otherReceiptRefundPreview(data).error || '填写本次退款总额，分项自动计算，最终以保存结果为准') : '' },
          { key: 'customer_id', requiredMark: true, label: '客户', type: 'input-suffix', disabledInEdit: true, placeholder: '请选择客户', span: 8, dialogType: 'customer', labelKey: 'customer_name', visible: (formData: Record<string, any>) => formData.receipt_type === 'CUSTOMER_RECEIPT' },
          { key: 'supplier_id', requiredMark: true, label: '供应商', type: 'input-suffix', disabledInEdit: true, placeholder: '请选择供应商', span: 8, dialogType: 'supplier', labelKey: 'supplier_name', visible: (formData: Record<string, any>) => formData.receipt_type === 'SUPPLIER_RECEIPT' },
          { key: 'purchase_return_id', requiredMark: true, label: '采购退货单', type: 'input-suffix', disabledInEdit: true, placeholder: '请选择退货单', span: 8, dialogType: 'purchaseReturn', labelKey: 'return_no', visible: (formData: Record<string, any>) => formData.receipt_type === 'PURCHASE_REFUND' },
          { key: '_refund_balance_amount', label: '本次退回余额', type: 'input', disabled: true, hiddenInEdit: true, placeholder: '系统自动计算', span: 8, visible: (data) => data.receipt_type === 'PURCHASE_REFUND' },
          // 后端自动计算并回填（取自关联采购退货单），前端禁止手填
          { key: 'actual_refund_prepayment', label: '退回预付款金额', type: 'input', disabled: true, placeholder: '系统自动计算', span: 8, visible: (formData: Record<string, any>) => formData.receipt_type === 'PURCHASE_REFUND' },
          { key: 'actual_refund_gift_amount', label: '退回赠送金额', type: 'input', disabled: true, placeholder: '系统自动计算', span: 8, visible: (formData: Record<string, any>) => formData.receipt_type === 'PURCHASE_REFUND' },
          { key: 'remaining_refundable_total', label: '总待退金额', type: 'input', disabled: true, hiddenInEdit: true, placeholder: '选择退货单后显示', span: 8, visible: (formData: Record<string, any>) => formData.receipt_type === 'PURCHASE_REFUND' },
          { key: 'remark', label: '备注', type: 'input', placeholder: '请输入备注', span: 16 },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '单据图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteOtherReceiptFiles(editId, 'image', [file.url]) } },
          { key: 'attachments', label: '单据附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteOtherReceiptFiles(editId, 'attachment', [file.url]) } }
        ]
      }
    ]
  },

  // ==================== 财务管理 - 收款单（B1-B8） ====================
  collectionReceipt: {
    title: '新增收款单',
    editTitle: '编辑收款单',
    type: 'collectionReceipt',
    module: 'finance/collection-receipt',
    successRoute: '/finance/transfer',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getCollectionReceiptDetail(id)
      const data = res.data
      const uploadFiles = normalizeUploadDetailFiles(data)
      return {
        ...data,
        collection_method: paymentMethodLabel(data.collection_method),
        bank_account_id_label: data.bank_account_name,
        ...uploadFiles,
      }
    },
    submitCreate: async (data, files) => {
      const items = (data.items as any[] || []).map((row: any) => ({
        sales_order_id: row.sales_order_id,
        collection_amount: String(row.collection_amount || '0'),
        remark: row.remark || undefined
      }))
      return createCollectionReceipt({
        customer_id: data.customer_id,
        subject_id: data.subject_id || '',
        collection_date: formatDate(data.collection_date) || '',
        collection_method: data.collection_method === '现金' ? 'CASH' : data.collection_method === '银行转账' ? 'TRANSFER' : data.collection_method,
        items: JSON.stringify(items),
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined
      }, files)
    },
    submitUpdate: async (id, data, files) => {
      // 明细先行校验：编辑是「主单 + 明细」多个接口先后提交，若明细接口在后报错，
      // 会造成主单已更新、明细未写入的半提交状态，故任何请求前统一拦截
      const allItems: any[] = data.items || []
      for (const row of allItems) {
        if (!(Number(row.collection_amount) > 0)) throw new Error('收款金额必须大于0')
        if (!row.sales_order_id) throw new Error(`明细"${row.order_no || ''}"缺少关联销售订单，请重新选择`)
      }
      // 1. 更新主单基本信息（后端 update 接口只管主表字段，不涉及明细）
      await updateCollectionReceipt({
        receipt_id: id,
        subject_id: data.subject_id || undefined,
        collection_date: formatDate(data.collection_date),
        collection_method: data.collection_method === '现金' ? 'CASH' : data.collection_method === '银行转账' ? 'TRANSFER' : data.collection_method,
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined
      }, files)
      // 2. 处理明细行：区分新增行（无 receipt_item_id）和已有行（有 receipt_item_id）
      const newItems = allItems.filter((it: any) => !it.receipt_item_id)
      const existingItems = allItems.filter((it: any) => !!it.receipt_item_id)
      if (newItems.length > 0) {
        await addCollectionReceiptItems(id, newItems.map((it: any) => ({
          sales_order_id: it.sales_order_id,
          collection_amount: String(it.collection_amount || '0'),
          remark: it.remark || undefined
        })))
      }
      for (const it of existingItems) {
        await updateCollectionReceiptItem(it.receipt_item_id, {
          collection_amount: String(it.collection_amount || '0'),
          remark: it.remark || undefined
        })
      }
    },
    tabs: [
      {
        label: '主表信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'customer_id', label: '客户', type: 'input-suffix', required: true, placeholder: '请选择客户', span: 8, dialogType: 'customer', labelKey: 'customer_name' },
          { key: 'subject_id', label: '科目', type: 'tree-select', required: true, placeholder: '请选择科目', span: 8, treeData: [], checkStrictly: true, loadTreeData: async () => {
            try { const res = await getAccountSubjectTreeAll(); return res.data?.items || [] } catch { return [] }
          }, treeProps: { label: 'name', children: 'children', value: 'subject_id' } },
          { key: 'collection_date', label: '收款日期', type: 'date', required: true, placeholder: '请选择收款日期', span: 8 },
          { key: 'collection_method', label: '收款方式', type: 'select', required: true, placeholder: '请选择收款方式', options: [
            { label: '现金', value: '现金' }, { label: '银行转账', value: '银行转账' }
          ], span: 8 },
          { key: 'bank_account_id', requiredMark: (data) => ['TRANSFER', '\u94f6\u884c\u8f6c\u8d26'].includes(data.collection_method), label: '银行账户', type: 'select', placeholder: '银行转账时必填', span: 8, clearable: true, filterable: true, loadOptions: async () => {
            if (!usePermissionStore().hasPerm('perm_api_fin_list_bank')) return []
            try {
              const res = await getBankAccountList({ page: 1, page_size: 100 })
              return (res.data.items || []).map((b: any) => ({ label: b.account_name, value: b.bank_account_id }))
            } catch { return [] }
          } },
          { key: 'remark', label: '备注', type: 'input', placeholder: '请输入备注', span: 16 },
          { key: 'section-items', label: '收款明细', type: 'section', span: 24 },
          { key: 'items', label: '', type: 'dynamic-table', span: 24, addLabel: '选择销售订单', addViaDialog: true, addDialogType: 'sales-order', showIndex: true,
            columns: [
              { key: 'order_no', label: '销售订单号', width: 180, type: 'display' },
              { key: 'receivable_amount', label: '待收金额', width: 125, type: 'display' },
              { key: 'collection_amount', label: '收款金额', required: true, width: 130, type: 'input' },
              { key: 'remark', label: '备注', width: 150, type: 'input' }
            ]
          },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '单据图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteCollectionReceiptFiles(editId, 'image', [file.url]) } },
          { key: 'attachments', label: '单据附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteCollectionReceiptFiles(editId, 'attachment', [file.url]) } }
        ]
      }
    ]
  },

  // ==================== 财务管理 - 月结客户收款单（DR1-DR14） ====================
  monthlyReceiptOrder: {
    title: '新增月结收款单',
    editTitle: '编辑月结收款单',
    type: 'monthlyReceiptOrder',
    module: 'finance/monthly-receipt-order',
    successRoute: '/finance/gift',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getMonthlyReceiptOrderDetail(id)
      const data = res.data
      const uploadFiles = normalizeUploadDetailFiles(data)
      return {
        ...data,
        receipt_method: paymentMethodLabel(data.receipt_method),
        customer_id_label: data.customer_name,
        bank_account_id_label: data.bank_account_name,
        // 已有明细行的原值快照：保存时只提交真正改动过的行，避免触发后端余额/授信增量调整
        items: (data.items || []).map((item: any) => ({
          ...item,
          _original_receipt_amount: item.receipt_amount,
          _original_remark: item.remark ?? '',
        })),
        return_items: (data.return_items || []).map((item: any) => ({
          ...item,
          _original_remark: item.remark ?? '',
        })),
        ...uploadFiles,
      }
    },
    submitCreate: async (data, files) => {
      // 先按原始行校验（需要 order_no 等展示字段做报错文案），再映射成纯接口字段
      const rawItems: any[] = data.items || []
      const rawReturns: any[] = data.return_items || []
      // 后端契约：items 与 return_items 至少传一项，不能同时为空
      if (rawItems.length === 0 && rawReturns.length === 0) throw new Error('请至少添加一条收款明细或退货抵扣明细')
      for (const row of rawItems) {
        if (!row.sales_order_id) throw new Error('收款明细缺少销售订单，请重新选择')
        if (!(Number(row.receipt_amount) > 0)) throw new Error(`销售订单「${row.order_no || row.sales_order_id}」的收款金额必须大于0`)
      }
      const items = rawItems.map((row: any) => ({
        sales_order_id: row.sales_order_id,
        receipt_amount: String(row.receipt_amount || '0'),
        remark: row.remark || undefined
      }))
      const returnItems = rawReturns.map((row: any) => ({
        sales_return_id: row.sales_return_id,
        remark: row.remark || undefined
      }))
      return createMonthlyReceiptOrder({
        customer_id: data.customer_id,
        receipt_date: formatDate(data.receipt_date) || '',
        receipt_method: normalizePaymentMethod(data.receipt_method) || '',
        subject_id: data.subject_id || undefined,
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined,
        items: JSON.stringify(items),
        return_items: returnItems.length ? JSON.stringify(returnItems) : undefined
      }, files)
    },
    submitUpdate: async (id, data, files) => {
      // 明细先行校验：主单与明细是多个接口先后提交，明细后置报错会留下半提交状态。
      const allItems: any[] = data.items || []
      for (const row of allItems) {
        if (!row.sales_order_id) throw new Error('收款明细缺少销售订单，请重新选择')
        if (!(Number(row.receipt_amount) > 0)) throw new Error(`销售订单「${row.order_no || row.sales_order_id}」的收款金额必须大于0`)
      }
      const res = await updateMonthlyReceiptOrder({
        monthly_receipt_id: id,
        subject_id: data.subject_id || undefined,
        receipt_date: formatDate(data.receipt_date),
        receipt_method: normalizePaymentMethod(data.receipt_method),
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined
      }, files)
      const newItems = allItems.filter((it: any) => !it.monthly_receipt_item_id)
      const existingItems = allItems.filter((it: any) => !!it.monthly_receipt_item_id)
      if (newItems.length > 0) {
        await addMonthlyReceiptItems(id, newItems.map((it: any) => ({
          sales_order_id: it.sales_order_id,
          receipt_amount: String(it.receipt_amount || '0'),
          remark: it.remark || undefined
        })))
      }
      for (const it of existingItems) {
        const amountChanged = String(it.receipt_amount ?? '') !== String(it._original_receipt_amount ?? it.receipt_amount ?? '')
        const remarkChanged = String(it.remark || '') !== String(it._original_remark || '')
        if (!amountChanged && !remarkChanged) continue
        await updateMonthlyReceiptItem({
          monthly_receipt_item_id: it.monthly_receipt_item_id,
          receipt_amount: String(it.receipt_amount || '0'),
          remark: it.remark || undefined
        })
      }
      // 退货抵扣明细：表格只可改备注，新增/改动分别走 add/update（行的增删已在删行时即时落库）
      const allReturns: any[] = data.return_items || []
      const newReturns = allReturns.filter((it: any) => !it.monthly_receipt_return_id)
      if (newReturns.length > 0) {
        await addMonthlyReceiptReturnItems(id, newReturns.map((it: any) => ({
          sales_return_id: it.sales_return_id,
          remark: it.remark || undefined
        })))
      }
      for (const it of allReturns.filter((r: any) => !!r.monthly_receipt_return_id)) {
        if (String(it.remark || '') === String(it._original_remark || '')) continue
        await updateMonthlyReceiptReturnItem({
          monthly_receipt_return_id: it.monthly_receipt_return_id,
          sales_return_id: it.sales_return_id,
          remark: it.remark || undefined
        })
      }
      return res
    },
    tabs: [
      {
        label: '主表信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'customer_id', disabledInEdit: true, label: '客户', type: 'input-suffix', required: true, placeholder: '请选择月结客户', span: 8, dialogType: 'customer', labelKey: 'customer_name' },
          { key: 'subject_id', label: '科目', type: 'tree-select', placeholder: '请选择科目', span: 8, treeData: [], checkStrictly: true, loadTreeData: async () => {
            try { const res = await getAccountSubjectTreeAll(); return res.data?.items || [] } catch { return [] }
          }, treeProps: { label: 'name', children: 'children', value: 'subject_id' } },
          { key: 'receipt_date', label: '收款日期', type: 'date', required: true, placeholder: '请选择收款日期', span: 8 },
          { key: 'receipt_method', label: '收款方式', type: 'select', required: true, placeholder: '请选择收款方式', options: [
            { label: '现金', value: '现金' }, { label: '银行转账', value: '银行转账' }
          ], span: 8 },
          { key: 'bank_account_id', requiredMark: (data) => ['TRANSFER', '\u94f6\u884c\u8f6c\u8d26'].includes(data.receipt_method), label: '银行账户', type: 'select', placeholder: '银行转账时必填', span: 8, clearable: true, filterable: true, loadOptions: async () => {
            if (!usePermissionStore().hasPerm('perm_api_fin_list_bank')) return []
            try {
              const res = await getBankAccountList({ page: 1, page_size: 100 })
              return (res.data.items || []).map((b: any) => ({ label: b.account_name, value: b.bank_account_id }))
            } catch { return [] }
          } },
          { key: 'remark', label: '备注', type: 'input', placeholder: '请输入备注', span: 8 },
          { key: 'section-items', label: '收款明细', type: 'section', span: 24 },
          { key: 'items', label: '', type: 'dynamic-table', span: 24, addLabel: '选择月结销售订单', addViaDialog: true, addDialogType: 'monthly-sales-order', showIndex: true,
            deleteByIdKey: 'monthly_receipt_item_id', deleteById: (itemId: string) => deleteMonthlyReceiptItem(itemId),
            // 列按后端 detail.items 实际返回的字段配置（order_no / order_amount / receipt_amount）；
            // 待收金额只在选单加行时用于预填 receipt_amount，详情不返回，故不做成列。
            columns: [
              { key: 'order_no', label: '销售订单号', width: 190, type: 'display' },
              { key: 'order_amount', label: '订单金额', width: 125, type: 'display' },
              { key: 'receipt_amount', label: '收款金额', width: 130, type: 'input', required: true },
              { key: 'remark', label: '备注', width: 160, type: 'input' }
            ]
          },
          { key: 'section-returns', label: '退货抵扣明细', type: 'section', span: 24 },
          { key: 'return_items', label: '', type: 'dynamic-table', span: 24, addLabel: '选择销售退货单', addViaDialog: true, addDialogType: 'sales-return', showIndex: true,
            deleteByIdKey: 'monthly_receipt_return_id', deleteById: (itemId: string) => deleteMonthlyReceiptReturnItem(itemId),
            columns: [
              { key: 'return_no', label: '退货单号', width: 180, type: 'display' },
              { key: 'return_amount', label: '退货金额', width: 125, type: 'display' },
              { key: 'actual_credit_adjust_amount', label: '实际调增授信', width: 135, type: 'display' },
              { key: 'remark', label: '备注', width: 150, type: 'input' }
            ]
          },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '单据图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteMonthlyReceiptOrderFiles(editId, 'image', [file.url]) } },
          { key: 'attachments', label: '单据附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteMonthlyReceiptOrderFiles(editId, 'attachment', [file.url]) } }
        ]
      }
    ]
  },

  // ==================== 财务管理 - 预收款单（PC1-PC11） ====================
  precollectionOrder: {
    title: '新增预收款单',
    editTitle: '编辑预收款单',
    type: 'precollectionOrder',
    module: 'finance/precollection-order',
    successRoute: '/finance/precollection',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getPrecollectionOrderDetail(id)
      const data = res.data
      const uploadFiles = normalizeUploadDetailFiles(data)
      return {
        ...data,
        receipt_method: paymentMethodLabel(data.receipt_method),
        bank_account_id_label: data.bank_account_name,
        // 已有明细行的原值快照：保存时只提交真正改动过的行，避免触发后端客户预存款余额增量调整
        items: (data.items || []).map((item: any) => ({
          ...item,
          _original_prepayment_amount: item.prepayment_amount,
          _original_gift_amount: item.gift_amount,
          _original_remark: item.remark ?? '',
        })),
        ...uploadFiles,
      }
    },
    submitCreate: async (data, files) => {
      const items: any[] = (data.items as any[] || []).map((row: any) => ({
        customer_id: row.customer_id,
        customer_name: row.customer_name,
        prepayment_amount: String(row.prepayment_amount),
        gift_amount: String(row.gift_amount || '0'),
        remark: row.remark || undefined
      }))
      if (items.length === 0) throw new Error('请至少添加一条预收款明细')
      for (const row of items) {
        if (!row.customer_id) throw new Error('预收款明细缺少客户，请重新选择')
        if (!(Number(row.prepayment_amount) > 0)) throw new Error(`客户「${row.customer_name || row.customer_id}」的预收金额必须大于0`)
      }
      return createPrecollectionOrder({
        receipt_date: formatDate(data.receipt_date) || '',
        receipt_method: normalizePaymentMethod(data.receipt_method) || '',
        subject_id: data.subject_id || undefined,
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined,
        items: JSON.stringify(items)
      }, files)
    },
    submitUpdate: async (id, data, files) => {
      // 明细先行校验：主单与明细是多个接口先后提交，明细后置报错会留下半提交状态。
      const allItems: any[] = data.items || []
      for (const row of allItems) {
        if (!row.customer_id) throw new Error('预收款明细缺少客户，请重新选择')
        if (!(Number(row.prepayment_amount) > 0)) throw new Error(`客户「${row.customer_name || row.customer_id}」的预收金额必须大于0`)
      }
      const res = await updatePrecollectionOrder({
        precollection_order_id: id,
        subject_id: data.subject_id || undefined,
        receipt_date: formatDate(data.receipt_date),
        receipt_method: normalizePaymentMethod(data.receipt_method),
        bank_account_id: data.bank_account_id || undefined,
        remark: data.remark || undefined
      }, files)
      const newItems = allItems.filter((it: any) => !it.precollection_item_id)
      const existingItems = allItems.filter((it: any) => !!it.precollection_item_id)
      if (newItems.length > 0) {
        await addPrecollectionItems(id, newItems.map((it: any) => ({
          customer_id: it.customer_id,
          prepayment_amount: String(it.prepayment_amount),
          gift_amount: String(it.gift_amount || '0'),
          remark: it.remark || undefined
        })))
      }
      for (const it of existingItems) {
        const amountChanged = String(it.prepayment_amount ?? '') !== String(it._original_prepayment_amount ?? it.prepayment_amount ?? '')
        const giftChanged = String(it.gift_amount ?? '0') !== String(it._original_gift_amount ?? it.gift_amount ?? '0')
        const remarkChanged = String(it.remark || '') !== String(it._original_remark || '')
        if (!amountChanged && !giftChanged && !remarkChanged) continue
        await updatePrecollectionItem({
          precollection_item_id: it.precollection_item_id,
          customer_id: it.customer_id,
          prepayment_amount: String(it.prepayment_amount),
          gift_amount: String(it.gift_amount || '0'),
          remark: it.remark || undefined
        })
      }
      return res
    },
    tabs: [
      {
        label: '主表信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'subject_id', label: '科目', type: 'tree-select', placeholder: '请选择科目', span: 8, treeData: [], checkStrictly: true, loadTreeData: async () => {
            try { const res = await getAccountSubjectTreeAll(); return res.data?.items || [] } catch { return [] }
          }, treeProps: { label: 'name', children: 'children', value: 'subject_id' } },
          { key: 'receipt_date', label: '收款日期', type: 'date', required: true, placeholder: '请选择收款日期', span: 8 },
          { key: 'receipt_method', label: '收款方式', type: 'select', required: true, placeholder: '请选择收款方式', options: [
            { label: '现金', value: '现金' }, { label: '银行转账', value: '银行转账' }
          ], span: 8 },
          { key: 'bank_account_id', requiredMark: (data) => ['TRANSFER', '\u94f6\u884c\u8f6c\u8d26'].includes(data.receipt_method), label: '银行账户', type: 'select', placeholder: '银行转账时必填', span: 8, clearable: true, filterable: true, loadOptions: async () => {
            if (!usePermissionStore().hasPerm('perm_api_fin_list_bank')) return []
            try {
              const res = await getBankAccountList({ page: 1, page_size: 100 })
              return (res.data.items || []).map((b: any) => ({ label: b.account_name, value: b.bank_account_id }))
            } catch { return [] }
          } },
          { key: 'remark', label: '备注', type: 'input', placeholder: '请输入备注', span: 8 },
          { key: 'section-items', label: '预收款明细', type: 'section', span: 24 },
          { key: 'items', label: '', type: 'dynamic-table', span: 24, addLabel: '选择客户', addViaDialog: true, addDialogType: 'customer', showIndex: true,
            deleteByIdKey: 'precollection_item_id', deleteById: (itemId: string) => deletePrecollectionItem(itemId),
            columns: [
              { key: 'customer_name', label: '客户', width: 190, type: 'display' },
              { key: 'prepayment_amount', label: '预收金额', width: 130, type: 'input', required: true, placeholder: '>0' },
              { key: 'gift_amount', label: '赠送预收金额', width: 120, type: 'input', placeholder: '0.00' },
              { key: 'actual_amount', label: '实收金额', width: 120, type: 'computed', compute: (row: Record<string, any>) => (Number(row.prepayment_amount || 0) + Number(row.gift_amount || 0)).toFixed(2) },
              { key: 'remark', label: '备注', width: 170, type: 'input' }
            ]
          },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '单据图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deletePrecollectionOrderFiles(editId, 'image', [file.url]) } },
          { key: 'attachments', label: '单据附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deletePrecollectionOrderFiles(editId, 'attachment', [file.url]) } }
        ]
      }
    ]
  },

  vehicle: {
    title: '新增车辆',
    editTitle: '编辑车辆',
    type: 'vehicle',
    module: 'delivery/vehicle',
    successRoute: '/delivery/vehicle',
    labelWidth: '100px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getVehicleDetail(id)
      const data = res.data as any
      return { ...data, ...normalizeUploadDetailFiles(data) }
    },
    submitCreate: (data, files) => createVehicle({
      license_plate: data.license_plate,
      vehicle_name: data.vehicle_name,
      remark: data.remark,
    }, files),
    submitUpdate: (id, data, files) => updateVehicle({
      vehicle_id: id,
      license_plate: data.license_plate,
      vehicle_name: data.vehicle_name,
      remark: data.remark,
    }, files),
    tabs: [
      {
        label: '基础资料',
        fields: [
          { key: 'section-base', label: '车辆信息', type: 'section', span: 24 },
          { key: 'license_plate', label: '车牌号', type: 'input', required: true, placeholder: '请输入车牌号', span: 8 },
          { key: 'vehicle_name', label: '车辆名称', type: 'input', required: true, placeholder: '请输入车辆名称', span: 8 },
          { key: 'remark', label: '备注', type: 'textarea', placeholder: '请输入备注信息', rows: 3, span: 24 },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '车辆图片', type: 'image-upload', maxImages: 5, span: 24 },
          { key: 'attachments', label: '车辆附件', type: 'file-upload', maxFiles: 5, span: 24 }
        ]
      }
    ]
  },

  // ==================== 财务管理 - 其他付款单（OP1-OP8） ====================
  otherPayment: {
    title: '新增其他付款单',
    editTitle: '编辑其他付款单',
    type: 'otherPayment',
    module: 'finance/other-payment',
    successRoute: '/finance/other-payment',
    labelWidth: '110px',
    labelPosition: 'top',
    loadDetail: async (id: string) => {
      const res = await getOtherPaymentDetail(id)
      const data = res.data as any
      const uploadFiles = normalizeUploadDetailFiles(data)
      return {
        ...otherPaymentEditData(data),
        payment_method: data.payment_method,
        bank_account_id_label: data.bank_account_name,
        customer_id_label: data.customer_name,
        supplier_id_label: data.supplier_name,
        sales_return_id_label: data.sales_return_no,
        ...uploadFiles,
      }
    },
    submitCreate: async (data, files) => {
      const preview = otherPaymentRefundPreview(data)
      if (preview.error) throw new Error(preview.error)
      return createOtherPayment({
        subject_id: data.subject_id || '',
        payment_date: formatDate(data.payment_date) || '',
        payment_method: data.payment_method,
        payment_type: data.payment_type,
        actual_payment_amount: String(data.actual_payment_amount),
        bank_account_id: data.bank_account_id || undefined,
        customer_id: data.customer_id || undefined,
        supplier_id: data.supplier_id || undefined,
        sales_return_id: data.sales_return_id || undefined,
        remark: data.remark || undefined,
      }, files)
    },
    submitUpdate: async (id, data, files) => {
      return updateOtherPayment({
        other_payment_id: id,
        subject_id: data.subject_id || undefined,
        payment_date: formatDate(data.payment_date),
        payment_method: data.payment_method || undefined,
        payment_type: data.payment_type || undefined,
        actual_payment_amount: data.actual_payment_amount ? String(data.actual_payment_amount) : undefined,
        bank_account_id: data.bank_account_id || undefined,
        customer_id: data.customer_id || undefined,
        supplier_id: data.supplier_id || undefined,
        sales_return_id: data.sales_return_id || undefined,
        remark: data.remark || undefined,
      }, files)
    },
    tabs: [
      {
        label: '主表信息',
        fields: [
          { key: 'section-base', label: '基本信息', type: 'section', span: 24 },
          { key: 'payment_type', label: '付款类型', type: 'select', required: true, disabledInEdit: true, placeholder: '请选择付款类型', valueLabels: {
            CUSTOMER_PAYMENT: '客户付款',
            SUPPLIER_PAYMENT: '供应商付款',
            SALES_REFUND: '销售退款'
          }, options: [
            { label: '销售退款', value: 'SALES_REFUND' },
          ], span: 8 },
          { key: 'subject_id', label: '科目', type: 'tree-select', required: true, placeholder: '请选择科目', span: 8, checkStrictly: true, loadTreeData: async () => {
            try { const res = await getAccountSubjectTreeAll(); return res.data?.items || [] } catch { return [] }
          }, treeProps: { label: 'name', children: 'children', value: 'subject_id' } },
          { key: 'payment_date', label: '付款日期', type: 'date', required: true, placeholder: '请选择付款日期', span: 8 },
          { key: 'payment_method', label: '付款方式', type: 'select', required: true, placeholder: '请选择付款方式', options: [
            { label: '现金', value: 'CASH' },
            { label: '银行转账', value: 'TRANSFER' },
          ], span: 8 },
          { key: 'bank_account_id', requiredMark: (data) => ['TRANSFER', '\u94f6\u884c\u8f6c\u8d26'].includes(data.payment_method) && Number(data._refund_balance_amount) > 0, label: '付款银行账户', type: 'select', placeholder: '银行转账且退回余额大于0时必填', span: 8, clearable: true, filterable: true,
            visible: (formData: Record<string, any>) => formData.payment_method === 'TRANSFER',
            loadOptions: async () => {
              if (!usePermissionStore().hasPerm('perm_api_fin_list_bank')) return []
              try {
                const res = await getBankAccountList({ page: 1, page_size: 100 })
                return (res.data.items || []).map((b: any) => ({ label: b.account_name, value: b.bank_account_id }))
              } catch { return [] }
            }
          },
          { key: 'actual_payment_amount', label: '实际付款金额', type: 'input', required: true, placeholder: '请输入实际付款金额', span: 8, hint: (data) => data.payment_type === 'SALES_REFUND' && !data._refund_saved ? (otherPaymentRefundPreview(data).error || '填写本次退款总额，分项自动计算，最终以保存结果为准') : '' },
          { key: 'customer_id', requiredMark: true, label: '客户', type: 'input-suffix', placeholder: '请选择客户', span: 8, dialogType: 'customer', labelKey: 'customer_name',
            visible: (formData: Record<string, any>) => formData.payment_type === 'CUSTOMER_PAYMENT' },
          { key: 'supplier_id', requiredMark: true, label: '供应商', type: 'input-suffix', placeholder: '请选择供应商', span: 8, dialogType: 'supplier', labelKey: 'supplier_name',
            visible: (formData: Record<string, any>) => formData.payment_type === 'SUPPLIER_PAYMENT' },
          { key: 'sales_return_id', requiredMark: true, label: '销售退货单', type: 'input-suffix', placeholder: '请选择退货单', span: 8, dialogType: 'salesReturn', labelKey: 'return_no',
            visible: (formData: Record<string, any>) => formData.payment_type === 'SALES_REFUND' },
          { key: '_refund_balance_amount', label: '本次退回余额', type: 'input', disabled: true, hiddenInEdit: true, placeholder: '系统自动计算', span: 8, visible: (data) => data.payment_type === 'SALES_REFUND' },
          { key: 'actual_refund_prepayment', label: '退回预存款金额', type: 'input', disabled: true, placeholder: '系统自动计算', span: 8,
            visible: (formData: Record<string, any>) => formData.payment_type === 'SALES_REFUND' },
          { key: 'actual_refund_gift_amount', label: '退回赠送金额', type: 'input', disabled: true, placeholder: '系统自动计算', span: 8,
            visible: (formData: Record<string, any>) => formData.payment_type === 'SALES_REFUND' },
          { key: 'remaining_refundable_total', label: '总待退金额', type: 'input', disabled: true, hiddenInEdit: true, placeholder: '选择退货单后显示', span: 8,
            visible: (formData: Record<string, any>) => formData.payment_type === 'SALES_REFUND' },
          { key: 'remark', label: '备注', type: 'input', placeholder: '请输入备注', span: 16 },
          { key: 'section-media', label: '媒体附件', type: 'section', span: 24 },
          { key: 'images', label: '单据图片', type: 'image-upload', maxImages: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteOtherPaymentFiles(editId, 'image', [file.url]) } },
          { key: 'attachments', label: '单据附件', type: 'file-upload', maxFiles: 5, span: 24, onDeleteRemote: async (file, editId) => { await deleteOtherPaymentFiles(editId, 'attachment', [file.url]) } },
        ]
      }
    ]
  }
}

export function getSceneConfig(type: string): SceneConfig | undefined {
  return formConfigMap[type]
}

export function getRegisteredScenes(): string[] {
  return Object.keys(formConfigMap)
}
