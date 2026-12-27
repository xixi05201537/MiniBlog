import {fail} from './store.js'
import {imageInfo} from './content.js'
const limit=1000000
// Bun.Image decodes a single frame. Detect animations before transcoding.
export function animated(b,format){
 if(format==='image/webp')return b.toString('ascii',12,16)==='VP8X'&&!!(b[20]&2)
 if(format==='image/png'){
  for(let i=8;i+8<=b.length;i+=12+b.readUInt32BE(i)){
   const tag=b.toString('ascii',i+4,i+8)
   if(tag==='IDAT')break
   if(tag==='acTL')return true
  }
 }
 if(format==='image/gif'){
  const table=flag=>flag&128?6<<(flag&7):0
  let i=13+table(b[10]),frames=0
  while(i<b.length){
   const marker=b[i++]
   if(marker===0x2c){
    if(++frames>1)return true
    i+=10+table(b[i+8])
   }else if(marker===0x21)i++
   else break
   while(i<b.length&&b[i])i+=1+b[i]
   i++
  }
 }
 return false
}
let busy=false
export async function compress(bytes,limit=1000000){
 if(!limit)return bytes
 if(!bytes||bytes.length<=limit)return bytes
 const {mime}=imageInfo(bytes)
 if(animated(bytes,mime))fail('动图超过压缩上限，请先缩小动图以保留动画',413)
 if(busy)fail('正在压缩其他图片，请稍后重试',429)
 busy=true
 try{
  const {width,height}=await new Bun.Image(bytes).metadata()
  if(!width||!height||width*height>52000000)fail('图片分辨率过高，请先缩小到 5200 万像素以内',413)
  let scale=Math.min(1,4096/Math.max(width,height))
  for(const quality of [86,80,76,72,68,64]){
   const img=new Bun.Image(bytes)
   if(scale<1)img.resize(Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)))
   const result=await img.webp({quality}).bytes()
   if(result.length&&result.length<=limit)return Buffer.from(result)
   scale*=Math.min(.88,Math.sqrt(limit/result.length)*.96)
  }
  fail('无法达到压缩目标，请缩小后再试',413)
 }catch(e){
  if(e.status)throw e
  fail('无法压缩图片，请检查文件格式和完整性')
 }finally{busy=false}
}
