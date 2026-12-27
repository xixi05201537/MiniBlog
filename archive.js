import {migratePages,db,one,run,all,set,get,folder,seal,openSeal,today,fail,str,sha} from './store.js'
import {read,objectRequest,sourceBytes} from './storage.js'
import {publish} from './render.js'
import {mkdirSync,readFileSync,writeFileSync,renameSync,readdirSync,unlinkSync,statSync} from 'node:fs'
import {randomBytes,scryptSync} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {alertOwner} from './mail.js'
const dir=folder+'/archives/'
mkdirSync(dir,{recursive:true,mode:0o700})
const cfg=()=>get('archiveConfig')||{daily:false,cloud:false,days:7,images:false,password:''}
const files=()=>readdirSync(dir).filter(n=>/^\d{13}-[a-f0-9]{8}\.mbak$/.test(n)).sort().reverse()
export function archives(){
 const {password,...options}=cfg()
 return {...options,configured:!!password,last:get('backupLast'),files:files().map(name=>({name,size:statSync(dir+name).size}))}
}
export function policy(body){
 const c=cfg()
 for(const k of ['cloud','daily','images'])if(k in body){if(typeof body[k]!=='boolean')fail('选项类型错误');c[k]=body[k]}
 if(body.days!=null){if(![7,30].includes(body.days))fail('保留期无效');c.days=body.days}
 if(body.password){if(Array.from(str(body.password,256,true)).length<11)fail('备份密码至少 11 位');c.password=body.password}
 if((c.cloud||c.daily)&&!c.password)fail('请先保存备份密码')
 if(c.cloud&&read().provider==='local')fail('请先配置云存储')
 set('archiveConfig',c);return archives()
}
const tables=['posts','comments','versions','trash','schedule','library','aliases','stats']
function collect(){
 const data=Object.fromEntries(tables.map(t=>[t,all('SELECT * FROM '+t)]))
 data.media=all('SELECT * FROM media').map(m=>({...m,bytes:Buffer.from(m.bytes).toString('base64')}))
 data.kv=all("SELECT * FROM kv WHERE k IN ('settings','imageLimit') OR k LIKE 'cloud/%'")
 data.copies=[];data.format='MiniBlog/2'
 return data
}
function pack(data,password){
 const salt=randomBytes(16),key=scryptSync(password,salt,32)
 return Buffer.concat([salt,seal(gzipSync(JSON.stringify(data)),key)])
}
function unpack(bytes,password){
 try{
  const data=JSON.parse(gunzipSync(openSeal(bytes.subarray(16),scryptSync(password,bytes.subarray(0,16),32))))
  if(data.format!=='MiniBlog/2'||!tables.every(k=>Array.isArray(data[k])))throw Error()
  for(const m of [...data.media,...data.copies])if(sha(Buffer.from(m.bytes,'base64'))!==m.file.split('.')[0])throw Error()
  return data
 }catch{fail('备份密码错误或文件校验失败')}
}
const remoteKey=name=>'miniblog-backups/'+name
let busy=false
export async function backup(local,safety=false){
 if(busy)fail('备份任务进行中',409)
 const c=cfg(),storage=read()
 if(!c.password)fail('请先保存备份密码')
 busy=true
 const name=Date.now()+'-'+randomBytes(4).toString('hex')+'.mbak'
 try{
  const data=collect()
  data.database=Buffer.from(db.serialize()).toString('base64')
  if(c.images&&!safety)for(const row of data.library.filter(m=>m.source!=='local')){
   const dataCopy=one('SELECT bytes FROM media WHERE file=?',row.file)?.bytes||await sourceBytes(row,local)
   data.copies.push({file:row.file,mime:row.mime,url:row.url,bytes:Buffer.from(dataCopy).toString('base64')})
  }
  const bytes=pack(data,c.password)
  writeFileSync(dir+name+'.tmp',bytes,{mode:0o600});unpack(readFileSync(dir+name+'.tmp'),c.password)
  renameSync(dir+name+'.tmp',dir+name)
  if(safety)return name
  if(c.cloud){
   if(storage.provider==='local')fail('未配置云存储')
   const res=await objectRequest(storage,remoteKey(name),'PUT',bytes,'application/octet-stream')
   await res.body?.cancel();if(!res.ok)fail('云备份上传失败',502)
  }
  for(const n of files())if(Number(n.slice(0,13))<Date.now()-c.days*86400000)unlinkSync(dir+n)
  set('backupLast',{date:today(),name,ok:true,cloud:c.cloud})
  return {ok:true,name}
 }catch(e){
  set('backupLast',{date:today(),ok:false,error:e.status?e.message:'备份失败，请检查磁盘和云存储'})
  alertOwner('MiniBlog 备份失败',get('backupLast').error).catch(()=>{})
  fail(get('backupLast').error,502)
 }finally{busy=false}
}
export function downloadArchive(name){
 if(!files().includes(name))fail('备份不存在',404)
 return new Response(Bun.file(dir+name),{headers:{'Cache-Control':'no-store','Content-Disposition':'attachment; filename='+name}})
}
export async function recover(body,local){
 const name=str(body.name,80,true)
 if(!files().includes(name))fail('请将备份文件放回 data/archives',404)
 const data=unpack(readFileSync(dir+name),str(body.password||cfg().password,256,true))
 const result={posts:data.posts.length ,comments:data.comments.length,images:data.media.length+data.copies.length}
 if(body.confirm!=='RESTORE')return result
 const before=await backup(local,true)
 publish(()=>{
  for(const t of [...tables].reverse())run('DELETE FROM '+t)
  run('DELETE FROM media');run('DELETE FROM variants');run("DELETE FROM kv WHERE k LIKE 'cloud/%'")
  for(const t of tables){
   const fields=all('PRAGMA table_info('+t+')').map(x=>x.name)
   for(const row of data[t])run('INSERT INTO '+t+' VALUES('+fields.map(()=>'?').join(',')+')',...fields.map(k=>row[k]??null))
  }
  for(const p of data.posts){
   const d=JSON.parse(p.doc)
   run('INSERT INTO catalog VALUES(?,?,?,?,?,?,?,?)',p.id,d.title,d.cat,d.tags,JSON.stringify([...new Set(d.tags.split(/[,，\s]+/).filter(Boolean))]),d.date,+d.pin,+d.page)
  }
  for(const m of [...data.media,...data.copies])run('INSERT OR IGNORE INTO media VALUES(?,?,?)',m.file,m.mime,Buffer.from(m.bytes,'base64'))
  for(const m of data.copies){
   run("INSERT OR IGNORE INTO library(url,file,mime,size,source) VALUES(?,?,?,?,'local')",'/media/'+m.file,m.file,m.mime,Buffer.from(m.bytes,'base64').length)
   if(m.url.startsWith('/media/cloud/'))run('INSERT OR IGNORE INTO aliases VALUES(?,?)',m.url,'/media/'+m.file)
  }
  for(const {k,v} of data.kv)if(k==='imageLimit'||k.startsWith('cloud/'))set(k,JSON.parse(v));else if(k==='settings')set(k,{...JSON.parse(v),theme:get('settings').theme})
  migratePages()
  if(one('PRAGMA foreign_key_check'))fail('关联数据校验失败')
 })
 return {...result,before}
}
export function autoBackup(local){
 setInterval(()=>{if(cfg().daily&&!busy&&get('backupLast')?.date!==today())backup(local).catch(()=>{})},60000).unref()
}
