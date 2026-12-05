import type { MergePackageDetailResponse, MergePackageListItem } from '../api/modules/scannerMergePackage'

export type MergeTraceRecord = Partial<MergePackageListItem & Omit<MergePackageDetailResponse, keyof MergePackageListItem>>
export type MovementDirection = 'inbound' | 'outbound'
export interface PackageMovement {
  type: string
  description: string | null | undefined
  number: string | null | undefined
  numberLabel: string
  itemNo: string | null | undefined
  orderNo: string | null | undefined
  partnerName: string | null | undefined
}

const documentInbound = new Set(['PURCHASE_IN', 'SALES_RETURN', 'BORROW_IN', 'LEND_RETURN', 'OTHER_IN', 'PROD_RETURN', 'NP_RETURN', 'FG_STOCKIN', 'SUB_RECEIPT', 'SUB_RETURN', 'CUTTING', 'NATIVE_PROD_RETURN', 'NATIVE_FG_STOCKIN'])
const documentOutbound = new Set(['PURCHASE_RETURN', 'SALES_OUT', 'LEND_OUT', 'BORROW_RETURN_OUT', 'PRODUCTION_OUT', 'NATIVE_PROD_OUT'])

/** 按绑定身份取一组字段；明确的 null/空串绝不从列表复活。 */
export function resolvePackageMovement(detail: MergeTraceRecord | null, list: MergeTraceRecord | null, direction: MovementDirection): PackageMovement | null {
  const incoming = direction === 'inbound'
  const typeKey = incoming ? 'inbound_type' : 'outbound_type'
  const idKey = incoming ? 'inbound_biz_item_id' : 'biz_item_id'
  const noKey = incoming ? 'inbound_no' : 'outbound_no'
  const docKey = incoming ? 'inbound_doc_no' : 'outbound_doc_no'
  const keys = [typeKey, idKey, noKey, docKey] as const
  const record = detail && keys.some(key => detail[key] !== undefined) ? detail : list
  if (!record) return null
  const sameBinding = record === detail && !!detail?.[idKey] && detail[idKey] === list?.[idKey]
    && detail[typeKey] === list?.[typeKey]
    && (!detail[incoming ? 'inbound_doc_id' : 'outbound_doc_id'] || !list?.[incoming ? 'inbound_doc_id' : 'outbound_doc_id']
      || detail[incoming ? 'inbound_doc_id' : 'outbound_doc_id'] === list[incoming ? 'inbound_doc_id' : 'outbound_doc_id'])
  const read = <K extends keyof MergeTraceRecord>(key: K): MergeTraceRecord[K] =>
    record[key] !== undefined ? record[key] : sameBinding ? list?.[key] : undefined
  const type = read(typeKey) || ''
  // 新字段存在但为 null 时也不能退回旧编号，可能是跨模式主动隐藏。
  const number = record[noKey] !== undefined ? record[noKey] : read(docKey)
  if (!type && !read(idKey) && !number) return null
  const isDocument = (incoming ? documentInbound : documentOutbound).has(type)
  let numberLabel = isDocument ? (incoming ? '入库单号' : '出库单号') : '关联编号'
  if (type.includes('DISTRIBUTION')) numberLabel = '集散位编号'
  else if (type.startsWith('LOCATION_')) numberLabel = '位置编号'
  else if (['BOX_PLACE_CONSUME', 'BOX_TRANSFER_CONSUME'].includes(type)) numberLabel = '目标塑料盒编号'
  else if (type === 'PLASTIC_BOX_PLACE') numberLabel = '塑料盒编号'
  return {
    type, number, numberLabel,
    description: read(incoming ? 'inbound_type_desc' : 'outbound_type_desc'),
    itemNo: isDocument ? read(incoming ? 'inbound_item_no' : 'outbound_item_no') : undefined,
    orderNo: incoming && isDocument ? read('inbound_order_no') : undefined,
    partnerName: isDocument ? read(incoming ? 'inbound_partner_name' : 'outbound_partner_name') : undefined,
  }
}

/** 不把十进制字符串转为 Number，缺值与 0 区分。 */
export function formatMergeQuantity(value: unknown): string {
  return value === undefined || value === null || value === '' ? '—' : String(value)
}

export function mergeLengthLabel(record: MergeTraceRecord | null): string {
  if (!record) return '暂无长度信息'
  if (record.length_not_applicable || record.length_status === 2) return '不适用'
  if (record.length_status === 0) return '长度未知'
  if (record.merge_length_text) return record.merge_length_text
  if (record.length_status === 1 && record.merge_length !== undefined && record.merge_length_unit)
    return `${record.merge_length} ${record.merge_length_unit}`
  return '暂无长度信息'
}

/** 仅新协议的来源数组用于折叠追溯；不回退列表、不平铺为最近收货。 */
export function packageSourceTraces(record: MergeTraceRecord | null) {
  if (record?.inbound_traces !== undefined) return record.inbound_traces || []
  return []
}

export function mergeDateTime(value?: string | null): string {
  if (!value) return '—'
  // 新事件带时区，按业务时区显示；旧无时区快照保持原本的墙钟时间。
  if (/(Z|[+-]\d{2}:\d{2})$/.test(value)) {
    const date = new Date(value)
    if (Number.isFinite(date.getTime())) return new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).format(date)
  }
  return value.replace('T', ' ').slice(0, 19)
}

export const MERGE_EVENT_OPTIONS = [
  { value: 'CREATE', label: '创建' }, { value: 'INBOUND', label: '入库' },
  { value: 'OUTBOUND', label: '出库' }, { value: 'RETAIN', label: '保留（入库）' },
  { value: 'DISPOSE', label: '处置（出库）' }, { value: 'INVALIDATE', label: '失效' },
] as const
