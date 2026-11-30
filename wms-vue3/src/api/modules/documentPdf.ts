/** Shared authenticated transport for business PDFs; array serialization is request-local. */
import { get } from '@/utils/request'

export type PdfPageOrientation = 'auto' | 'portrait' | 'landscape'
export interface PdfRequestOptions {
  hide_fields?: readonly string[]
  hide_sections?: readonly string[]
  page_orientation?: PdfPageOrientation
}

export function requestDocumentPdf(path: string, idParam: string, id: string, options?: PdfRequestOptions): Promise<Blob> {
  return get<Blob>(path, {
    [idParam]: id,
    ...(options?.hide_fields?.length ? { hide_fields: [...options.hide_fields] } : {}),
    ...(options?.hide_sections?.length ? { hide_sections: [...options.hide_sections] } : {}),
    ...(options?.page_orientation ? { page_orientation: options.page_orientation } : {}),
  }, {
    responseType: 'blob', silent: true, paramsSerializer: { indexes: null },
  }) as unknown as Promise<Blob>
}
