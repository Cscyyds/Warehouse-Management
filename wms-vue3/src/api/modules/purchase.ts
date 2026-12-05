import { requestDocumentPdf, type PdfRequestOptions } from '@/api/modules/documentPdf'
/**
 * 模块：采购管理
 * 源接口：06_租客员工_采购管理.md
 * 功能：采购订单（接口18-31）、入库单、退货单、报表
 * 说明：采购订单写操作均为 multipart/form-data（toMultipart/toFormData）；
 *   后端实际行为（已校对源码 tenant_purchase_management.py）：
 *   - 列表/搜索返回 key 为 purchase_order（单数），非 purchase_orders
 *   - 详情返回裸对象（无 wrapper key），非 { purchase_order: {...} }
 *   - 字段名：order_amount（非 total_amount）、payable_amount（非 actual_amount）
 *   - 明细行 ID 为 purchase_order_item_id，单价为 purchase_price（非 unit_price）
 *   - 删除图片/附件参数为 file_urls（非 image_urls/attachment_urls）
 *   - 删除明细为单条 purchase_order_item_id（非批量 item_ids）
 */
import { get, post, toFormData, toMultipart } from '@/utils/request'
import type { ApiResponse, RequestConfig } from '@/utils/request'

// ==================== 采购订单（接口18-31） ====================

/** 采购订单列表项（接口29/31 返回，字段名与后端源码逐一核对） */
export interface PurchaseOrderListItem {
  purchase_order_id: string
  order_no: string
  supplier_id: string
  supplier_name: string
  order_date: string
  delivery_days: number
  freight_bear_type: string            // 显示名
  freight_bear_type_value?: string     // 枚举标准值
  payment_method: string               // 显示名
  payment_method_value?: string        // 枚举标准值
  order_amount: string                 // 订单金额（非 total_amount）
  rounding_amount: string
  payable_amount: string               // 应付金额（非 actual_amount）
  paid_amount?: string                 // 已付金额
  pending_payable_amount?: string      // 待付金额，仅审核通过后有效
  use_prepayment_amount?: string
  use_gift_amount?: string
  is_audited: number                   // 0=待审核, 1=已审核, 2=反审核, 3=审核失败
  is_audited_name?: string             // 审核状态中文名
  purchase_status: number              // 0=未采购, 1=已采购
  purchase_status_name?: string        // 采购状态中文名
  created_at?: string
  created_by?: string
  created_by_name?: string
}

/** 采购订单明细行（后端返回字段，逐一核对自源码第 3722-3753 行） */
export interface PurchaseOrderLineItem {
  purchase_order_item_id?: string
  purchase_order_id?: string
  item_no?: string
  product_id: string
  product_code?: string
  product_name?: string
  category_id?: string
  category_name?: string
  specification?: string | null
  color?: string | null
  unit_id?: string | null
  unit_name?: string
  purchase_price: string              // 采购单价（非 unit_price）
  qty: string
  amount?: string
  payable_amount?: string
  payable_unit_price?: string | null
  /** 本行使用赠送金额（明细级实值；主单 use_gift_amount = 各行之和） */
  line_use_gift_amount?: string | null
  last_purchase_price?: string | null
  delivery_status?: number
  delivery_date?: string | null
  logistics_no?: string | null
  remark?: string | null
  /** 长度参数改造（阶段二）：写侧可选入参 length（读侧为明细原文）+ 4.2 计算字段组（length_text 不可得为 null） */
  length?: string | null
  length_value?: string | null
  length_unit?: string | null
  length_text?: string | null
  length_status?: number
  created_at?: string
  created_by?: string
  created_by_name?: string
}

/** 采购订单完整详情（接口30 返回，后端返回裸对象，无 wrapper key） */
export interface PurchaseOrderFullDetail extends PurchaseOrderListItem {
  prepayment_ratio?: number
  remark?: string | null
  items: PurchaseOrderLineItem[]
  images?: Array<{
    file_ref_id: string
    file_id: string
    file_name: string
    file_url: string
    sort_no: number
  }>
  attachments?: Array<{
    file_ref_id: string
    file_id: string
    file_name: string
    file_url: string
    file_size?: number
    sort_no: number
  }>
}

/** 采购订单列表响应（后端返回 key 为 purchase_order 单数） */
export interface PurchaseOrderListResponse {
  total: number
  page?: number
  page_size?: number
  purchase_order: PurchaseOrderListItem[]
}

/** 采购订单详情响应（后端返回裸对象，直接就是完整详情） */
export type PurchaseOrderDetailResponse = PurchaseOrderFullDetail

/** 新增采购订单入参（接口18，与后端 Schema TenantCreatePurchaseOrderRequest 核对一致）
 *  赠送金额为明细级管理：明细 JSON 每行传 line_use_gift_amount，
 *  主单 use_gift_amount 是 Σ明细的派生只读值（后端重算回写），不接受主单入参。
 */
export interface PurchaseOrderCreatePayload {
  prepayment_ratio?: number | string
  supplier_id: string
  order_date: string
  delivery_days: number | string
  freight_bear_type: string
  payment_method: string
  items: string  // JSON数组字符串，每条含 product_id/qty/purchase_price/line_use_gift_amount/remark
  rounding_amount?: string
  use_prepayment_amount?: string
  remark?: string
}

/** 修改采购订单入参（接口20，与后端 Schema TenantUpdatePurchaseOrderRequest 核对一致）
 *  payment_method 传入不同值会被后端 400 拒绝（创建后不允许变更付款方式）；
 *  use_gift_amount 不接受主单入参，行赠送变更走明细接口。
 */
export interface PurchaseOrderUpdatePayload {
  prepayment_ratio?: number | string
  purchase_order_id: string
  supplier_id?: string
  order_date?: string
  delivery_days?: number | string
  freight_bear_type?: string
  payment_method?: string
  rounding_amount?: string
  use_prepayment_amount?: string
  remark?: string
}

/** 采购订单查询参数 */
export interface PurchaseOrderQueryParams {
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}

/** 采购订单搜索参数 */
export interface PurchaseOrderSearchParams {
  search_field: string
  search_value: string
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}

/** 审核预览单项（后端批量返回中的每项） */
export interface AuditPreviewItem {
  purchase_order_id: string
  purchase_order_no: string
  supplier_id: string
  supplier_name: string
  settlement_method: string
  has_gift_overflow: boolean
  gift_overflow_amount: string
  requested_gift_amount: string
  actual_gift_amount: string
  has_prepayment_overflow: boolean
  prepayment_overflow_amount: string
  requested_prepayment_amount: string
  actual_prepayment_amount: string
}

/** 审核预览结果（后端返回 items 数组） */
export interface AuditPreviewResult {
  items: AuditPreviewItem[]
}

/** 审核预览聚合结果（前端汇总后用于 Dialog 展示） */
export interface AuditPreviewAggregated {
  has_gift_overflow: boolean
  gift_overflow_amount: string
  requested_gift_amount: string
  actual_gift_amount: string
  has_prepayment_overflow: boolean
  prepayment_overflow_amount: string
  requested_prepayment_amount: string
  actual_prepayment_amount: string
}

// --- 接口18：新增采购订单主单（支持上传图片和附件） ---
export function createPurchaseOrder(data: PurchaseOrderCreatePayload, files?: { images?: File[]; attachments?: File[] }): Promise<ApiResponse<PurchaseOrderFullDetail>> {
  const fd = toMultipart(data as unknown as Record<string, unknown>)
  if (files?.images) files.images.forEach(f => fd.append('images', f))
  if (files?.attachments) files.attachments.forEach(f => fd.append('attachments', f))
  return post<PurchaseOrderFullDetail>('/api/v1/tenant-purchase-orders/create', fd)
}

// --- 接口19：新增采购订单明细行 ---
export function addPurchaseOrderItems(purchaseOrderId: string, items: PurchaseOrderLineItem[]): Promise<ApiResponse<{ created_count: number; purchase_order_item_ids: string[] }>> {
  const payload = { purchase_order_id: purchaseOrderId, items: JSON.stringify(items) }
  return post<{ created_count: number; purchase_order_item_ids: string[] }>('/api/v1/tenant-purchase-orders/items/create', toFormData(payload))
}

// --- 接口20：修改采购订单主单（可追加图片和附件） ---
export function updatePurchaseOrder(data: PurchaseOrderUpdatePayload, files?: { images?: File[]; attachments?: File[] }): Promise<ApiResponse<{ purchase_order_id: string; new_images?: string[]; new_attachments?: string[] }>> {
  const fd = toMultipart(data as unknown as Record<string, unknown>)
  if (files?.images) files.images.forEach(f => fd.append('images', f))
  if (files?.attachments) files.attachments.forEach(f => fd.append('attachments', f))
  return post<{ purchase_order_id: string; new_images?: string[]; new_attachments?: string[] }>('/api/v1/tenant-purchase-orders/update', fd)
}

// --- 接口21：修改采购订单明细行 ---
export function updatePurchaseOrderItems(purchaseOrderId: string, items: PurchaseOrderLineItem[]): Promise<ApiResponse<{ updated_count: number; purchase_order_item_ids: string[] }>> {
  const payload = { purchase_order_id: purchaseOrderId, items: JSON.stringify(items) }
  return post<{ updated_count: number; purchase_order_item_ids: string[] }>('/api/v1/tenant-purchase-orders/items/update', toFormData(payload))
}

// --- 接口22：删除采购订单 ---
export function deletePurchaseOrder(purchaseOrderId: string): Promise<ApiResponse<{ purchase_order_id: string }>> {
  return post<{ purchase_order_id: string }>('/api/v1/tenant-purchase-orders/delete', toFormData({ purchase_order_id: purchaseOrderId }))
}

// --- 接口23：删除采购订单明细行（后端为单条删除，参数 purchase_order_item_id） ---
export function deletePurchaseOrderItem(purchaseOrderItemId: string): Promise<ApiResponse<{ purchase_order_item_id: string }>> {
  return post<{ purchase_order_item_id: string }>('/api/v1/tenant-purchase-orders/items/delete', toFormData({ purchase_order_item_id: purchaseOrderItemId }))
}

// --- 接口24：删除采购订单图片（后端参数为 file_urls） ---
export function deletePurchaseOrderImages(purchaseOrderId: string, fileUrls: string[]): Promise<ApiResponse<{ deleted_count: number }>> {
  const payload = { purchase_order_id: purchaseOrderId, file_urls: JSON.stringify(fileUrls) }
  return post<{ deleted_count: number }>('/api/v1/tenant-purchase-orders/images/delete', toFormData(payload))
}

// --- 接口25：删除采购订单附件（后端参数为 file_urls） ---
export function deletePurchaseOrderAttachments(purchaseOrderId: string, fileUrls: string[]): Promise<ApiResponse<{ deleted_count: number }>> {
  const payload = { purchase_order_id: purchaseOrderId, file_urls: JSON.stringify(fileUrls) }
  return post<{ deleted_count: number }>('/api/v1/tenant-purchase-orders/attachments/delete', toFormData(payload))
}

// --- 接口26：采购订单审核/重置待审核；反审核使用独立接口 ---
export function auditPurchaseOrder(purchaseOrderId: string | string[], isAudited: 0 | 1 | 3): Promise<ApiResponse<{ updated_count: number; purchase_order_ids: string[]; is_audited: number }>> {
  const idValue = Array.isArray(purchaseOrderId) ? JSON.stringify(purchaseOrderId) : purchaseOrderId
  const payload = { purchase_order_id: idValue, is_audited: String(isAudited) }
  return post<{ updated_count: number; purchase_order_ids: string[]; is_audited: number }>('/api/v1/tenant-purchase-orders/audit', toFormData(payload))
}

// 仅审核通过且符合资金、采购状态校验的订单可反审核；后端支持单笔和批量。
export function unauditPurchaseOrder(purchaseOrderId: string | string[]): Promise<ApiResponse<{ updated_count: number; purchase_order_ids: string[]; is_audited: number }>> {
  const idValue = Array.isArray(purchaseOrderId) ? JSON.stringify(purchaseOrderId) : purchaseOrderId
  return post<{ updated_count: number; purchase_order_ids: string[]; is_audited: number }>('/api/v1/tenant-purchase-orders/unaudit', toFormData({ purchase_order_id: idValue }))
}

// --- 接口27：采购订单审核预览（预检赠送/预付款溢出） ---
export function previewPurchaseOrderAudit(purchaseOrderIds: string[]): Promise<ApiResponse<AuditPreviewResult>> {
  return get<AuditPreviewResult>('/api/v1/tenant-purchase-orders/audit/preview', {
    purchase_order_ids: JSON.stringify(purchaseOrderIds)
  })
}

// --- 接口28：更新采购订单采购状态（purchase_status 0→1，标记已采购） ---
// 后端 purchase_order_id 支持单字符串或 JSON 数组字符串；批量时传 JSON 数组。
export function updatePurchaseOrderStatus(purchaseOrderId: string | string[]): Promise<ApiResponse<{ purchase_order_id: string; order_no: string; purchase_status: number; purchase_status_name: string }>> {
  const idValue = Array.isArray(purchaseOrderId) ? JSON.stringify(purchaseOrderId) : purchaseOrderId
  return post<{ purchase_order_id: string; order_no: string; purchase_status: number; purchase_status_name: string }>('/api/v1/tenant-purchase-orders/purchase-status/update', toFormData({ purchase_order_id: idValue }))
}

// --- 接口29：查询采购订单列表 ---
export function getPurchaseOrderList(params: PurchaseOrderQueryParams, config?: RequestConfig): Promise<ApiResponse<PurchaseOrderListResponse>> {
  return get<PurchaseOrderListResponse>('/api/v1/tenant-purchase-orders/list', params as unknown as Record<string, unknown>, config)
}

// --- 接口30：查询采购订单详情（后端返回裸对象） ---
export function getPurchaseOrderDetail(purchaseOrderId: string, config?: RequestConfig): Promise<ApiResponse<PurchaseOrderDetailResponse>> {
  return get<PurchaseOrderDetailResponse>('/api/v1/tenant-purchase-orders/detail', { purchase_order_id: purchaseOrderId }, config)
}

// --- 接口31：搜索采购订单 ---
export function searchPurchaseOrders(params: PurchaseOrderSearchParams, config?: RequestConfig): Promise<ApiResponse<PurchaseOrderListResponse>> {
  return get<PurchaseOrderListResponse>('/api/v1/tenant-purchase-orders/search', params as unknown as Record<string, unknown>, config)
}

// --- 采购明细单 PDF 下载（返回二进制流，交给 utils/download.ts 保存） ---
// silent：拦截器无法解析 Blob 错误体，改由 downloadPdf 解析并提示后端原文案
// 选项：hide_fields / hide_sections 为可选重复键列表（PDF-EXPORT-20261124114618 批次），
//       不传隐藏参数则保留全部内容；方向默认 auto，数组序列化仅在本请求局部生效。
export function printPurchaseOrderPdf(purchaseOrderId: string, options?: PdfRequestOptions): Promise<Blob> {
  return requestDocumentPdf('/api/v1/tenant-purchase-orders/print/pdf', 'purchase_order_id', purchaseOrderId, options)
}

// ==================== 采购入库单（接口32-46） ====================
// 说明（已对照接口文档）：
//   - 列表/搜索返回 key 为 purchase_receipts（复数）
//   - 详情返回裸对象（data 直接是主单），无 wrapper key
//   - 创建时 items 为 JSON 数组字符串，每条含 purchase_order_item_id/in_stock_qty/remark
//   - 删除图片参数为 image_urls，删除附件参数为 attachment_urls（与订单不同）
//   - 更新入库状态单独调用接口40（warehouse/status/update）

/** 采购入库单列表项 */
export interface PurchaseReceiptListItem {
  purchase_receipt_id: string
  receipt_no: string
  supplier_id: string
  supplier_name: string
  total_amount: string
  warehouse_status: number          // 0=待入库，1=已发送仓库，2=仓库退回，3=入库完成
  remark?: string | null
  created_at?: string
  created_by?: string
  created_by_name?: string
}

/** 采购入库单明细行 */
export interface PurchaseReceiptLineItem {
  purchase_receipt_item_id?: string
  item_id?: string
  purchase_receipt_id?: string
  purchase_order_item_id: string    // 关联采购订单明细ID（创建时必填）
  purchase_order_no?: string        // 关联采购订单编号
  in_stock_qty: number | string     // 入库数量（创建时必填）
  product_id?: string
  product_code?: string
  product_name?: string
  category_id?: string
  category_name?: string
  specification?: string | null
  color?: string | null
  unit_id?: string
  unit_name?: string
  purchase_price?: string           // 采购单价
  unit_price?: string               // 单价（旧字段，兼容）
  qty?: number | string             // 明细行数量（更新时用）
  remark?: string | null
}

/** 采购入库单完整详情 */
export interface PurchaseReceiptFullDetail extends PurchaseReceiptListItem {
  items: PurchaseReceiptLineItem[]
  images?: Array<{ file_ref_id?: string; file_id?: string; file_name?: string; file_url?: string; sort_no?: number }>
  attachments?: Array<{ file_ref_id?: string; file_id?: string; file_name?: string; file_url?: string; file_size?: number; sort_no?: number }>
}

/** 采购入库单列表响应（key 为 purchase_receipts 复数） */
export interface PurchaseReceiptListResponse {
  total: number
  page?: number
  page_size?: number
  purchase_receipts: PurchaseReceiptListItem[]
}

/** 采购入库单详情响应（后端返回裸对象，无 wrapper key） */
export interface PurchaseReceiptDetailResponse extends PurchaseReceiptFullDetail {}

/** 待收货采购明细行（接口46/47 返回，字段按后端实际返回体逐一核对，与文档示例差异较大） */
export interface PendingReceiptItem {
  purchase_order_item_id?: string    // 关联采购订单明细ID（创建入库单 items 必填；后端待补，补齐后此字段才有值）
  purchase_order_no: string          // 采购订单编号（文档示例为 order_no，实际为 purchase_order_no）
  product_id: string
  product_code: string
  product_name: string
  category_id?: string
  category_name?: string
  specification?: string | null
  color?: string | null
  unit_id?: string | null
  unit_name?: string
  purchase_price?: string
  last_purchase_price?: string | null
  qty: string | number               // 订单数量（文档示例为 ordered_qty，实际为 qty）
  amount?: string
  pending_receipt_qty?: string | number  // 待入库数量
  received_qty: string | number          // 已入库数量
  pending_return_qty?: string | number   // 待退货数量
  returned_qty?: string | number         // 已退货数量
  exception_qty?: string | number        // 异常数量
  available_qty: string | number         // 可入库数量（= qty - 已入库 - 各种占用；文档示例为 pending_qty）
  remark?: string | null
}

/** 待收货明细列表响应 */
export interface PendingReceiptListResponse {
  total: number
  items: PendingReceiptItem[]
}

/** 入库单查询参数 */
export interface PurchaseReceiptQueryParams {
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}

/** 入库单搜索参数 */
export interface PurchaseReceiptSearchParams {
  search_field: string
  search_value: string
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}

// --- 接口32：新增采购入库单（multipart/form-data，items 为 JSON 字符串） ---
export function createPurchaseInbound(
  data: { supplier_id: string; items: string; remark?: string },
  files?: { images?: File[]; attachments?: File[] }
): Promise<ApiResponse<PurchaseReceiptFullDetail>> {
  const fd = toMultipart(data as unknown as Record<string, unknown>)
  if (files?.images) files.images.forEach(f => fd.append('images', f))
  if (files?.attachments) files.attachments.forEach(f => fd.append('attachments', f))
  return post<PurchaseReceiptFullDetail>('/api/v1/tenant-purchase-receipts/create', fd)
}

// --- 接口33：修改采购入库单主单 ---
export function updatePurchaseInbound(
  id: string,
  data: { supplier_id?: string; remark?: string },
  files?: { images?: File[]; attachments?: File[] }
): Promise<ApiResponse<{ purchase_receipt_id: string; receipt_no: string }>> {
  const fd = toMultipart({ ...data, purchase_receipt_id: id } as unknown as Record<string, unknown>)
  if (files?.images) files.images.forEach(f => fd.append('images', f))
  if (files?.attachments) files.attachments.forEach(f => fd.append('attachments', f))
  return post<{ purchase_receipt_id: string; receipt_no: string }>('/api/v1/tenant-purchase-receipts/update', fd)
}

// --- 接口34：删除采购入库单 ---
export function deletePurchaseInbound(id: string): Promise<ApiResponse<{ purchase_receipt_id: string }>> {
  return post<{ purchase_receipt_id: string }>('/api/v1/tenant-purchase-receipts/delete', toFormData({ purchase_receipt_id: id }))
}

// --- 接口35：新增采购入库单明细行 ---
export function addPurchaseInboundItems(
  purchaseReceiptId: string,
  items: Array<{ purchase_order_item_id: string; in_stock_qty: number | string; remark?: string }>
): Promise<ApiResponse<{ created_count: number; purchase_receipt_item_ids: string[] }>> {
  const payload = { purchase_receipt_id: purchaseReceiptId, items: JSON.stringify(items) }
  return post<{ created_count: number; purchase_receipt_item_ids: string[] }>('/api/v1/tenant-purchase-receipts/items/create', toFormData(payload))
}

// --- 接口36：修改采购入库单明细行 ---
export function updatePurchaseInboundItems(
  purchaseReceiptId: string,
  items: Array<{ purchase_receipt_item_id: string; in_stock_qty?: number | string; remark?: string }>
): Promise<ApiResponse<{ updated_count: number; purchase_receipt_item_ids: string[] }>> {
  const payload = { purchase_receipt_id: purchaseReceiptId, items: JSON.stringify(items) }
  return post<{ updated_count: number; purchase_receipt_item_ids: string[] }>('/api/v1/tenant-purchase-receipts/items/update', toFormData(payload))
}

// --- 接口37：删除采购入库单明细行（支持批量，item_ids 为 JSON 数组字符串） ---
export function deletePurchaseInboundItems(purchaseReceiptItemId: string): Promise<ApiResponse<{ deleted_count: number }>> {
  return post('/api/v1/tenant-purchase-receipts/items/delete', toFormData({ purchase_receipt_item_id: purchaseReceiptItemId }))
}
export function deletePurchaseInboundImages(purchaseReceiptId: string, urls: string[]): Promise<ApiResponse<{ deleted_count: number }>> {
  return post('/api/v1/tenant-purchase-receipts/images/delete', toFormData({ purchase_receipt_id: purchaseReceiptId, file_urls: JSON.stringify(urls) }))
}
export function deletePurchaseInboundAttachments(purchaseReceiptId: string, urls: string[]): Promise<ApiResponse<{ deleted_count: number }>> {
  return post('/api/v1/tenant-purchase-receipts/attachments/delete', toFormData({ purchase_receipt_id: purchaseReceiptId, file_urls: JSON.stringify(urls) }))
}

// --- 接口40：采购入库单发送仓库（批量，仅 warehouse_status=1） ---
// 后端 Schema：purchase_receipt_ids（JSON 数组字符串，必填）+ warehouse_status（仅支持 1）
export function updatePurchaseInboundWarehouseStatus(
  purchaseReceiptIds: string[],
  warehouseStatus: 1
): Promise<ApiResponse<{ updated_count: number; purchase_receipt_ids: string[]; warehouse_status: number }>> {
  const payload = {
    purchase_receipt_ids: JSON.stringify(purchaseReceiptIds),
    warehouse_status: String(warehouseStatus)
  }
  return post<{ updated_count: number; purchase_receipt_ids: string[]; warehouse_status: number }>('/api/v1/tenant-purchase-receipts/warehouse/status/update', toFormData(payload))
}

// --- 接口41：查询采购入库单列表 ---
export function getPurchaseInboundList(params: PurchaseReceiptQueryParams, config?: RequestConfig): Promise<ApiResponse<PurchaseReceiptListResponse>> {
  return get<PurchaseReceiptListResponse>('/api/v1/tenant-purchase-receipts/list', params as unknown as Record<string, unknown>, config)
}

// --- 接口42：查询采购入库单详情（返回裸对象，无 wrapper key） ---
export function getPurchaseInboundDetail(id: string): Promise<ApiResponse<PurchaseReceiptDetailResponse>> {
  return get<PurchaseReceiptDetailResponse>('/api/v1/tenant-purchase-receipts/detail', { purchase_receipt_id: id })
}

// --- 接口43：搜索采购入库单 ---
export function searchPurchaseInbound(params: PurchaseReceiptSearchParams, config?: RequestConfig): Promise<ApiResponse<PurchaseReceiptListResponse>> {
  return get<PurchaseReceiptListResponse>('/api/v1/tenant-purchase-receipts/search', params as unknown as Record<string, unknown>, config)
}

// --- 接口44：查询采购入库单明细行列表 ---
export function getPurchaseInboundItemList(params: {
  purchase_receipt_id?: string
  purchase_order_id?: string
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}, config?: RequestConfig): Promise<ApiResponse<{ total: number; items: PurchaseReceiptLineItem[] }>> {
  return get<{ total: number; items: PurchaseReceiptLineItem[] }>('/api/v1/tenant-purchase-receipts/items/list', params as unknown as Record<string, unknown>, config)
}

// --- 接口45：搜索采购入库单明细行 ---
export function searchPurchaseInboundItems(params: PurchaseReceiptSearchParams, config?: RequestConfig): Promise<ApiResponse<{ total: number; items: PurchaseReceiptLineItem[] }>> {
  return get<{ total: number; items: PurchaseReceiptLineItem[] }>('/api/v1/tenant-purchase-receipts/items/search', params as unknown as Record<string, unknown>, config)
}

// --- 接口46：查询待收货采购明细列表（创建入库单时选择明细使用） ---
export function getPendingReceiptItemList(params: {
  supplier_id: string
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}): Promise<ApiResponse<PendingReceiptListResponse>> {
  return get<PendingReceiptListResponse>('/api/v1/tenant-suppliers/purchase-items/pending-receipt/list', params as unknown as Record<string, unknown>)
}

// --- 接口47：搜索待收货采购明细 ---
export function searchPendingReceiptItems(params: {
  supplier_id: string
  search_field: string
  search_value: string
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}): Promise<ApiResponse<PendingReceiptListResponse>> {
  return get<PendingReceiptListResponse>('/api/v1/tenant-suppliers/purchase-items/pending-receipt/search', params as unknown as Record<string, unknown>)
}

// ==================== 采购退货单（接口48-63） ====================
// 说明（已对照接口文档）：
//   - 列表/搜索返回 key 为 purchase_returns（复数）
//   - 详情返回裸对象（data 直接是主单，无 wrapper key，与订单/入库单不同）
//   - 创建时 items 为 JSON 数组字符串，每条含 purchase_order_item_id/return_price/return_qty/remark
//   - 删除图片/附件参数均为 file_urls（与订单/入库单不同，统一使用 file_urls）
//   - 仓库状态批量更新：purchase_return_ids 为 JSON 数组字符串

/** 采购退货单列表项（接口57/59返回字段） */
export interface PurchaseReturnListItem {
  purchase_return_id: string
  return_no: string
  supplier_id: string
  supplier_name: string
  purchase_order_id?: string | null
  purchase_order_no?: string | null
  audit_status?: number               // 0=待审核 1=审核通过 2=已反审核 3=审核失败
  warehouse_status: number           // 0=待出库，1=已出库
  warehouse_status_name?: string
  send_by?: string
  send_by_name?: string
  send_at?: string
  payment_method: string             // 退货方式显示名
  payment_method_value?: string      // 退货方式枚举标准值
  return_address: string
  return_amount: string
  refund_prepayment_amount?: string    // 应退预存款总额
  refund_gift_amount?: string          // 应退赠送总额
  remaining_refundable_total?: string  // 待退金额，仅审核通过后有效
  /** 是否已被重新创建（0/1）；1 时不允许再次重置创建 */
  is_recreated?: number
  recreated_target_doc_id?: string | null
  created_at?: string
  created_by?: string
  created_by_name?: string
}

/** 冲减入库明细项（提交用） */
export interface ReceiptItemDeduction {
  purchase_receipt_item_id: string
  deduction_qty: string | number
}

/** 采购退货单明细行（接口48响应/接口55请求字段） */
export interface PurchaseReturnLineItem {
  purchase_return_item_id?: string
  purchase_return_id?: string
  purchase_order_item_id: string     // 关联采购订单明细ID（创建时必填）
  purchase_order_item_no?: string
  purchase_order_no?: string
  product_id?: string
  product_code?: string
  product_name?: string
  category_name?: string
  unit_name?: string
  return_price: number | string      // 退货单价（创建时必填，>0）
  return_qty: number | string        // 退货数量（创建时必填，>0）
  return_amount?: string
  returned_qty?: number | string     // 该明细累计已退货数量
  planned_return_qty?: number | string        // 计划退货数量
  deducted_receipt_qty?: number | string      // 冲减入库数量
  warehouse_out_qty?: number | string         // 需仓库出库数量（return_qty - deducted_receipt_qty）
  actual_return_qty?: number | string         // 实际已退货数量
  remark?: string | null
  receipt_item_deductions?: ReceiptItemDeduction[]
  deducted_receipt_items?: ReceiptItemDeduction[]
}

/** 采购退货单完整详情（接口58返回，data 直接是主单，无 wrapper key） */
export interface PurchaseReturnFullDetail extends PurchaseReturnListItem {
  remark?: string | null
  /** 是否有采购记录：1=关联采购订单，0=无采购记录（明细按 product_id 直接选产品，不可切换） */
  has_purchase_record?: number | string
  // 已退资源累计（2026-09-05 退货退款资源管理改造）：替代原 is_refund_prepayment / is_refund_gift_amount 标识位
  refunded_prepayment_amount?: string
  refunded_gift_amount?: string
  /** 本单应退赠送金额 */
  return_gift_amount?: string
  items: PurchaseReturnLineItem[]
  images?: Array<{
    file_ref_id: string
    file_id: string
    file_name: string
    file_url: string
    sort_no: number
  }>
  attachments?: Array<{
    file_ref_id: string
    file_id: string
    file_name: string
    file_url: string
    file_size?: number
    sort_no: number
  }>
}

/** 采购退货单列表响应（key 为 purchase_returns 复数） */
export interface PurchaseReturnListResponse {
  total: number
  page?: number
  page_size?: number
  purchase_returns: PurchaseReturnListItem[]
}

/** 待退货采购明细行（创建退货单时选择用） */
export interface PendingReturnItem {
  item_id: string                    // 即 purchase_order_item_id
  order_no: string
  product_id?: string
  product_code?: string
  product_name: string
  category_name?: string
  unit_name?: string
  specification?: string
  color?: string
  qty: number | string               // 订单数量
  received_qty: number | string      // 已入库数量
  returned_qty: number | string      // 已退货数量
  pending_return_qty: number | string // 待退货数量（可退上限）
  purchase_price?: string
}

/** 退货单查询参数 */
export interface PurchaseReturnQueryParams {
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}

/** 退货单搜索参数 */
export interface PurchaseReturnSearchParams {
  search_field: string
  search_value: string
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}

// --- 接口48：新增采购退货单（multipart/form-data，items 为 JSON 字符串） ---
export function createPurchaseReturn(
  data: {
    supplier_id: string
    payment_method: string
    return_address: string
    items: string
    /** 关联采购订单主单ID；has_purchase_record=0（无采购记录）时禁止传入 */
    purchase_order_id?: string
    /** 是否有采购记录：'0'/'false'/'no' = 无采购记录（明细直接传 product_id），默认有 */
    has_purchase_record?: string
    remark?: string
    // 说明：退款分量（is_refund_prepayment/refund_prepayment_amount/is_refund_gift_amount/refund_gift_amount）
    // 已由后端摘除（2026-09-05 退货退款资源管理改造），传入会被忽略。
    /** 来源采购退货单ID（可选）：重置创建时传入，仅允许审核状态 2/3 且未被重新创建过的单据 */
    source_purchase_return_id?: string
  },
  files?: { images?: File[]; attachments?: File[] }
): Promise<ApiResponse<PurchaseReturnFullDetail>> {
  const fd = toMultipart(data as unknown as Record<string, unknown>)
  if (files?.images) files.images.forEach(f => fd.append('images', f))
  if (files?.attachments) files.attachments.forEach(f => fd.append('attachments', f))
  return post<PurchaseReturnFullDetail>('/api/v1/tenant-purchase-returns/create', fd)
}

// --- 接口49：修改采购退货单主单（可追加图片和附件） ---
export function updatePurchaseReturn(
  id: string,
  data: {
    supplier_id?: string
    /** 退货方式：后端更新接口已删除该参数（创建后不可变更），回传会被忽略 */
    payment_method?: string
    return_address?: string
    remark?: string
    // 退款分量已由后端摘除（2026-09-05 改造），传入会被忽略
  },
  files?: { images?: File[]; attachments?: File[] }
): Promise<ApiResponse<{ purchase_return_id: string; new_images?: any[]; new_attachments?: any[] }>> {
  const fd = toMultipart({ ...data, purchase_return_id: id } as unknown as Record<string, unknown>)
  if (files?.images) files.images.forEach(f => fd.append('images', f))
  if (files?.attachments) files.attachments.forEach(f => fd.append('attachments', f))
  return post<{ purchase_return_id: string; new_images?: any[]; new_attachments?: any[] }>('/api/v1/tenant-purchase-returns/update', fd)
}

// --- 接口50：删除采购退货单 ---
export function deletePurchaseReturn(id: string): Promise<ApiResponse<{ purchase_return_id: string; deleted_items: number }>> {
  return post<{ purchase_return_id: string; deleted_items: number }>('/api/v1/tenant-purchase-returns/delete', toFormData({ purchase_return_id: id }))
}

// --- 接口51：删除采购退货单图片（参数为 file_urls，与订单/入库单不同） ---
export function deletePurchaseReturnImages(
  purchaseReturnId: string,
  fileUrls: string[]
): Promise<ApiResponse<{ deleted_count: number }>> {
  const payload = { purchase_return_id: purchaseReturnId, file_urls: JSON.stringify(fileUrls) }
  return post<{ deleted_count: number }>('/api/v1/tenant-purchase-returns/images/delete', toFormData(payload))
}

// --- 接口52：删除采购退货单附件（参数同样为 file_urls） ---
export function deletePurchaseReturnAttachments(
  purchaseReturnId: string,
  fileUrls: string[]
): Promise<ApiResponse<{ deleted_count: number }>> {
  const payload = { purchase_return_id: purchaseReturnId, file_urls: JSON.stringify(fileUrls) }
  return post<{ deleted_count: number }>('/api/v1/tenant-purchase-returns/attachments/delete', toFormData(payload))
}

// --- 接口53：批量更新采购退货单仓库状态（warehouse_status=1 触发出库） ---
export function updatePurchaseReturnWarehouseStatus(
  purchaseReturnIds: string[],
  warehouseStatus: 0 | 1
): Promise<ApiResponse<{ updated_count: number; purchase_return_ids: string[]; warehouse_status: number }>> {
  const payload = {
    purchase_return_ids: JSON.stringify(purchaseReturnIds),
    warehouse_status: String(warehouseStatus)
  }
  return post<{ updated_count: number; purchase_return_ids: string[]; warehouse_status: number }>('/api/v1/tenant-purchase-returns/warehouse/status/update', toFormData(payload))
}

// --- 接口54：新增采购退货单明细行 ---
export function addPurchaseReturnItems(
  purchaseReturnId: string,
  items: Array<{
    /** 有采购记录时必传；无采购记录（has_purchase_record=0）时不传，改传 product_id */
    purchase_order_item_id?: string
    /** 无采购记录时必传（产品ID），与 purchase_order_item_id 二选一 */
    product_id?: string
    return_price: number | string
    return_qty: number | string
    remark?: string
    receipt_item_deductions?: ReceiptItemDeduction[]
  }>
): Promise<ApiResponse<{ purchase_return_id: string; purchase_return_item_ids: string[] }>> {
  const payload = { purchase_return_id: purchaseReturnId, items: JSON.stringify(items) }
  return post<{ purchase_return_id: string; purchase_return_item_ids: string[] }>('/api/v1/tenant-purchase-returns/items/create', toFormData(payload))
}

// --- 接口55：修改采购退货单明细行 ---
export function updatePurchaseReturnItems(
  purchaseReturnId: string,
  items: Array<{ purchase_return_item_id: string; return_price?: number | string; return_qty?: number | string; remark?: string }>
): Promise<ApiResponse<{ purchase_return_id: string; updated_item_ids: string[] }>> {
  const payload = { purchase_return_id: purchaseReturnId, items: JSON.stringify(items) }
  return post<{ purchase_return_id: string; updated_item_ids: string[] }>('/api/v1/tenant-purchase-returns/items/update', toFormData(payload))
}

// --- 接口56：删除采购退货单明细行（单条） ---
export function deletePurchaseReturnItem(
  purchaseReturnItemId: string
): Promise<ApiResponse<{ purchase_return_item_id: string }>> {
  return post<{ purchase_return_item_id: string }>('/api/v1/tenant-purchase-returns/items/delete', toFormData({ purchase_return_item_id: purchaseReturnItemId }))
}

// --- 接口57：查询采购退货单列表 ---
export function getPurchaseReturnList(params: PurchaseReturnQueryParams, config?: RequestConfig): Promise<ApiResponse<PurchaseReturnListResponse>> {
  return get<PurchaseReturnListResponse>('/api/v1/tenant-purchase-returns/list', params as unknown as Record<string, unknown>, config)
}

// --- 接口58：查询采购退货单详情（返回裸对象，无 wrapper key） ---
export function getPurchaseReturnDetail(id: string): Promise<ApiResponse<PurchaseReturnFullDetail>> {
  return get<PurchaseReturnFullDetail>('/api/v1/tenant-purchase-returns/detail', { purchase_return_id: id })
}

// --- 接口59：搜索采购退货单 ---
export function searchPurchaseReturn(params: PurchaseReturnSearchParams, config?: RequestConfig): Promise<ApiResponse<PurchaseReturnListResponse>> {
  return get<PurchaseReturnListResponse>('/api/v1/tenant-purchase-returns/search', params as unknown as Record<string, unknown>, config)
}

// --- 接口60：查询采购退货单明细列表 ---
export function getPurchaseReturnItemList(params: {
  purchase_return_id?: string
  purchase_order_id?: string
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}): Promise<ApiResponse<{ total: number; items: PurchaseReturnLineItem[] }>> {
  return get<{ total: number; items: PurchaseReturnLineItem[] }>('/api/v1/tenant-purchase-returns/items/list', params as unknown as Record<string, unknown>)
}

// --- 接口61：搜索采购退货单明细 ---
export function searchPurchaseReturnItems(params: PurchaseReturnSearchParams): Promise<ApiResponse<{ total: number; items: PurchaseReturnLineItem[] }>> {
  return get<{ total: number; items: PurchaseReturnLineItem[] }>('/api/v1/tenant-purchase-returns/items/search', params as unknown as Record<string, unknown>)
}

// --- 接口63：采购退货单仓库退回（将已发送仓库的退货单退回，创建异常单） ---
// 后端 Schema：purchase_return_id + items(JSON) + remaining_qty_handle_mode(必填,1=结束后释放/0=结束后入库) + return_remark?
export function warehouseReturnPurchaseReturn(
  purchaseReturnId: string,
  items: Array<{ purchase_return_item_id: string; return_qty: number | string; remark?: string }>,
  remainingQtyHandleMode: 0 | 1,
  returnRemark?: string
): Promise<ApiResponse<any>> {
  const payload: Record<string, unknown> = {
    purchase_return_id: purchaseReturnId,
    items: JSON.stringify(items),
    remaining_qty_handle_mode: String(remainingQtyHandleMode)
  }
  if (returnRemark) payload.return_remark = returnRemark
  return post<any>('/api/v1/tenant-purchase-returns/warehouse/return', toFormData(payload))
}

// --- 采购退货单审核（四态：0=重置待审核 1=审核通过 2=反审核 3=审核失败） ---
// 后端参数为 audit_status（注意与采购订单审核的 is_audited 命名不同），支持单个 ID 或 JSON 数组批量
// 状态流转：0→1/3；1→2；2→0；3→0，非法流转后端返回 400；审核通过触发退货金额联动采购订单待付/待退
export function auditPurchaseReturn(
  purchaseReturnIds: string | string[],
  auditStatus: 1 | 3
): Promise<ApiResponse<{ updated_count: number; purchase_return_ids: string[]; audit_status: number }>> {
  const idValue = Array.isArray(purchaseReturnIds) ? JSON.stringify(purchaseReturnIds) : purchaseReturnIds
  const payload = { purchase_return_id: idValue, audit_status: String(auditStatus) }
  return post<{ updated_count: number; purchase_return_ids: string[]; audit_status: number }>('/api/v1/tenant-purchase-returns/audit', toFormData(payload))
}

// --- 采购退货单反审核（独立接口）：仅允许审核通过(1)→已反审核(2)，支持批量 ---
export function unauditPurchaseReturn(
  purchaseReturnIds: string | string[]
): Promise<ApiResponse<{ updated_count: number; purchase_return_ids: string[]; audit_status: number }>> {
  const idValue = Array.isArray(purchaseReturnIds) ? JSON.stringify(purchaseReturnIds) : purchaseReturnIds
  return post<{ updated_count: number; purchase_return_ids: string[]; audit_status: number }>('/api/v1/tenant-purchase-returns/unaudit', toFormData({ purchase_return_id: idValue }))
}

// ==================== 仓库退回 / 撤销发送 / 异常单（接口64-69） ====================
// 说明：已对照后端源码 tenant_purchase_management.py 与 Schema platform_management.py

// --- 接口64：采购入库单仓库退回（创建异常单，明细级退回） ---
// 后端 Schema：purchase_receipt_id + items(JSON) + remaining_qty_handle_mode(必填) + return_remark?
export function warehouseReturnPurchaseInbound(
  purchaseReceiptId: string,
  items: Array<{ purchase_receipt_item_id: string; return_qty: number | string; remark?: string }>,
  remainingQtyHandleMode: 0 | 1,
  returnRemark?: string
): Promise<ApiResponse<any>> {
  const payload: Record<string, unknown> = {
    purchase_receipt_id: purchaseReceiptId,
    items: JSON.stringify(items),
    remaining_qty_handle_mode: String(remainingQtyHandleMode)
  }
  if (returnRemark) payload.return_remark = returnRemark
  return post<any>('/api/v1/tenant-purchase-receipts/warehouse/return', toFormData(payload))
}

// --- 接口66：采购入库单撤销发送仓库（批量快捷通道，仓库未操作时 1→0） ---
// 后端 Schema：purchase_receipt_ids（JSON 数组字符串，必填）
export function cancelSendPurchaseInbound(
  purchaseReceiptIds: string[]
): Promise<ApiResponse<{ cancelled_count: number; purchase_receipt_ids: string[]; warehouse_status: number }>> {
  const payload = { purchase_receipt_ids: JSON.stringify(purchaseReceiptIds) }
  return post<{ cancelled_count: number; purchase_receipt_ids: string[]; warehouse_status: number }>('/api/v1/tenant-purchase-receipts/warehouse/cancel-send', toFormData(payload))
}

// --- 接口67：采购退货单撤销发送仓库（批量快捷通道，仓库未操作时 1→0） ---
// 后端 Schema：purchase_return_ids（JSON 数组字符串，必填）
export function cancelSendPurchaseReturn(
  purchaseReturnIds: string[]
): Promise<ApiResponse<{ cancelled_count: number; purchase_return_ids: string[]; warehouse_status: number }>> {
  const payload = { purchase_return_ids: JSON.stringify(purchaseReturnIds) }
  return post<{ cancelled_count: number; purchase_return_ids: string[]; warehouse_status: number }>('/api/v1/tenant-purchase-returns/warehouse/cancel-send', toFormData(payload))
}

// --- 接口68：采购异常明细批量撤回（入库/退货共用，明细级） ---
// 后端 Schema：exception_item_ids（JSON 数组字符串，必填，至少1条）
export function revokePurchaseException(
  exceptionItemIds: string[]
): Promise<ApiResponse<{ succeeded: any[]; failed: any[] }>> {
  const payload = { exception_item_ids: JSON.stringify(exceptionItemIds) }
  return post<{ succeeded: any[]; failed: any[] }>('/api/v1/tenant-purchase-receipts/exception/revoke', toFormData(payload))
}

// --- 接口69：采购入库单异常单查询（按入库明细ID查询其下所有异常单） ---
// 后端 Query：purchase_receipt_item_id（必填）+ page + sort_by + sort_order
export function getPurchaseReceiptException(params: {
  purchase_receipt_item_id: string
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}): Promise<ApiResponse<{ total: number; page: number; page_size: number; exceptions: any[] }>> {
  return get<{ total: number; page: number; page_size: number; exceptions: any[] }>('/api/v1/tenant-purchase-receipts/exception/detail', params as unknown as Record<string, unknown>)
}

// --- 接口70：采购退货单异常单查询（按退货明细ID查询其下所有异常单） ---
// 后端 Query：purchase_return_item_id（必填）+ page + sort_by + sort_order
export function getPurchaseReturnException(params: {
  purchase_return_item_id: string
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}): Promise<ApiResponse<{ total: number; page: number; page_size: number; exceptions: any[] }>> {
  return get<{ total: number; page: number; page_size: number; exceptions: any[] }>('/api/v1/tenant-purchase-returns/exception/detail', params as unknown as Record<string, unknown>)
}

// ==================== 采购退货冲减相关（接口7/8/冲减记录） ====================

/** 接口7：可退采购明细项 */
export interface AvailableOrderItem {
  purchase_order_item_id: string
  purchase_order_id: string
  purchase_order_no: string
  order_date: string | null
  item_no: string
  product_id: string
  product_code: string
  product_name: string
  category_id: string
  category_name: string
  specification: string
  color: string
  unit_id: string
  unit_name: string
  purchase_price: string
  qty: string
  received_qty: string
  returned_qty: string
  pending_receipt_qty: string
  pending_return_qty: string
  exception_qty: string
  remaining: string
  received_available?: string | number // 公式中的已入库可用量，不可用累计 received_qty 替代
  /** 仅退款模式：本行还能退款的毛额上限。 */
  remaining_refund_only_amount?: string
  /** 仅退款模式：所属订单的可退资源与总额，列表接口可能挂在父级订单上。 */
  use_prepayment_amount?: string
  use_gift_amount?: string
  remaining_refundable_balance?: string
  remaining_refundable_prepayment?: string
  remaining_refundable_gift?: string
  remaining_refundable_total?: string
}

/** 接口7响应 */
export interface AvailableOrderItemsResponse {
  total: number
  page: number
  page_size: number
  items: AvailableOrderItem[]
}

/** 接口8：可冲减入库明细项 */
export interface AvailableDeductionReceiptItem {
  purchase_receipt_item_id: string
  purchase_receipt_id: string
  receipt_no: string
  receipt_warehouse_status: number
  formal_receipt_date: string | null
  purchase_order_item_id: string
  purchase_order_no: string
  product_id: string
  product_code: string
  product_name: string
  category_id: string
  category_name: string
  specification: string
  color: string
  unit_id: string
  unit_name: string
  purchase_price: string
  in_stock_qty: string
  planned_in_stock_qty: string
  actual_in_stock_qty: string
  warehouse_task_status: number
  item_warehouse_return_status: number
}

/** 接口8响应 */
export interface AvailableDeductionReceiptItemsResponse {
  total: number
  items: AvailableDeductionReceiptItem[]
}

/** 冲减记录项 */
export interface DeductionRecord {
  deduction_id: string
  purchase_receipt_id: string
  purchase_receipt_item_id: string
  purchase_order_item_id: string
  receipt_no: string
  deduction_qty: string
  receipt_item_status_after: number
  receipt_item_status_after_name: string
  created_by: string | null
  created_by_name: string | null
  created_at: string | null
}

/** 冲减记录响应 */
export interface DeductionRecordsResponse {
  total: number
  page: number
  page_size: number
  records: DeductionRecord[]
}

// --- 接口7：查询供应商下可退货的采购明细 ---
export function getAvailableOrderItems(params: {
  supplier_id: string
  return_type?: string
  return_method: 'RETURN_AND_REFUND' | 'RETURN_ONLY' | 'REFUND_ONLY'
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}): Promise<ApiResponse<AvailableOrderItemsResponse>> {
  return get<AvailableOrderItemsResponse>('/api/v1/tenant-purchase-returns/available-order-items', params as unknown as Record<string, unknown>)
}

// --- 接口7搜索 ---
export function searchAvailableOrderItems(params: {
  supplier_id: string
  return_type?: string
  return_method: 'RETURN_AND_REFUND' | 'RETURN_ONLY' | 'REFUND_ONLY'
  search_field: string
  search_value: string
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}): Promise<ApiResponse<AvailableOrderItemsResponse>> {
  return get<AvailableOrderItemsResponse>('/api/v1/tenant-purchase-returns/available-order-items/search', params as unknown as Record<string, unknown>)
}

// --- 接口8：查询指定采购明细下可冲减的入库明细 ---
export function getAvailableReceiptItemsForDeduction(params: {
  purchase_order_item_id: string
}): Promise<ApiResponse<AvailableDeductionReceiptItemsResponse>> {
  return get<AvailableDeductionReceiptItemsResponse>('/api/v1/tenant-purchase-returns/available-receipt-items-for-deduction', params as unknown as Record<string, unknown>)
}

// --- 接口8搜索 ---
export function searchAvailableReceiptItemsForDeduction(params: {
  purchase_order_item_id: string
  search_field: string
  search_value: string
}): Promise<ApiResponse<AvailableDeductionReceiptItemsResponse>> {
  return get<AvailableDeductionReceiptItemsResponse>('/api/v1/tenant-purchase-returns/available-receipt-items-for-deduction/search', params as unknown as Record<string, unknown>)
}

// --- 冲减记录查询 ---
export function getPurchaseReturnItemDeductionRecords(params: {
  purchase_return_item_id: string
  page?: number
  page_size?: number
}): Promise<ApiResponse<DeductionRecordsResponse>> {
  return get<DeductionRecordsResponse>('/api/v1/tenant-purchase-returns/items/deduction-records', params as unknown as Record<string, unknown>)
}

// ==================== 采购对账单（接口66-72） ====================

/** 对账单中的采购订单明细 */
export interface ReconciliationOrderDetail {
  purchase_order_id: string
  order_no: string
  payable_amount: string
  paid_amount: string
}

/** 对账单中的退货单明细 */
export interface ReconciliationReturnDetail {
  purchase_return_id: string
  return_no: string
  return_amount: string
}

/** 采购对账单项（列表和详情返回结构一致） */
export interface PurchaseReconciliationItem {
  reconciliation_id: string
  reconciliation_no: string
  supplier_id: string
  supplier_name: string
  reconciliation_date: string
  reconciliation_month: string
  discount_rate: string
  deduction_amount: string
  reconciliation_amount: string
  discount_amount: string
  receivable_amount: string
  purchase_orders: ReconciliationOrderDetail[]
  purchase_returns: ReconciliationReturnDetail[]
  remark?: string | null
  audit_status?: number
  created_at?: string | null
  created_by?: string | null
  created_by_name?: string | null
  updated_at?: string | null
  updated_by?: string | null
  updated_by_name?: string | null
}

/** 采购对账单列表响应 */
export interface PurchaseReconciliationListResponse {
  total: number
  page: number
  page_size: number
  items: PurchaseReconciliationItem[]
}

/** 接口66：新增采购对账单 */
export function createPurchaseReconciliation(data: {
  supplier_id: string
  reconciliation_date: string
  purchase_order_ids: string[]
  discount_rate?: number | string
  deduction_amount?: number | string
  remark?: string
  purchase_return_ids?: string[]
}): Promise<ApiResponse<PurchaseReconciliationItem>> {
  const payload: Record<string, unknown> = {
    supplier_id: data.supplier_id,
    reconciliation_date: data.reconciliation_date,
    purchase_order_ids: JSON.stringify(data.purchase_order_ids),
  }
  if (data.discount_rate !== undefined) payload.discount_rate = String(data.discount_rate)
  if (data.deduction_amount !== undefined) payload.deduction_amount = String(data.deduction_amount)
  if (data.remark) payload.remark = data.remark
  if (data.purchase_return_ids && data.purchase_return_ids.length > 0) {
    payload.purchase_return_ids = JSON.stringify(data.purchase_return_ids)
  }
  return post<PurchaseReconciliationItem>('/api/v1/tenant-reconciliation/create', toFormData(payload))
}

/** 接口67：采购对账单列表查询（GET） */
export function getPurchaseReconciliationList(params?: {
  supplier_id?: string
  reconciliation_month?: string
  page?: number
  page_size?: number
}): Promise<ApiResponse<PurchaseReconciliationListResponse>> {
  return get<PurchaseReconciliationListResponse>('/api/v1/tenant-reconciliation/list', params as unknown as Record<string, unknown>)
}

/** 接口68：采购对账单详情查询（GET） */
export function getPurchaseReconciliationDetail(reconciliation_id: string): Promise<ApiResponse<PurchaseReconciliationItem>> {
  return get<PurchaseReconciliationItem>('/api/v1/tenant-reconciliation/detail', { reconciliation_id })
}

/** 采购对账单审核、审核失败或重置；反审核使用独立接口。 */
export function auditPurchaseReconciliation(reconciliation_id: string, audit_status: 0 | 1 | 3): Promise<ApiResponse<unknown>> {
  return post('/api/v1/tenant-reconciliation/audit', toFormData({ reconciliation_id, audit_status: String(audit_status) }))
}

export function unauditPurchaseReconciliation(reconciliation_id: string): Promise<ApiResponse<unknown>> {
  return post('/api/v1/tenant-reconciliation/unaudit', toFormData({ reconciliation_id }))
}

/** 接口69：对账单新增采购明细 */
export function addReconciliationPurchaseOrders(reconciliation_id: string, purchase_order_ids: string[]): Promise<ApiResponse<PurchaseReconciliationItem>> {
  return post<PurchaseReconciliationItem>('/api/v1/tenant-reconciliation/add-purchase-orders', toFormData({
    reconciliation_id,
    purchase_order_ids: JSON.stringify(purchase_order_ids)
  }))
}

/** 接口70：对账单新增退货明细 */
export function addReconciliationPurchaseReturns(reconciliation_id: string, purchase_return_ids: string[]): Promise<ApiResponse<PurchaseReconciliationItem>> {
  return post<PurchaseReconciliationItem>('/api/v1/tenant-reconciliation/add-purchase-returns', toFormData({
    reconciliation_id,
    purchase_return_ids: JSON.stringify(purchase_return_ids)
  }))
}

/** 接口71：对账单删除采购明细 */
export function removeReconciliationPurchaseOrders(reconciliation_id: string, purchase_order_ids: string[]): Promise<ApiResponse<PurchaseReconciliationItem>> {
  return post<PurchaseReconciliationItem>('/api/v1/tenant-reconciliation/remove-purchase-orders', toFormData({
    reconciliation_id,
    purchase_order_ids: JSON.stringify(purchase_order_ids)
  }))
}

/** 接口72：对账单删除退货明细 */
export function removeReconciliationPurchaseReturns(reconciliation_id: string, purchase_return_ids: string[]): Promise<ApiResponse<PurchaseReconciliationItem>> {
  return post<PurchaseReconciliationItem>('/api/v1/tenant-reconciliation/remove-purchase-returns', toFormData({
    reconciliation_id,
    purchase_return_ids: JSON.stringify(purchase_return_ids)
  }))
}

// 报表占位函数已移除（2026-09-17）：
// getPurchaseSuggestionList / getSalesSummaryList 指向的
// /api/v1/tenant-purchase-suggestions/list、/api/v1/tenant-sales-summary/list
// 后端不存在，权限 SQL 也未登记（无菜单/按钮/权限码）。
// 占位实现已下沉到对应页面内部（views/purchase/PurchaseSuggestion.vue、
// views/purchase/PurchaseSalesSummary.vue），这两个页面目前均无路由入口。
// 后端报表接口就绪后，再在此处补真实封装并登记权限三件套。
