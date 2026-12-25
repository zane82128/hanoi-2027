import { compressImage } from '../../shared/compressImage'
import type { Receipt } from './splitModels'

export function compressReceipt(file: File): Promise<Receipt> {
  return compressImage(file, 250 * 1024)
}

export const receiptSource=(receipt:Receipt)=>`data:${receipt.mimeType};base64,${receipt.imageBase64}`
