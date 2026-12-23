import type { Receipt } from './splitModels'
export async function compressReceipt(file:File):Promise<Receipt>{
  if(!['image/jpeg','image/png','image/webp','image/heic','image/heif'].includes(file.type)||file.size>25*1024*1024)throw new Error('INVALID_IMAGE')
  const url=URL.createObjectURL(file)
  try{
    const image=new Image();image.src=url;await image.decode()
    let size=Math.min(1400,Math.max(image.naturalWidth,image.naturalHeight))
    const canvas=document.createElement('canvas'),context=canvas.getContext('2d');if(!context)throw new Error('IMAGE_UNAVAILABLE')
    do {
      const ratio=size/Math.max(image.naturalWidth,image.naturalHeight);canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio))
      context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height)
      for(const quality of [.86,.72,.6,.45]){
        const encoded=canvas.toDataURL('image/jpeg',quality).split(',')[1],bytes=Math.floor(encoded.length*3/4)-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0)
        if(bytes<=250*1024)return {mimeType:'image/jpeg',imageBase64:encoded,sizeBytes:bytes}
      }
      size=Math.floor(size*.75)
    } while(size>=420)
    throw new Error('IMAGE_TOO_LARGE')
  }finally{URL.revokeObjectURL(url)}
}
export const receiptSource=(receipt:Receipt)=>`data:${receipt.mimeType};base64,${receipt.imageBase64}`
