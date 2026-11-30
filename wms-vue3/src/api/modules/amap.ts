/**
 * 模块：高德地图行政区划（后端代理）
 * 源接口：app/api/v1/endpoints/tenant_amap.py
 * 功能：由后端持有高德 Key 并拉取省→市树，前端只调用此接口，避免 Key 泄露。
 */
import { get } from '@/utils/request'
import type { ApiResponse, RequestConfig } from '@/utils/request'

/** 行政区划节点（与 tree-select 的 {name,value,children} 结构一致） */
export interface AmapRegionNode {
  name: string
  value: string
  children?: AmapRegionNode[]
}

/** 获取高德行政区划省→市树（subdistrict: 1=省，2=省+市，3=省+市+区） */
export function getAmapDivisions(params: {
  subdistrict?: number
}): Promise<ApiResponse<{ tree: AmapRegionNode[] }>> {
  return get<{ tree: AmapRegionNode[] }>('/api/v1/amap/divisions', params as Record<string, unknown>)
}

export interface AmapPlace {
  poi_id: string
  name: string
  district: string
  address: string
  full_address: string
  adcode: string
  lng: string | null
  lat: string | null
}

export interface AmapIpCity {
  available: boolean
  reason: string | null
  province: string
  city: string
  adcode: string
  message: string
}

export function getAmapIpLocation(config?: RequestConfig): Promise<ApiResponse<AmapIpCity>> {
  return get<AmapIpCity>('/api/v1/amap/ip-location', undefined, { silent: true, ...config })
}

export function getAmapInputTips(params: { keywords: string; city?: string; city_limit?: boolean }, config?: RequestConfig): Promise<ApiResponse<{ items: AmapPlace[] }>> {
  return get<{ items: AmapPlace[] }>('/api/v1/amap/input-tips', params, { silent: true, ...config })
}

export function getAmapPlaceDetail(poiId: string, config?: RequestConfig): Promise<ApiResponse<AmapPlace>> {
  return get<AmapPlace>('/api/v1/amap/place-detail', { poi_id: poiId }, { silent: true, ...config })
}
