import {mailSettings,saveMail,testMail,enqueue} from './mail.js'
import {email} from './store.js'
import {archives,policy,backup,downloadArchive,recover,autoBackup} from './archive.js'
import {folder} from './store.js'
import {statSync} from 'node:fs'
import {isIP} from 'node:net'
import {zip} from './zip.js'
import {variant,stage,sourceBytes,library,forget,swapMedia,syncMedia,read,objectRequest} from './storage.js'
import {storage,configureStorage,upload,cloudImage} from './storage.js'
import {describe,document} from './openapi.js'
import {siteSettings,exported,snapshot,restore} from './content.js'
import {updateTerm,navigation,validateMenu,listing,importPost,taxonomy,all,one,run,get,set,db,settings,getPost,writePost,posts,comments,today,stamp,sha,random,fail,str} from './store.js'
import {emit,endpoints,lifecycle,packs,pack,put,configure,validate,unpack,loadModules} from './packages.js'
import {searchPage,publish,lookup,markdown,previewTheme,asset,path} from './render.js'
import {readFileSync} from 'node:fs'

const port=Number(process.env.PORT||3210)
const origin=new URL(process.env.BLOG_URL||'http://127.0.0.1:'+port).origin
const host=process.env.BLOG_HOST||'127.0.0.1'
const local=host=='127.0.0.1'&&!process.env.BLOG_URL
if(!get('password')&&process.env.BLOG_PASSWORD&&process.env.BLOG_PASSWORD.length<10)throw Error('初始密码至少 10 个字符')
if(!get('password')&&process.env.BLOG_PASSWORD)set('password',await Bun.password.hash(str(process.env.BLOG_PASSWORD,128,true)))
if(!local&&!process.env.BLOG_URL)throw Error('外部监听必须配置 BLOG_URL')
if(!local&&!get('password'))throw Error('请先在本机初始化密码或设置 BLOG_PASSWORD')
if(!settings().url)set('settings',{...settings(),url:origin})
const files=new Map()
for(const [name,mime] of Object.entries({'index.html':'text/html','app.js':'application/javascript','style.css':'text/css'})){
 files.set('/admin/'+name,asset(readFileSync(new URL('./admin/'+name,import.meta.url)),mime+'; charset=utf-8'))
}
const adminIndex=files.get('/admin/index.html')
files.set('/admin/index.html',asset(adminIndex.raw.toString().replace(/(style\.css|app\.js)"/g,(_,file)=>file+'?v='+files.get('/admin/'+file).etag.slice(1,13)+'"')))
const json=(v,status=200,headers={})=>{const data=Buffer.from(JSON.stringify(v));return new Response(data,{status,headers:{'Content-Type':'application/json','Content-Length':String(data.length),'cache-control':'no-store',...headers}})}
const api='/api/v1'
const secure=origin.startsWith('https:')
const cookie=(value,seconds)=>({'Set-Cookie':`mb=${value}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${seconds}${secure?'; Secure':''}`})
function issue(name,session,days){
 const token=random(),expires=Date.now()+days*86400000
 run('DELETE FROM auth WHERE expires<=?',Date.now())
 const id=run('INSERT INTO auth(digest,name,expires,session) VALUES(?,?,?,?)',sha(token),name,expires,+session).lastInsertRowid
 return {id,token,expires}
}
function identity(req){
 const auth=req.headers.get('authorization')
 const token=auth?auth.match(/^Bearer (\w+)$/i)?.[1]:req.headers.get('cookie')?.match(/(?:^|;\s*)mb=(\w+)/)?.[1]
 return token&&one('SELECT id,session FROM auth WHERE digest=? AND expires>?',sha(token),Date.now())
}
const limits=new Map()
function limit(k,n){
 const now=Date.now()
 let bucket=limits.get(k)
 if(!bucket||bucket.end<now)limits.set(k,bucket={end:now+60000,n:0})
 if(++bucket.n>n)fail('请求过于频繁，请稍后重试',429)
}
setInterval(()=>{for(const [k,b] of limits)if(b.end<Date.now())limits.delete(k)},60000).unref()
const routes=[],spec={openapi:'3.1.0',info:{title:'MiniBlog',version:'2.0.0'},servers:[{url:api}],paths:{},components:{securitySchemes:{bearer:{type:'http',scheme:'bearer'},cookie:{type:'apiKey',in:'cookie',name:'mb'}}}}
function route(method,url,summary,fn,fields='',open=false){
 const params=[...url.matchAll(/\{(\w+)}/g)].map(m=>({in:'path',name:m[1],required:true,schema:{type:'string'}}))
 const doc={summary,parameters:params,security:open?[]:[{bearer:[]},{cookie:[]}],responses:{200:{description:'成功'},default:{description:'错误，读取 error.message'}}}
 describe(doc,method,url,fields)
 ;(spec.paths[url]??={})[method.toLowerCase()]=doc
 routes.push({summary,method,re:new RegExp('^'+url.replace(/\{\w+}/g,'([a-zA-Z0-9_-]+)')+'$'),fn,open})
 return doc
}
const GET=(...args)=>route('GET',...args),POST=(...args)=>route('POST',...args),PATCH=(...args)=>route('PATCH',...args),DELETE=(...args)=>route('DELETE',...args)
GET('/openapi.json','接口定义',()=>document(spec,endpoints()),'',true)
GET('/auth/me','登录状态',({user})=>({setup:!get('password'),authenticated:!!user}),'',true)
POST('/auth/setup','首次设置管理员密码',async({body,ip})=>{
 if(get('password')||!local)fail('初始化已关闭',403)
 limit(ip+'setup',5)
 if(str(body.password,128,true).length<10)fail('密码至少 10 个字符')
 const hash=await Bun.password.hash(body.password)
 if(get('password'))fail('已经初始化',409)
 set('password',hash)
 return {ok:true}
},'password',true)
POST('/auth/login','管理员登录',async({body,ip})=>{
 limit(ip+'login',10)
 const hash=get('password')
 if(!hash||!await Bun.password.verify(str(body.password,128,true),hash)||hash!==get('password'))fail('密码不正确',401)
 const session=issue('admin',true,7)
 return json({authenticated:true,expires:session.expires},200,cookie(session.token,604800))
},'password',true)
POST('/auth/logout','注销当前会话或令牌',({user})=>{
 run('DELETE FROM auth WHERE id=?',user.id)
 return json({ok:true},200,cookie('',0))
})
PATCH('/auth/password','修改密码并注销所有会话及令牌',async({body})=>{
 const old=get('password')
 if(str(body.password,128,true).length<10||!await Bun.password.verify(str(body.current,128,true),old))fail('请检查原密码或新密码长度')
 const hash=await Bun.password.hash(body.password)
 if(old!==get('password'))fail('请重新登录',401)
 db.transaction(()=>{set('password',hash);run('DELETE FROM auth')})()
 return json({ok:true},200,cookie('',0))
},'current password')
GET('/tokens','令牌列表',()=>all('SELECT id,name,expires FROM auth WHERE session=0 AND expires>?',Date.now()))
POST('/tokens','创建管理令牌，仅本次返回明文',({body})=>{
 const days=Number(body.days||30)
 if(!Number.isInteger(days)||days<1||days>365)fail('有效期为 1 到 365 天')
 return issue(str(body.name,60,true),false,days)
},'name days')
DELETE('/tokens/{id}','撤销令牌',({id})=>({ok:!!run('DELETE FROM auth WHERE id=? AND session=0',id).changes}))
function visibleSettings(){
 const s=settings()
 for(const key of ['about','projects'])s[key]=one("SELECT json_extract(doc,'$.body') body FROM posts WHERE live=1 AND slug=?",'/'+key)?.body||''
 return s
}
GET('/settings','站点设置',visibleSettings)
PATCH('/settings','更新站点设置',({body})=>{
 const s=siteSettings(body)
 return publish(()=>{
  for(const slug of ['projects','about'])if(slug in body){
   const row=one('SELECT id FROM posts WHERE slug=?','/'+slug)||fail('原页面已移除，请在页面管理中编辑',409)
   writePost(row.id,{body:s[slug]});s[slug]=''
  }
  set('settings',s);return visibleSettings()
 })
},'name author intro links about projects homeProjects url cover icon notFound')
const fields='title body slug cat tags live draft pin page root cover revision'
const must=p=>p||fail('记录不存在',404)
GET('/posts','文章分页',({query})=>listing(query))
GET('/taxonomy','分类和标签',taxonomy)
POST('/taxonomy/{id}','新增分类或标签',({id,body})=>db.transaction(()=>updateTerm(id,null,str(body.name,500,true)))(),'name')
PATCH('/taxonomy/{id}','重命名分类或标签',({id,body})=>publish(()=>updateTerm(id,str(body.name,500,true),str(body.next,500,true))),'name next')
DELETE('/taxonomy/{id}','解除关联并删除分类或标签',({id,body})=>publish(()=>updateTerm(id,str(body.name,500,true),null)),'name')
GET('/navigation','导航顺序和目标',navigation)
PATCH('/navigation','保存导航与显示顺序',({body})=>publish(()=>{
 const items=validateMenu(body.items)
 if(items.some(t=>t.post&&!one('SELECT id FROM posts WHERE id=? UNION SELECT id FROM trash WHERE id=?',t.post,t.post)))fail('导航关联内容已删除')
 set('settings',{...settings(),navigation:items});return items
}),'items')
GET('/navigation/targets','文章和页面链接',()=>all('SELECT p.id,p.slug,c.page,c.title,p.live FROM posts p JOIN catalog c USING(id) ORDER BY updated DESC').map(p=>({id:p.id,title:p.title,page:!!p.page,live:!!p.live,url:path(p)})))
GET('/logs','分页查询操作日志',({query})=>{
 flushViews()
 const offset=Number(query.get('offset')||0),limit=10
 if(!Number.isSafeInteger(offset)||offset<0)fail('分页参数错误')
 const args=[],where=['1']
 for(const key of ['source','method'])if(query.get(key)){where.push(key+'=?');args.push(query.get(key))}
 const before=Number(query.get('before')||0)
 if(!Number.isSafeInteger(before)||before<0)fail('分页参数错误')
 if(before){where.push('id<=?');args.push(before)}
 if(query.get('q')){where.push("instr(lower(action||' '||target||' '||path||' '||actor),lower(?))>0");args.push(query.get('q'))}
 const sql=' FROM audit WHERE '+where.join(' AND ')
 return {items:all('SELECT *'+sql+' ORDER BY id DESC LIMIT ? OFFSET ?',...args,limit,offset),total:one('SELECT count(*) n'+sql,...args).n,limit,offset}
})
GET('/posts/{id}','文章及未发布的修改',({id})=>must(getPost(id)))
function write({id,body}){
 const prev=id&&must(getPost(id))
 const op=()=>{const result=writePost(id,body);emit('post.saved',{id:result.id,live:result.live});return result}
 return body.draft===true||(!prev?.live&&!body.live)?db.transaction(op)():publish(op,id)
}
POST('/posts','新建文章，默认草稿',write,fields)
PATCH('/posts/{id}','保存草稿、更新、发布或撤回',write,fields)
GET('/posts/{id}/versions','最近 30 个版本',({id})=>all('SELECT id,rev,doc FROM versions WHERE post=? ORDER BY id DESC',id).map(v=>({...v,doc:JSON.parse(v.doc)})))
POST('/posts/{id}/versions/restore','恢复为草稿',({id,body})=>{
 const doc=JSON.parse(must(one('SELECT doc FROM versions WHERE post=? AND id=?',id,body.version)).doc)
 return write({id,body:{...doc,revision:body.revision,draft:true}})
},'version revision')
DELETE('/posts/{id}','移至回收站',({id})=>publish(()=>{
 const p=must(getPost(id)),ids=all('SELECT id FROM comments WHERE post=?',id).map(c=>c.id)
 run('INSERT INTO trash VALUES(?,?,?)',id,stamp(),JSON.stringify({p,ids}))
 run('DELETE FROM posts WHERE id=?',id);return {ok:true}
},id))
GET('/trash','回收站',()=>all('SELECT id,deleted,data FROM trash ORDER BY deleted DESC').map(({id,deleted,data})=>({id,deleted,title:JSON.parse(data).p.title})))
DELETE('/trash/{id}','永久删除',({id})=>db.transaction(()=>{
 const {ids}=JSON.parse(must(one('SELECT data FROM trash WHERE id=?',id)).data)
 for(const i of ids)run('DELETE FROM comments WHERE id=? AND post IS NULL',i)
 const s=settings();s.navigation=s.navigation.filter(t=>t.post!==id);set('settings',s)
 run('DELETE FROM versions WHERE post=?',id);run('DELETE FROM trash WHERE id=?',id);return {ok:true}
})())
POST('/trash/{id}','恢复为草稿并重新关联评论',({id})=>publish(()=>{
 const {p,ids}=JSON.parse(must(one('SELECT data FROM trash WHERE id=?',id)).data)
 const next=writePost(null,{...(p.copy||p),live:false})
 const s=settings();s.navigation=s.navigation.map(t=>t.post===id?{...t,post:next.id}:t);set('settings',s)
 for(const i of ids)run('UPDATE comments SET post=? WHERE id=? AND post IS NULL',next.id,i)
 run('UPDATE versions SET post=? WHERE post=?',next.id,id);run('DELETE FROM trash WHERE id=?',id);return next
}))
GET('/schedule','发布计划',()=>all('SELECT * FROM schedule'))
PATCH('/posts/{id}/schedule','设置发布时间，毫秒时间戳，0 取消',({id,body})=>{
 const p=must(getPost(id)),due=body.due
 if(due===0)run('DELETE FROM schedule WHERE post=?',id)
 else{
  if(!Number.isSafeInteger(due)||due<=Date.now()||due>8640000000000000)fail('请设置未来的时间')
  if(!(p.copy||p).title||!(p.copy||p).body.trim())fail('请填写标题和正文')
  run('INSERT OR REPLACE INTO schedule(post,due) VALUES(?,?)',id,due)
 }
 return {ok:true}
},'due')
function scheduled(){
 for(const {post} of all('SELECT post FROM schedule WHERE due<=? AND error IS NULL',Date.now())){
  try{const p=write({id:post,body:{live:true}});record({source:'系统',method:'PATCH',path:'/posts/'+post,action:'定时发布',target:p.title},200)}catch(e){record({source:'系统',method:'PATCH',path:'/posts/'+post,action:'定时发布'},e.status||500);run('UPDATE schedule SET error=? WHERE post=?',e.status?e.message:'发布失败',post)}
 }
}
setInterval(scheduled,10000).unref()
POST('/preview','预览 Markdown',({body})=>({html:markdown(body.body)}),'body')
POST('/rebuild','重建静态缓存',()=>publish(()=>({ok:true})))
GET('/markdown.zip','Markdown 批量导出',()=>new Response(zip(posts().map(p=>[p.slug+'.md',Buffer.from((p.copy||p).body)])),{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename=articles.zip','Cache-Control':'no-store'}}))
GET('/export','导出文章与站点设置',exported)
GET('/snapshot','下载文章、评论、图片和站点设置',()=>{
 if(one('SELECT coalesce(sum(length(bytes)),0) n FROM media').n>3932160)fail('图片较多，请使用 backup.js 完整备份',413)
 const data=snapshot()
 if(Buffer.byteLength(JSON.stringify(data))+64>5242880)fail('内容快照超过 5 MiB，请使用 backup.js 完整备份',413)
 return data
})
POST('/restore','事务恢复内容快照',({body})=>publish(()=>{const result=restore(body);syncMedia();return result}),'format confirm settings posts comments media')
POST('/import','追加导入文章，默认草稿',({body})=>{
 if(!Array.isArray(body.posts)||body.posts.length>500)fail('请提供最多 500 篇文章')
 return publish(()=>({ids:body.posts.map(importPost)}))
},'posts')
GET('/backups','备份文件及策略',archives)
PATCH('/backups','配置每日备份',({body})=>policy(body),'password daily images cloud days')
POST('/backups','创建加密备份',()=>backup(local))
GET('/backups/file','下载加密备份',({query})=>downloadArchive(query.get('name')))
POST('/backups/restore','校验备份，确认后恢复内容',({body})=>recover(body,local),'name password confirm')
GET('/status','系统状态',()=>{
 const stats=one('SELECT coalesce(sum(hits),0) pv,count(distinct visitor) uv FROM stats WHERE day=?',today())
 return {...perf,...stats,version:spec.info.version,uptime:process.uptime(),rss:process.memoryUsage().rss,db:one('PRAGMA page_count').page_count*one('PRAGMA page_size').page_size,app:['app.js','store.js','admin/style.css','admin/app.js','admin/index.html','themes/cactus/layout.html','themes/cactus/style.css'].reduce((n,f)=>n+statSync(new URL('./'+f,import.meta.url)).size,0),backup:get('backupLast'),mail:mailSettings(),provider:storage().provider,plans:all('SELECT s.*,c.title FROM schedule s JOIN catalog c ON c.id=s.post')}
})
POST('/status/storage','测试当前存储写入和读取',async()=>{
 const c=read()
 if(c.provider==='local'){one('SELECT count(*) FROM media');return {ok:true}}
 const key=(c.prefix?c.prefix+'/':'')+'probe-'+random(),body=Buffer.from('MiniBlog')
 try{
  const put=await objectRequest(c,key,'PUT',body,'application/octet-stream');await put.body?.cancel();if(!put.ok)fail('没有写入权限',502)
  const check=await objectRequest(c,key,'GET');if(!check.ok||await check.text()!=='MiniBlog')fail('读取校验失败',502)
  const clean=await objectRequest(c,key,'DELETE');await clean.body?.cancel();return {ok:true,clean:clean.ok}
 }catch(e){if(e.status)throw e;fail('存储连接失败',502)}
})
GET('/settings/mail','邮件通知配置',mailSettings)
PATCH('/settings/mail','配置 SMTP',({body})=>saveMail(body),'enabled host port secure user password from owner ownerTemplate replyTemplate')
GET('/mail/log','最近 100 次评论通知',()=>all('SELECT * FROM mailLog ORDER BY id DESC'))
POST('/mail/log/{id}/retry','重新发送失败的通知',({id})=>{
 const m=must(one('SELECT * FROM mailLog WHERE id=? AND failed=1',id))
 if(!enqueue(m.c,m.r))fail('请启用邮件通知');run('UPDATE mailLog SET failed=0 WHERE id=?',id);return {ok:true}
})
POST('/settings/mail/test','发送测试邮件到站长邮箱',({ip})=>{limit(ip+'mail',4);return testMail()})
GET('/media','媒体库与引用',library)
GET('/settings/image','压缩设置',()=>({kb:get('imageLimit')??1000}))
PATCH('/settings/image','压缩目标 KB，0 为原图',({body})=>{if(!Number.isInteger(body.kb)||body.kb!==0&&(body.kb<50||body.kb>1000))fail('请选择原图或 50 到 1000 KB');set('imageLimit',body.kb);return {ok:true}},'kb')
POST('/media/cleanup','移除未引用图片，保留云端原件',({body})=>db.transaction(()=>forget(body.ids))(),'ids')
POST('/media/{id}/stage','迁移第一步，校验并暂存到本地',({id})=>stage(id,local))
POST('/media/{id}/move','迁移到当前存储并更新链接',async({id})=>{
 const m=must(one('SELECT * FROM library WHERE id=?',id))
 const bytes=one('SELECT bytes FROM media WHERE file=?',m.file)?.bytes||fail('请先在原存储暂存图片',409)
 const {url}=await upload(Buffer.from(bytes),local,true)
 return publish(()=>swapMedia(id,url))
})
POST('/media/{id}/replace','替换图片并更新引用',({id,body})=>publish(()=>swapMedia(id,body.url)),'url')
GET('/settings/storage','图片存储配置（不返回密钥）',storage)
PATCH('/settings/storage','配置图片上传目标',({body})=>configureStorage(body,local),'provider endpoint region bucket publicUrl prefix virtualHostedStyle accessKeyId secretAccessKey')
POST('/media','上传 PNG、JPEG、WebP 或 GIF，原图上限 20 MiB，超过 1 MB 的静态图自动转为不超过 1 MB 的 WebP，超限动图返回 413',({bytes})=>upload(bytes,local)).requestBody={required:true,content:{'application/octet-stream':{schema:{type:'string',format:'binary'}}}}
for(const kind of ['themes','extensions']){
 const base='/'+kind,isTheme=kind=='themes'
 GET(base,'列出'+(isTheme?'主题':'插件'),()=>packs(kind))
 GET(base+'/{id}','扩展清单和配置',({id})=>pack(kind,id))
 POST(base,'安装 JSON 或 ZIP 扩展',({body,bytes})=>{
  const p=validate(kind,bytes?unpack(kind,bytes):body)
  if(packs(kind).some(x=>x.id==p.id))fail('扩展已安装',409)
  put(kind,p,false)
  return p
 },'id name description').requestBody.content['application/zip']={schema:{type:'string',format:'binary'}}
 GET(base+'/{id}/settings','读取扩展设置',({id})=>pack(kind,id).settings)
 PATCH(base+'/{id}/settings','按字段更新配置',({id,body})=>publish(()=>configure(kind,id,body)),' ')
 DELETE(base+'/{id}','卸载未启用的扩展',({id})=>{
  const item=pack(kind,id)
  if(item.active||item.builtin)fail('请先停用，内置扩展不可删除',409)
  run('DELETE FROM packs WHERE kind=? AND id=?',kind,id)
  return {ok:true}
 })
 if(isTheme){
  POST(base+'/{id}/activate','启用主题',({id})=>publish(()=>{
   pack(kind,id)
   run("UPDATE packs SET active=(id=?) WHERE kind='themes'",id)
   set('settings',{...settings(),theme:id})
   return {ok:true}
  }))
  GET(base+'/{id}/preview','主题预览',({id})=>{
   pack(kind,id)
   return new Response(previewTheme(id),{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})
  })
 }else for(const op of ['enable','disable'])POST(base+'/{id}/'+op,'切换插件状态',({id})=>publish(()=>{
  const item=pack(kind,id)
  if(item.active!==(op=='enable')){
   put(kind,item,op=='enable')
   lifecycle(id,op)
  }
  return {ok:true}
 }))
}
const enabled=id=>{
 const p=pack('extensions',id)
 if(!p.active)fail('插件未启用',404)
 return p
}
GET('/plugins/comments','评论管理',({query})=>{enabled('comments');return query.size?listing(query,true):comments()})
POST('/plugins/comments','提交留言',({body,ip,form})=>{
 const cfg=enabled('comments') 
 limit(ip+'comments',8)
 const p=must(getPost(Number(body.post)))
 if(!p.live)fail('文章不可评论',404)
 const author=str(body.author,48,true).trim(),text=str(body.text,1500,true).trim()
 const terms=(cfg.settings.blocked||'').toLowerCase().split(/[,，\n]/).map(t=>t.trim()).filter(Boolean)
 if(terms.some(t=>(author+' '+text).toLowerCase().includes(t)))fail('评论含有受限词，请修改后提交')
 if(one('SELECT id FROM comments WHERE post=? AND author=? AND text=?',p.id,author,text))fail('相同评论已提交',409)
 const pending=cfg.settings.moderate||!!(cfg.settings.filter&&((text.match(/https?:/gi)||[]).length>2||/(.)\1{12}/u.test(text)))
 if(!form&&body.subscribe!=null&&typeof body.subscribe!=='boolean')fail('通知选项无效')
 const address=email(body.email)
 const subscribed=form?body.subscribe!=='off':body.subscribe!==false
 const randomAvatar=form?body.randomAvatar!=='off':body.randomAvatar??true
 if(typeof randomAvatar!=='boolean')fail('头像选项无效')
 const avatar=randomAvatar?Math.floor(Math.random()*256):null
 const op=()=>{
  const id=run('INSERT INTO comments(post,author,text,date,pending,email,avatar) VALUES(?,?,?,?,?,?,?)',p.id,author,text,stamp(),+pending,address,avatar).lastInsertRowid
  if(address&&!subscribed)run("UPDATE comments SET email='' WHERE id=?",id)
  enqueue(id);emit('comment.created',{id,post:p.id,pending});return id
 }
 const id=pending?db.transaction(op)():publish(op,p.id)
 return form?new Response(null,{status:303,headers:{location:path(p)+'#sent'}}):{id,pending}
},'post author text email randomAvatar subscribe',true)
POST('/plugins/comments/{id}/reply','站长回复评论',({id,body})=>{
 enabled('comments')
 const c=must(one('SELECT * FROM comments WHERE id=?',id))
 if(c.pending||!getPost(c.post)?.live)fail('请先通过评论审核并确认文章已发布',409)
 const replies=JSON.parse(c.replies),reply={text:str(body.text,1500,true).trim(),date:stamp()}
 return publish(()=>{
  replies.push(reply)
  run('UPDATE comments SET replies=? WHERE id=?',JSON.stringify(replies),id)
  return {...reply,queued:!!c.email&&enqueue(id,replies.length-1)}
 },c.post)
},'text')
function moderate({id,body,method}){
 enabled('comments')
 const c=must(one('SELECT post FROM comments WHERE id=?',id))
 return publish(()=>{
  if(method=='DELETE')run('DELETE FROM comments WHERE id=?',id)
  else if(typeof body.pending=='boolean')run('UPDATE comments SET pending=? WHERE id=?',+body.pending,id)
  else fail('pending 必须为布尔值')
  return {ok:true}
 },c.post)
}
PATCH('/plugins/comments/{id}','审核评论',moderate,'pending')
DELETE('/plugins/comments/{id}','删除评论',moderate)
GET('/plugins/analytics','最近 30 天的每日统计',()=>{
 enabled('analytics')
 return {daily:all("SELECT day,sum(hits) pv,count(distinct visitor) uv FROM stats WHERE day>=date(?,'-29 day') GROUP BY day ORDER BY day DESC",today()),top:all("SELECT path,sum(hits) pv FROM stats WHERE day>=date(?,'-29 day') GROUP BY path ORDER BY pv DESC LIMIT 10",today())}
})
GET('/plugins/analytics/hit','统计像素',({ip,query,req})=>{
 enabled('analytics')
 const url=query.get('path')
 if(!lookup(url)?.type.startsWith('text/html'))fail('页面不存在',404)
 if(req.headers.get('DNT')!='1')run('INSERT INTO stats VALUES(?,?,?,1) ON CONFLICT DO UPDATE SET hits=hits+1',today(),url,sha(get('salt')+today()+ip+req.headers.get('user-agent')).slice(0,20))
 return new Response(Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==','base64'),{headers:{'content-type':'image/gif','cache-control':'no-store'}})
},'',true)
GET('/plugins/{id}','读取已启用插件的接口',({id})=>enabled(id))
PATCH('/plugins/{id}','更新已启用插件的字段',({id,body})=>{enabled(id);return publish(()=>configure('extensions',id,body))},' ')
const perf={requests:0,hits:0,bytes:0,time:0}
function serve(req,file,status=200){
 const accept=req.headers.get('accept-encoding')||''
 const allows=name=>accept.split(',').some(x=>{const [k,q]=x.trim().split(';');return k===name&&(!q||Number(q.split('=')[1])>0)})
 const gzip=file.gzip&&allows('gzip')
 const enc=file.br&&(!gzip||file.br.length<file.gzip.length)&&allows('br')?'br':gzip?'gzip':''
 const body=enc==='br'?file.br:enc?file.gzip:file.raw
 const immutable=req.url.endsWith('?v='+file.etag.slice(1,13))&&['text/css; charset=utf-8','text/javascript; charset=utf-8'].includes(file.type)
 const headers={'Content-Type':file.type,'Cache-Control':immutable?'public,max-age=31536000,immutable':'no-cache',ETag:file.etag,Vary:'Accept-Encoding'}
 if(enc)headers['Content-Encoding']=enc
 if(req.headers.get('if-none-match')===file.etag&&status===200)return new Response(null,{status:304,headers})
 headers['Content-Length']=String(body.length)
 return new Response(req.method=='HEAD'?null:body,{headers,status})
}
await loadModules(route)
function declared(method,url){
 if(!['GET','PATCH'].includes(method)||!url.startsWith('/plugins/'))return
 const entry=endpoints().find(e=>e.url===url)
 if(!entry||method==='PATCH'&&!entry.write)return
 return {fn:({body})=>{
  const current=enabled(entry.id)
  if(Object.keys(body).some(k=>!Object.hasOwn(entry.fields,k)))fail('字段未授权')
  const p=method==='PATCH'?publish(()=>configure('extensions',current.id,body)):current
  return Object.fromEntries(Object.keys(entry.fields).map(k=>[k,p.settings[k]]))
 }}
}
db.exec('CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,time INTEGER,source TEXT,actor TEXT,method TEXT,path TEXT,action TEXT,target TEXT,status INTEGER)')
const pendingViews=[]
function flushViews(){
 if(!pendingViews.length)return
 db.transaction(()=>{for(const [a,status] of pendingViews)record(a,status)})();pendingViews.length=0
}
setInterval(flushViews,500).unref()
process.on('exit',flushViews)
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{flushViews();process.exit(0)})
function record(a,status){
 try{run('INSERT INTO audit(time,source,actor,method,path,action,target,status) VALUES(?,?,?,?,?,?,?,?)',a.time||Date.now(),a.source,a.actor||'',a.method,a.path.slice(0,400),String(a.action).slice(0,160),String(a.target||'').slice(0,240),status)}catch(e){console.error('日志写入失败',e.message)}
}
publish();scheduled();autoBackup(local)
async function handle(req,server,a){
 const url=new URL(req.url),key=url.pathname,method=req.method
 const header=k=>req.headers.get(k)
 if(local&&!['127.0.0.1:'+port,'localhost:'+port].includes(header('host')))fail('请使用本机地址',403)
 if(method=='GET'||method=='HEAD'){
  if(key=='/favicon.ico')return new Response(null,{status:204})
  if(key=='/admin')return new Response(null,{status:302,headers:{location:'/admin/'}})
  const file=lookup(key)||files.get(key=='/admin/'?'/admin/index.html':key) 
  if(key==='/search')return serve(req,searchPage(url.searchParams.get('q')||''))
  if(file){perf.hits++;return serve(req,file,key==='/404'?404:200)}
  if(key.startsWith('/media/')){
   const alias=one('SELECT dest FROM aliases WHERE url=?',key)
   if(alias)return new Response(null,{status:302,headers:{location:alias.dest,'Cache-Control':'no-store'}})
   if(url.searchParams.has('w')){const res=await variant(key,Number(url.searchParams.get('w')),local);if(res)return res}
  }
  if(key.startsWith('/media/cloud/'))return cloudImage(key.slice(13),method,local)
  if(key.startsWith('/media/')){
   const m=must(one('SELECT * FROM media WHERE file=?',key.slice(7)))
   return new Response(m.bytes,{headers:{'Content-Type':m.mime,'Cache-Control':'public,max-age=86400','Content-Length':String(m.bytes.length)}})
  }
 }
 if(!key.startsWith(api+'/'))return serve (req,lookup('/404'),404)
 const endpoint=key.slice(api.length)
 const r=routes.find(x=>x.method==method&&x.re.test(endpoint))||declared(method,endpoint)
 a.action=r?.summary||'调用接口'
 if(!r)fail('接口不存在',404)
 const user=r.open&&endpoint!='/auth/me'?null:identity(req)
 if(user)a.actor=(user.session?'管理员 #':'令牌 #')+user.id
 if(!r.open&&!user)fail('请先登录',401)
 const unsafe=method!='GET'
 const source=header('origin')
 if(unsafe&&source&&source!==(local?url.origin:origin))fail('请求来源不匹配',403)
 if(unsafe&&!source&&header('sec-fetch-site')&&header('sec-fetch-site')!='same-origin')fail('请在本站操作',403)
 const content=header('content-type')||''
 const form=content.startsWith('application/x-www-form-urlencoded')&&endpoint=='/plugins/comments'
 let body={},bytes
 if(unsafe&&req.body){
  let input=req
  if(endpoint!='/media'&&Number(header('content-length'))>5242880)fail('请求体超过 5 MiB',413)
  if(endpoint!='/media'&&!header('content-length')){
   const data=await req.arrayBuffer()
   if(data.byteLength>5242880)fail('请求体超过 5 MiB',413)
   input=new Response(data)
  }
  if(form)body=Object.fromEntries(new URLSearchParams(await input.text()))
  else if(endpoint=='/media'||content.startsWith('application/zip')&&['/extensions','/themes'].includes(endpoint))bytes=Buffer.from(await input.arrayBuffer())
  else if(content.startsWith('application/json')){
   try{body=await input.json()}catch{fail('JSON 格式错误')}
   if(!body||Array.isArray(body)||typeof body!='object')fail('需要 JSON 对象')
  }else fail('请使用 application/json',415)
 }
 const raw=r.re?.exec(endpoint)[1]
 const id=raw&&/^\d+$/.test(raw)?Number(raw):raw
 if(!r.open&&unsafe&&!identity(req))fail('会话已过期',401)
 const peer=server.requestIP(req)?.address||'local'
 const ip=process.env.BLOG_PROXY===peer&&isIP(header('x-real-ip')||'')?header('x-real-ip'):peer
 if(endpoint.startsWith('/posts/')&&id){
  const p=one('SELECT title,page FROM catalog WHERE id=?',id)
  if(p)a.target=(p.page?'页面':'文章')+' #'+id+' '+p.title
 }
 if(endpoint.startsWith('/trash/')&&id)a.target='#'+id+' '+(JSON.parse(one('SELECT data FROM trash WHERE id=?',id)?.data||'null')?.p.title||'')
 if(endpoint.startsWith('/taxonomy/'))a.target=(id==='category'?'分类 ':'标签 ')+[body.name,body.next].filter(x=>typeof x==='string').join(' → ')
 if(endpoint==='/media/cleanup'&&Array.isArray(body.ids))a.target=body.ids.filter(Number.isSafeInteger).slice(0,100).join(', ')
 if(method==='PATCH'&&/^\/posts\/\d+$/.test(endpoint))a.action=body.draft?'保存草稿':body.live===true?'发布或更新':body.live===false?'撤回':'修改内容'
 const result=await r.fn({req,ip,query:url.searchParams,method,body,bytes,id,user,form})
 if(endpoint==='/media'&&method==='POST')a.target=result.url.split('/').pop()
 if(endpoint==='/posts'&&method==='POST')a.action=result.page?'新建页面':'新建文章'
 if(result?.revision&&result.id)a.target=(result.page?'页面':'文章')+' #'+result.id+' '+(result.copy||result).title
 if(endpoint==='/auth/login')a.actor='管理员'
 if(method==='GET'&&endpoint==='/posts')a.action=url.searchParams.get('page')==='1'?'查询页面':'查询文章'
 if(method==='GET'&&endpoint==='/taxonomy')a.action='查询分类和标签'
 return result instanceof Response?result:json(result)
}
const server=Bun.serve({hostname:host,port,maxRequestBodySize:20*1024*1024,async fetch(req,server){
 const path=new URL(req.url).pathname,isApi=path.startsWith(api+'/')
 const a={time:Date.now(),source:isApi?req.headers.has('authorization')?'API':req.headers.get('X-MiniBlog')==='admin'?'后台':'API':'前台',method:req.method,path,action:'访问页面'}
 let status=500
 try{
  const start=performance.now(),res=await handle(req,server,a)
  status=res.status
  perf.time+=performance.now()-start;perf.requests++;if(req.method!=='HEAD')perf.bytes+=Number(res.headers.get('content-length')||0)
  const admin=new URL(req.url).pathname.startsWith('/admin/')
  res.headers.set('Content-Security-Policy',`default-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; img-src 'self' https:; style-src 'self' 'unsafe-inline'; ${admin?"script-src 'self'; connect-src 'self'":""}`)
  res.headers.set('X-Content-Type-Options','nosniff')
  res.headers.set('Referrer-Policy','same-origin')
  return res
 }catch(e){
  status=e.status||500
  if(!e.status)console.error(e)
  return json({error:{message:e.status?e.message:'服务内部错误',code:e.status||500,buckets:e.buckets}},e.status||500)
 }finally{
  if(isApi&&path!==api+'/plugins/analytics/hit')record(a,status)
  else if(isApi||path==='/search'||path==='/admin/'||lookup(path)?.type.startsWith('text/html')){
   pendingViews.push([a,status]);if(pendingViews.length>=250)flushViews()
  }
 }
}})
console.log('MiniBlog',server.url.href)

