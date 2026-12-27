import {createHmac,createHash} from 'node:crypto'
import {compress,animated} from './compress.js'
import {get,set,fail,str,sha,db,all,one,run,stamp,settings} from './store.js'
import {imageInfo,picture} from './content.js'

const defaults={provider:'local',bucket:'',endpoint:'',region:'',publicUrl:'',prefix:'',virtualHostedStyle:false}
export const read=()=>get('imageStorage')||defaults
export function storage(){
 const {accessKeyId,secretAccessKey,...visible}=read()
 return {...visible,configured:!!secretAccessKey}
}
function address(value,endpoint,local){
 let url
 try{url=new URL(value)}catch{fail('请填写完整的 HTTPS 地址')}
 const loopback=local&&url.protocol==='http:'&&url.hostname==='127.0.0.1'
 if((!loopback&&url.protocol!=='https:')||url.username||url.password||url.search||url.hash||/[?#\\()\s]/.test(value))fail('仅支持无登录信息和查询参数的 HTTPS 地址')
 if(endpoint&&url.pathname!=='/')fail('上传端点只填服务域名，不含桶名和路径')
 return url.href.replace(/\/+$/,'')
}
const bucketName=s=>/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(s)&&!s.includes('..')
const awsGlobal='https://s3.amazonaws.com'
function preset(c,local){
 const r2=c.provider==='r2'
 let input=c.endpoint.trim()
 if(!input&&r2)fail('请粘贴 Cloudflare R2 的 S3 API 端点')
 if(!input&&c.provider==='qiniu'&&c.region)input='s3.'+c.region+'.qiniucs.com'
 if(!input)input='https://s3.'+(c.region||'us-east-1')+'.amazonaws.com'
 if(r2&&/^[a-f0-9]{32}$/i.test(input))input+='.r2.cloudflarestorage.com'
 if(!input.includes('://'))input='https://'+input
 const u=new URL(address(input,false,local))
 const path=u.pathname.split('/').filter(Boolean)
 let bucket='',region=''
 if(c.provider==='qiniu'){
  const match=u.hostname.match(/^(?:(.+)\.)?s3\.([a-z0-9-]+)\.qiniucs\.com$/)
  if(!match||u.port)fail('请从七牛云空间概览复制 S3 空间域名')
  bucket=match[1]||'';region=match[2];u.hostname='s3.'+region+'.qiniucs.com'
 }else if(r2){
  const match=u.hostname.match(/^(?:([a-z0-9-]+)\.)??([a-z0-9-]+(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com)$/)
  if(!match||u.port)fail('请粘贴 R2 控制台中的 S3 API 端点')
  bucket=match[1]||'';u.hostname=match[2];region='auto';c.virtualHostedStyle=false
 }else{
  const aws=u.hostname.match(/^(?:(.+)\.)?(s3(?:[.-](?:dualstack\.)?([a-z0-9-]+))?\.amazonaws\.com(?:\.cn)?)$/)
  if(aws){
   bucket=aws[1]||'';u.hostname=aws[2];region=aws[3]||''
   if(bucket)c.virtualHostedStyle=!bucket.includes('.')
  }else if(c.bucket&&u.hostname.startsWith(c.bucket+'.')&&c.virtualHostedStyle)u.hostname=u.hostname.slice(c.bucket.length+1)
 }
 if(!bucket)bucket=path.shift()||''
 if(bucket)c.bucket=bucket
 if(path.length)c.prefix=path.join('/')
 c.endpoint=u.origin
 c.region=region||c.region||'us-east-1'
}
// Sign only the service-root ListBuckets GET. All object operations use Bun.S3Client.
async function discover(c){
 const host=new URL(c.endpoint).host,now=new Date().toISOString().replace(/[-:]|\.\d{3}/g,''),day=now.slice(0,8)
 const scope=day+'/'+c.region+'/s3/aws4_request',hash=sha('')
 const names='host;x-amz-content-sha256;x-amz-date'
 const request=['GET','/','','host:'+host,'x-amz-content-sha256:'+hash,'x-amz-date:'+now,'',names,hash].join('\n')
 const mac=(key,value)=>createHmac('sha256',key).update(value).digest()
 const key=scope.split('/').reduce(mac,'AWS4'+c.secretAccessKey)
 const signature=mac(key,['AWS4-HMAC-SHA256',now,scope,sha(request)].join('\n')).toString('hex')
 const headers={'x-amz-date':now,'x-amz-content-sha256':hash,Authorization:'AWS4-HMAC-SHA256 Credential='+c.accessKeyId+'/'+scope+', SignedHeaders='+names+', Signature='+signature}
 let namesFound=[]
 try{
  const res=await fetch(c.endpoint+'/',{headers,redirect:'error',signal:AbortSignal.timeout(8000)})
  if(res.ok){
   const xml=await res.text()
   namesFound=[...xml.matchAll(/<Bucket>\s*[\s\S]*?<Name>([^<]+)<\/Name>[\s\S]*?<\/Bucket>/g)].map(m=>m[1]).filter(bucketName)
   if(namesFound.length===1&&!/<ContinuationToken>[^<]+/.test(xml))return namesFound[0]
  }else await res.body?.cancel()
 }catch{}
 throw Object.assign(new Error(namesFound.length?'请选择目标存储桶':'未能自动获取存储桶，请输入桶名或检查端点和列桶权限'),{status:409,buckets:namesFound})
}
export async function configureStorage(body,local){
 const old=read(),next={...old}
 for(const [k,v] of Object.entries(body)){
  if(k==='virtualHostedStyle'){
   if(typeof v!=='boolean')fail('寻址方式无效')
   next[k]=v
  }else if(Object.hasOwn(defaults,k)||k==='accessKeyId'||k==='secretAccessKey'){
   const value=str(v,512).trim()
   if(value||!['accessKeyId','secretAccessKey'].includes(k))next[k]=value
  }else fail('未知存储选项')
 }
 const {provider}=next
 if(provider!==old.provider||('endpoint' in body&&next.endpoint!==old.endpoint)){
  for(const key of ['region','bucket','virtualHostedStyle','publicUrl','prefix','endpoint'])if(!(key in body))next[key]=defaults[key]
 }
 if(provider==='local'){set('imageStorage',defaults);return storage()}
 if(!['s3','oss','r2','qiniu','upyun'].includes(provider))fail('未知存储服务')
 if(provider==='upyun'){
  next.endpoint='https://v0.api.upyun.com';next.region='auto'
  if(!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(next.bucket))fail('请填写又拍云存储服务名')
  if(!/^[a-zA-Z0-9_-]+$/.test(next.accessKeyId||''))fail('请填写有效的又拍云操作员名称')
 }else if(provider!=='oss')preset(next,local)
 if(next.bucket&&!bucketName(next.bucket))fail('请检查存储桶名称')
 const bucket=next.bucket
 if(!/^[a-z0-9-]{1,64}$/.test(next.region))fail('请填写正确的 Region')
 if(provider==='oss'&&!next.endpoint)next.endpoint='https://s3.oss-'+next.region+'.aliyuncs.com'
 if(provider==='s3'&&!next.endpoint)next.endpoint='https://s3.'+next.region+'.amazonaws.com'
 next.endpoint=address(next.endpoint,true,local)
 if(next.publicUrl)next.publicUrl=address(next.publicUrl,false,false)
 if(provider==='r2'&&!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)?\.r2\.cloudflarestorage\.com$/.test(next.endpoint))fail('请填写 R2 的 S3 API 端点')
 if(provider!=='s3')next.virtualHostedStyle=provider==='oss'
 if(next.virtualHostedStyle&&bucket&&new URL(next.endpoint).hostname.startsWith(bucket+'.'))fail('端点不需要包含桶名')
 next.prefix=next.prefix.replace(/^\/+|\/+$/g,'')
 if(next.prefix&&!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(next.prefix))fail('目录请用字母、数字、短横线、下划线和斜杠')
 const changed=['provider','bucket','endpoint','region','virtualHostedStyle'].some(k=>old[k]!==next[k])
 if(changed||body.accessKeyId?.trim()||body.secretAccessKey?.trim()){
  if(!body.accessKeyId?.trim()||!body.secretAccessKey?.trim())fail('首次配置或更换上传目标时请同时填写两项密钥')
 }
 if(!next.accessKeyId||!next.secretAccessKey||/\s/.test(next.accessKeyId+next.secretAccessKey))fail('请检查访问密钥')
 if(!next.bucket){
  if(provider==='oss')fail('请填写 OSS 桶名')
  next.bucket=await discover(next)
 }
 // HeadBucket returns the region even for private AWS buckets. No credentials needed.
 if(next.endpoint===awsGlobal&&provider==='s3'&&changed&&!body.region?.trim()){
  try{
   const res=await fetch(awsGlobal+'/'+next.bucket,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(4000)})
   const region=res.headers.get('x-amz-bucket-region')
   if(region&&/^[a-z0-9-]{1,64}$/.test(region))next.region=region
  }catch{}
 }
 if(JSON.stringify(read())!==JSON.stringify(old))fail('设置已变更，请刷新后重试',409)
 if(old.provider!=='local')set('storageProfile/'+storageId(old),old)
 set('imageStorage',next)
 if(next.provider!=='local')set('storageProfile/'+storageId(next),next)
 return storage()
}
export function objectRequest(config,key,method,body,mime){
 const {bucket,region,virtualHostedStyle,accessKeyId,secretAccessKey}=config
 const headers=body?{'Content-Type':mime}:{}
 const options={method,body,headers,redirect:'error',signal:AbortSignal.timeout(body?30000:15000)}
 if(config.provider==='upyun'){
  const path='/'+bucket+'/'+key
  headers.Date=new Date().toUTCString()
  const password=createHash('md5').update(secretAccessKey).digest('hex')
  const signature=createHmac('sha1',password).update([method,path,headers.Date].join('&')).digest('base64')
  headers.Authorization='UPYUN '+accessKeyId+':'+signature
  return fetch(config.endpoint+path,options)
 }
 const origin=config.endpoint===awsGlobal&&region!=='us-east-1'?'https://s3.'+region+'.amazonaws.com':config.endpoint
 const endpoint=virtualHostedStyle?origin.replace('://','://'+bucket+'.'):origin
 const client=new Bun.S3Client({bucket,endpoint,region,virtualHostedStyle,accessKeyId,secretAccessKey})
 return fetch(client.presign(key,{method,expiresIn:120}),options)
}
async function save(bytes,local,cfg){
 if(cfg.provider==='local')return picture(bytes)
 const {file,mime}=imageInfo(bytes)
 const key=cfg.prefix?cfg.prefix+'/'+file:file
 address(cfg.endpoint,true,local)
 let response
 try{
  response=await objectRequest(cfg,key,'PUT',bytes,mime)
  await response.body?.cancel()
 }catch{fail('云端上传失败，请检查端点、网络及区域设置',502)}
 if(!response.ok)fail('云端拒绝上传（HTTP '+response.status+'），请检查桶名、密钥和写入权限',502)
 if(cfg.publicUrl)return {url:cfg.publicUrl+'/'+key}
 const id=sha(cfg.endpoint+'/'+cfg.bucket+'/'+key)
 set('storageProfile/'+storageId(cfg),cfg)
 set('cloud/'+id,{key,mime,source:storageId(cfg)})
 return {url:'/media/cloud/'+id}
}
// Only serve objects uploaded through this blog, never arbitrary keys in the bucket.
export async function cloudImage(id,method,local){
 const item=/^[a-f0-9]{64}$/.test(id)&&get('cloud/'+id)
 let cfg=item&&item.source&&get('storageProfile/'+item.source)
 if(item&&!cfg){const current=read();if(current.provider!=='local'&&sha(current.endpoint+'/'+current.bucket+'/'+item.key)===id)cfg=current;else for(const {v} of all("SELECT v FROM kv WHERE k LIKE 'storageProfile/%'")){const saved=JSON.parse(v);if(saved.provider!=='local'&&sha(saved.endpoint+'/'+saved.bucket+'/'+item.key)===id){cfg=saved;break}}}
 if(!item||!cfg||cfg.provider==='local'||sha(cfg.endpoint+'/'+cfg.bucket+'/'+item.key)!==id)fail('图片不存在',404)
 address(cfg.endpoint,true,local)
 let res
 try{res=await objectRequest(cfg,item.key,method)}
 catch{fail('图片读取失败',502)}
 if(!res.ok){await res.body?.cancel();fail('图片读取失败',res.status===404?404:502)}
 return new Response(res.body,{headers:{'Content-Type':item.mime,'Cache-Control':'public,max-age=86400'}})
}



db.exec(`CREATE TABLE IF NOT EXISTS library(id INTEGER PRIMARY KEY AUTOINCREMENT,url TEXT UNIQUE,file TEXT,mime TEXT,size INTEGER,w INTEGER,h INTEGER,added TEXT,source TEXT,target TEXT,provider TEXT);
CREATE TABLE IF NOT EXISTS variants(url TEXT,w INTEGER,bytes BLOB,PRIMARY KEY(url,w));
CREATE TABLE IF NOT EXISTS aliases(url TEXT PRIMARY KEY,dest TEXT)`)
try{db.exec('ALTER TABLE library ADD COLUMN provider TEXT')}catch{}
export function syncMedia(){
 run("INSERT OR IGNORE INTO library(url,file,mime,size,source) SELECT '/media/'||file,file,mime,length(bytes),'local' FROM media")
 for(const {k,v} of all("SELECT k,v FROM kv WHERE k LIKE 'cloud/%'")){
  const {key,mime}=JSON.parse(v)
  run('INSERT OR IGNORE INTO library(url,file,mime,source,target) VALUES(?,?,?,?,?)','/media/'+k,key.split('/').pop(),mime,'cloud',key)
 }
}
syncMedia()
const storageId=c=>c.provider==='local'?'local':sha(c.endpoint+'/'+c.bucket)
export async function upload(input,local,raw=false){
 const cfg=read(),bytes=raw?input:await compress(input,(get('imageLimit')??1000)*1000)
 const {file,mime}=imageInfo(bytes),target=cfg.prefix?cfg.prefix+'/'+file:file
 const url=cfg.provider==='local'?'/media/'+file:cfg.publicUrl?cfg.publicUrl+'/'+target:'/media/cloud/'+sha(cfg.endpoint+'/'+cfg.bucket+'/'+target)
 if(one('SELECT id FROM library WHERE url=?',url)&&!one('SELECT dest FROM aliases WHERE url=?',url))return {url}
 let width=null,height=null
 try{({width,height}=await new Bun.Image(bytes).metadata())}catch{}
 const result=await save(bytes,local,cfg)
 if(cfg.provider!==read().provider||storageId(cfg)!==storageId(read()))fail('上传过程中存储目标变更，请重试',409)
 run('DELETE FROM aliases WHERE url=?',url)
 run('INSERT OR REPLACE INTO library(url,file,mime,size,w,h,added,source,target,provider) VALUES(?,?,?,?,?,?,?,?,?,?)',url,file,mime,bytes.length,width,height,stamp(),storageId(cfg),target,cfg.provider)
 return result
}
export function library(){
 const docs=all('SELECT p.id,c.title,p.doc,p.copy FROM posts p JOIN catalog c USING(id)')
 const others=[JSON.stringify(settings()),...all('SELECT data FROM trash UNION ALL SELECT doc FROM versions UNION ALL SELECT doc FROM packs').map(x=>x.data)].join('\n')
 return all('SELECT * FROM library ORDER BY id DESC').map(m=>{
  const urls=[m.url,...all ('SELECT url FROM aliases WHERE dest=?',m.url).map(x=>x.url)]
  const refs=docs.filter(p=>urls.some(url=>p.doc.includes(url)||p.copy?.includes(url))).map(p=>p.title||'#'+p.id)
  if(urls.some(url=>others.includes(url)))refs.push('站点设置、版本或回收站')
  const saved=m.source==='local'?null:get('storageProfile/'+m.source)
  return {...m,provider:m.provider||(m.source==='local'?'local':saved?.provider||(m.source===storageId(read())?read().provider:'legacy')),refs}
 })
}
export function forget(ids){ 
 if(!Array.isArray(ids)||!ids.length)fail('请选择图片')
 const rows=library().filter(m=>ids.includes(m.id))
 if(rows.length!==ids.length||rows.some(m=>m.refs.length))fail('图片已使用或列表已变化，请刷新',409)
 for(const m of rows){
  if(m.source==='local')run('DELETE FROM media WHERE file=?',m.file)
  if(m.url.startsWith('/media/cloud/'))run('DELETE FROM kv WHERE k=?',m.url.slice(7))
  run('DELETE FROM library WHERE id=?',m.id);run('DELETE FROM variants WHERE url=?',m.url)
  run('DELETE FROM aliases WHERE dest=? OR url=?',m.url,m.url)
 }
 return {ok:true}
}
function configForRow(row){
 if(row.source!=='cloud')return get('storageProfile/'+row.source)||(row.source===storageId(read())?read():null)
 const id=row.url.startsWith('/media/cloud/')?row.url.slice('/media/cloud/'.length):''
 const candidates=[read(),...all("SELECT v FROM kv WHERE k LIKE 'storageProfile/%'").map(x=>JSON.parse(x.v))]
 return candidates.find(c=>c.provider!=='local'&&sha(c.endpoint+'/'+c.bucket+'/'+row.target)===id)||null
}
export async function sourceBytes (row,local){
 if(row.source==='local')return Buffer.from(one('SELECT bytes FROM media WHERE file=?',row.file)?.bytes||fail('缺少本地图片',404))
 const cfg=configForRow(row)
 if(!cfg||cfg.provider==='local'||(row.url.startsWith('/media/cloud/')&&row.url!=='/media/cloud/'+sha(cfg.endpoint+'/'+cfg.bucket+'/'+row.target)))fail('图片原存储配置不可用，请重新连接该存储桶',409)
 address(cfg.endpoint,true,local)
 const res=await objectRequest(cfg,row.target,'GET')
 if(!res.ok)fail('读取云图片失败',502)
 const bytes=Buffer.from(await res.arrayBuffer())
 if(imageInfo(bytes).file!==row.file)fail('云图片校验失败',502)
 return bytes
}
export async function stage(id,local){
 const row=one('SELECT * FROM library WHERE id=?',id)||fail('找不到图片',404)
 const bytes=await sourceBytes(row,local)
 const result=picture(bytes);syncMedia();return result
}
export async function variant(url,width,local){
 if(!Number.isInteger(width)||width<480||width>1280)return
 const row=one('SELECT * FROM library WHERE url=?',url)
 if(!row||row.w&&row.w<width)return
 if(![480,640,800,1280].includes(width)&&width!==row.w)return
 const cached=one('SELECT bytes FROM variants WHERE url=? AND w=?',url,width)
 if(cached&&!cached.bytes?.length)return
 let bytes=cached?.bytes
 if(!bytes){
  const data=await sourceBytes(row,local)
  // Cache a NULL marker when keeping the original is preferable.
  const remember=value=>run('INSERT OR REPLACE INTO variants SELECT url,?,? FROM library WHERE id=? AND url=?',width,value,row.id,url)
  if(animated(data,row.mime)){remember(null);return}
  try{
   const img=new Bun.Image(data),meta=await img.metadata()
   if(meta.width<width||meta.width*meta.height>52000000||meta.width===width&&row.mime==='image/webp')return
   if(meta.width>width)img.resize(width,Math.max(1,Math.round(width*meta.height/meta.width)))
   bytes=await img.webp({quality:78}).bytes()
   if(!bytes.length||bytes.length>=data.length){remember(null);return}
   remember(bytes)
  }catch{return}
 }
 return new Response(bytes,{headers:{'Content-Type':'image/webp','Cache-Control':'public,max-age=86400'}})
}
export function swapMedia(id,dest){
 const row=one('SELECT * FROM library WHERE id=?',id)||fail('请刷新图片列表',404)
 if(row.url===dest)return {url:dest}
 if(one('SELECT dest FROM aliases WHERE url=?',dest))fail('请选择未被替换的图片')
 if(!one('SELECT id FROM library WHERE url=?',dest))fail('请选择已有图片')
 for(const p of all('SELECT id,doc,copy FROM posts')){
  if(!p.doc.includes(row.url)&&!p.copy?.includes(row.url))continue
  const replace=str=>{
   if(!str)return null
   const doc=JSON.parse(str);doc.body=doc.body.replaceAll(row.url,dest);if(doc.cover)doc.cover=doc.cover.replaceAll(row.url,dest);return JSON.stringify(doc)
  }
  if(JSON.parse(p.copy||p.doc).body.includes(row.url))run('INSERT INTO versions(post,rev,doc) VALUES(?,?,?)',p.id,Date.now(),p.copy||p.doc)
  run('UPDATE posts SET doc=?,copy=?,updated=max(updated+1,?) WHERE id=?',replace(p.doc),replace(p.copy),Date.now(),p.id)
 }
 const site=settings()
 for(const key of ['about','intro','homeProjects','projects','links','icon','cover','notFound'])if(site[key])site[key]=site[key].replaceAll(row.url,dest)
 set('settings',site)
 if(row.url.startsWith('/media/')){
  run('UPDATE aliases SET dest=? WHERE dest=?',dest,row.url)
  run('INSERT OR REPLACE INTO aliases VALUES(?,?)',row.url,dest)
 }
 return {url:dest}
}
