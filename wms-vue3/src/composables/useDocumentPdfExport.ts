import { onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import type { PdfDocKind } from '@/config/pdfExportOptions'
import type { PdfRequestOptions } from '@/api/modules/documentPdf'
import { downloadPdf, requestPdfPreview } from '@/utils/download'
import { activeSession } from '@/utils/session'
import { snapshotToRequestParams, type PdfExportSnapshot } from '@/utils/pdfExport'
import type { PdfPreviewRequest } from '@/utils/pdfPreview'

interface PdfDialogHandle { startSubmitting(): void; finish(): void }

function sessionKey(): string {
  const session = activeSession()
  return session?.kind === 'wms' && session.token
    ? JSON.stringify([session.kind, session.token, session.company_id, session.operator_id]) : ''
}

/** One page owns its dialog, lifetime and session. Late work cannot affect a later download. */
export function useDocumentPdfExport(kind: PdfDocKind, requestPdf: (id: string, options?: PdfRequestOptions) => Promise<Blob>) {
  const pdfDialog = ref({ visible: false, billId: '', billNo: '' })
  const pdfDialogRef = ref<PdfDialogHandle | null>(null)
  const printingId = ref('')
  const mountedSession = sessionKey()
  let active = true
  let generation = 0
  const validSession = () => active && !!mountedSession && sessionKey() === mountedSession
  function invalidate() {
    generation += 1
    printingId.value = ''
    pdfDialogRef.value?.finish()
  }
  watch(() => pdfDialog.value.visible, visible => { if (!visible) invalidate() }, { flush: 'sync' })
  function leave() {
    active = false
    invalidate()
    pdfDialog.value.visible = false
  }
  onDeactivated(leave)
  onBeforeUnmount(leave)
  onActivated(() => { active = true })

  function openPdf(id: string, billNo?: string | null) {
    if (!id || printingId.value || !validSession()) return
    generation += 1
    pdfDialog.value = { visible: true, billId: String(id), billNo: String(billNo ?? '') }
  }

  async function previewPdf(request: PdfPreviewRequest): Promise<Blob> {
    const token = generation
    const isCurrent = () => validSession() && token === generation && pdfDialog.value.visible
      && request.kind === kind && request.billId === pdfDialog.value.billId
    if (!isCurrent()) throw new Error('当前单据或会话已变化，请重新打开')
    const blob = await requestPdfPreview(() => requestPdf(request.billId, {
      hide_fields: request.hideFields, hide_sections: request.hideSections, page_orientation: request.pageOrientation,
    }))
    if (!isCurrent()) throw new Error('当前单据或会话已变化，请重新打开')
    return blob
  }

  async function onPdfDialogConfirm(snapshot: PdfExportSnapshot) {
    if (!validSession() || printingId.value || !pdfDialog.value.visible
      || snapshot.kind !== kind || snapshot.billId !== pdfDialog.value.billId) return
    const token = generation
    const handle = pdfDialogRef.value
    const isCurrent = () => validSession() && generation === token && pdfDialog.value.visible
      && pdfDialog.value.billId === snapshot.billId
    handle?.startSubmitting()
    printingId.value = snapshot.billId
    try {
      await downloadPdf({
        request: () => requestPdf(snapshot.billId, snapshotToRequestParams(snapshot)),
        fileName: snapshot.fileName, isCurrent,
      })
      if (isCurrent()) pdfDialog.value.visible = false
    } catch {
      // downloadPdf already displays the exact server error. Keep the current dialog for retry.
    } finally {
      if (generation === token) {
        printingId.value = ''
        handle?.finish()
        if (!validSession()) pdfDialog.value.visible = false
      }
    }
  }
  return { pdfDialog, pdfDialogRef, printingId, openPdf, previewPdf, onPdfDialogConfirm }
}
