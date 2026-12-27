import {readFileSync,existsSync,readdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {inflateRawSync,crc32} from 'node:zlib'
import {all,one,run,fail,str,folder,get,set} from './store.js'
const builtin=file=>readFileSync(new URL('./themes/cactus/'+file,import.meta.url),'utf8')
const cactus={...JSON.parse(builtin('theme.json')),layout:builtin('layout.html'),css:builtin('style.css')}
export const builtins={themes:[cactus],extensions:[
 {id:'seo',name:'SEO 增强',settings:{suffix:''},description:'文章摘要、分享标题、规范链接和站点地图'},
 {id:'comments',name:'评论',settings:{moderate:true},description:'文章留言、审核和删除'},
 {id:'analytics',name:'访问统计',settings:{},description:'按天记录页面浏览和估算访客数'}]}
export function packs(kind){
 return all('SELECT * FROM packs WHERE kind=? ORDER BY rowid',kind).map(r=>({...JSON.parse(r.doc),active:!!r.active}))
}
export function pack(kind,id){
 const item=packs(kind).find(x=>x.id==id)
 if(!item)fail('未找到扩展',404)
 return item
}
export function put(kind,p,active){
 run('INSERT OR REPLACE INTO packs VALUES(?,?,?,?)',kind,p.id,JSON.stringify(p),+active)
}
for(const [kind,list] of Object.entries(builtins))for(const p of list){
 if(!one('SELECT id FROM packs WHERE kind=? AND id=?',kind,p.id))put(kind,{...p,builtin:true},p.id!='analytics')
}
const commentPack=pack('extensions','comments')
if(commentPack.builtin&&commentPack.settings.filter===undefined){
 commentPack.settings={filter:true,blocked:'',...commentPack.settings}
 put('extensions',commentPack,commentPack.active)
}
if(commentPack.builtin&&Object.hasOwn(commentPack.settings,'randomAvatar')){
 delete commentPack.settings.randomAvatar
 put('extensions',commentPack,commentPack.active)
}
// Refresh the bundled template on upgrades, retaining non-default settings.
const old=pack('themes','cactus')
if(old.builtin&&(old.version!==cactus.version||old.layout!==cactus.layout||old.css!==cactus.css)){
 const {accent,width}=old.settings
 put('themes',{...cactus,builtin:true,settings:{accent:old.version==='1.0'&&accent==='#00885c'?cactus.settings.accent:accent,width:old.version==='1.0'&&width===680?cactus.settings.width:width}},old.active)
}
// Flat ZIP manifests only. Never extract archive paths to disk.
function zip(bytes){
 const files=new Map()
 let offset=0,total=0
 while(bytes.readUInt32LE(offset)==0x04034b50){
  const u=i=>bytes.readUInt16LE(offset+i)
  const flags=u(6),method=u(8),size=bytes.readUInt32LE(offset+18)
  const start=offset+30,end=start+u(26),pos=end+u(28)
  const name=bytes.toString('utf8',start,end)
  if(flags&9||![0,8].includes(method)||!['theme.json','plugin.json','layout.html','style.css'].includes(name)||files.has(name)||pos+size>bytes.length)fail('ZIP 仅支持根目录的清单、布局和样式')
  const raw=bytes.subarray(pos,pos+size)
  const data=method?inflateRawSync(raw,{maxOutputLength:131072}):raw
  if(crc32(data)!==bytes.readUInt32LE(offset+14)||data.length!==bytes.readUInt32LE(offset+22))fail('ZIP 校验失败')
  if((total+=data.length)>131072)fail('扩展解压后超过 128 KB')
  files.set(name,data.toString())
  offset=pos+size
 }
 return files
}
export function unpack(kind,bytes){
 try{
  const files=zip(bytes)
  const obj=JSON.parse(files.get(kind=='themes'?'theme.json':'plugin.json'))
  if(files.has('layout.html'))obj.layout=files.get('layout.html')
  if(files.has('style.css'))obj.css=files.get('style.css')
  return obj
 }catch{fail('无法读取 ZIP，请使用根目录清单或直接上传 JSON')}
}
export function validate(kind,obj){
 const {id,name,version='1',description='',settings={}}=obj
 if(!/^[a-z][a-z0-9-]{1,39}$/.test(str(id))||builtins[kind].some(p=>p.id==id))fail('标识不可用')
 const p={id,name:str(name,60,true),version:str(version,32),description:str(description,256),settings:{}}
 if(!settings||Array.isArray(settings)||typeof settings!='object')fail('配置格式错误')
 for(const [key,v] of Object.entries(settings)){
  if(!/^[a-zA-Z][\w-]{0,30}$/.test(key)||!['boolean','number','string'].includes(typeof v))fail('配置字段无效')
  p.settings[key]=v
 }
 if(kind=='themes'){
  if(p.settings.accent!=null&&!/^#[a-f0-9]{6}$/i.test(p.settings.accent))fail('主题颜色格式无效')
  if(p.settings.width!=null&&!(Number.isFinite(p.settings.width)&&p.settings.width>=320&&p.settings.width<=1280))fail('主题宽度无效')
  p.css=str(obj.css||'',100000)
  p.layout=str(obj.layout||cactus.layout,32000)
  if(!p.layout.includes('{{content}}')||/<\s*(script|iframe|base|meta|object|form|embed|link|style)\b|\son\w+\s*=|javascript:/i.test(p.layout))fail('布局必须有 {{content}}，不能包含脚本或表单')
 }else{
  if(obj.endpoints!=null){
   if(!Array.isArray(obj.endpoints)||!obj.endpoints.length||obj.endpoints.length>12)fail('插件接口清单无效')
   const seen=new Set()
   p.endpoints=obj.endpoints.map(e=>{
    if(!e||typeof e.path!='string'||!/^\/[a-z][a-z0-9_-]{0,39}$/.test(e.path)||seen.has(e.path))fail('插件接口路径无效或重复')
    seen.add(e.path)
    if(!Array.isArray(e.fields)||!e.fields.length||e.fields.some(k=>typeof k!='string'||!Object.hasOwn(p.settings,k)))fail('插件接口只能使用声明的设置字段')
    if(e.write!=null&&typeof e.write!='boolean')fail('write 必须为布尔值')
    return {path:e.path,fields:[...new Set(e.fields)],write:e.write===true}
   })
   if(obj.hook==null)return p
  }
  if(!['render.footer','render.content','render.head'].includes(obj.hook))fail('请选择支持的渲染事件')
  p.hook=obj.hook
  p.text=str(obj.text,4096,true)
  if(obj.url&&!/^https?:\/\//.test(obj.url))fail('插件链接需以 http 或 https 开头')
  p.url=str(obj.url||'',512)
 }
 return p
}
export function configure(kind,id,values){
 const item=pack(kind,id)
 for(const [k,v] of Object.entries(values)){
  if(!Object.hasOwn(item.settings,k)||typeof v!=typeof item.settings[k])fail('未知选项或类型不符')
  if(typeof v=='string')str(v,2048)
  if(k=='accent'&&!/^#[\da-f]{6}$/i.test(v)||k=='width'&&!(v>=320&&v<=1280))fail('颜色或宽度无效')
  item.settings[k]=v
 }
 put(kind,item,item.active)
 if(kind=='extensions'&&item.active)lifecycle(id,'configure')
 return item
}
export const interpolate=(s,props)=>s.replace(/{{([\w-]+)}}/g,(_,k)=>Object.hasOwn(props,k)?Bun.escapeHTML(String(props[k])):'')
// Only explicitly deployed local modules can run code, never uploaded archives.
const listeners=[]
export function lifecycle(id,event){
 for(const l of listeners)if(l.id===id&&l.event===event){
  if(l.fn()?.then)fail('插件生命周期回调必须同步执行')
 }
}
export function endpoints(){
 return packs('extensions').flatMap(p=>!p.active||!p.endpoints?[]:p.endpoints.map(e=>({
  ...e,id:p.id,name:p.name,url:'/plugins/'+p.id+e.path,
  fields:Object.fromEntries(e.fields.map(k=>[k,{type:typeof p.settings[k]}]))
 })))
}
export async function loadModules(register){
 const dir=folder+'/plugins'
 if(!existsSync(dir))return
 for(const file of readdirSync(dir).filter(x=>/^[a-z][a-z0-9-]+\.js$/.test(x))){
  const id=file.slice(0,-3)
  const mod=await import(pathToFileURL(dir+'/'+file).href)
  const old=packs('extensions').find(x=>x.id==id)
  if(old&&!old.module)fail('插件标识冲突 '+id)
  const manifest=validate('extensions',{...mod.manifest,id,hook:'render.content',text:'module'})
  delete manifest.hook;delete manifest.text;delete manifest.endpoints
  put('extensions',{...manifest,module:true,builtin:true,settings:{...manifest.settings,...old?.settings}},old?.active||false)
  const key=k=>'plugin/'+id+'/'+str(k,80,true)
  const api={
   settings:()=>pack('extensions',id).settings,
   store:{get:k=>get(key(k)),set:(k,v)=>set(key(k),v)},
   on(event,fn){
    if(!['enable','disable','configure','post.saved','comment.created','render.content','render.head','render.footer'].includes(event)||typeof fn!='function'||fn.constructor.name==='AsyncFunction')fail('无效的插件事件或异步回调')
    listeners.push({id,event,fn})}
  }
  for(const method of ['GET','POST','PATCH','DELETE'])api[method.toLowerCase()]=(suffix,handler,options={})=>{
   if(!/^\/[a-z0-9_/-]+$/.test(suffix))fail('插件路由无效')
   register(method,'/plugins/'+id+suffix,options.summary||manifest.name,ctx=>{
    if(!pack('extensions',id).active)fail('插件未启用',404)
    return handler({body:ctx.body,query:ctx.query,ip:ctx.ip})
   },options.fields||'',options.public===true)
  }
  mod.default(api)
 }
}
export function hooks(ext){
 const hooks=new Map()
 for(const x of ext.filter(x=>x.active&&x.hook)){
  const label=interpolate(x.text,x.settings)
  const html=x.hook=='render.head'?`<meta name="${x.id}" content="${label}">`:
    '<p>'+(x.url?`<a href="${Bun.escapeHTML(x.url)}">${label}</a>`:label)+'</p>'
  hooks.set(x.hook,(hooks.get(x.hook)||'')+html)
 }
 return (name,post)=>{
  let out=hooks.get(name)||''
  for(const l of listeners)if(l.event===name&&ext.some(x=>x.id===l.id&&x.active)){
   const html=l.fn(post?{...post,copy:null}:null)
   if(typeof html!='string')fail('插件渲染必须返回字符串')
   out+=html
  }
  return out
 }
}


export function emit(event,data){
 for(const l of listeners)if(l.event===event&&pack('extensions',l.id).active){if(l.fn({...data})?.then)fail('事件回调必须同步执行')}
}

