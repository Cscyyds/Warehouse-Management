import type { FinancePdfDocKind } from '@/config/pdfExportOptions'
import type { PdfRequestOptions } from '@/api/modules/documentPdf'
import {
  printCollectionReceiptPdf, printMonthlyReceiptOrderPdf, printPrecollectionOrderPdf, printOtherReceiptPdf,
  printPaymentOrderPdf, printMonthlyPaymentOrderPdf, printPrepaymentOrderPdf, printOtherPaymentPdf,
} from '@/api/modules/finance'
import { useDocumentPdfExport } from '@/composables/useDocumentPdfExport'

const requests: Record<FinancePdfDocKind, (id: string, options?: PdfRequestOptions) => Promise<Blob>> = {
  collectionReceipt: printCollectionReceiptPdf, monthlyReceipt: printMonthlyReceiptOrderPdf,
  precollection: printPrecollectionOrderPdf, otherReceipt: printOtherReceiptPdf,
  paymentOrder: printPaymentOrderPdf, monthlyPayment: printMonthlyPaymentOrderPdf,
  prepayment: printPrepaymentOrderPdf, otherPayment: printOtherPaymentPdf,
}

export function useFinancePdfExport(kind: FinancePdfDocKind) {
  return useDocumentPdfExport(kind, requests[kind])
}
