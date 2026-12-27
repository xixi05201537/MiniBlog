import {Database} from 'bun:sqlite'
import {mkdirSync} from 'node:fs'
export const folder=process.env.BLOG_DATA||'data'
mkdirSync(folder,{recursive:true})
export const db=new Database(folder+'/blog.sqlite',{create:true,strict:true})
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY AUTOINCREMENT,slug TEXT UNIQUE NOT NULL,live INTEGER NOT NULL,updated INTEGER NOT NULL,doc TEXT NOT NULL,copy TEXT);
CREATE INDEX IF NOT EXISTS published ON posts(live,updated);
CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY AUTOINCREMENT,post INTEGER REFERENCES posts ON DELETE SET NULL,author TEXT,text TEXT,date TEXT,pending INTEGER);
CREATE INDEX IF NOT EXISTS thread ON comments(post,pending);
CREATE TABLE IF NOT EXISTS auth(id INTEGER PRIMARY KEY AUTOINCREMENT,digest TEXT UNIQUE,name TEXT,expires INTEGER,session INTEGER);
CREATE TABLE IF NOT EXISTS media(file TEXT PRIMARY KEY,mime TEXT,bytes BLOB);
CREATE TABLE IF NOT EXISTS packs(kind TEXT,id TEXT,doc TEXT,active INTEGER,PRIMARY KEY(kind,id));
CREATE TABLE IF NOT EXISTS stats(day TEXT,path TEXT,visitor TEXT,hits INTEGER,PRIMARY KEY(day,path,visitor));`)
export const run=(s,...v)=>db.query(s).run(...v)
export const one=(s,...v)=>db.query(s).get(...v)
export const all=(s,...v)=>db.query(s).all(...v)
import {createCipheriv,createDecipheriv,randomBytes,createHash} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
const keyFile=folder+'/.vault'
if(!existsSync(keyFile)&&!process.env.BLOG_KEY){
 if(one("SELECT 1 FROM kv WHERE v LIKE 'sealed:%'"))throw Error('请恢复原 .vault 或 BLOG_KEY')
 writeFileSync(keyFile,randomBytes(32),{flag:'wx',mode:0o600})
}
const master=createHash('sha256').update(process.env.BLOG_KEY||readFileSync(keyFile)).digest()
export function seal(bytes,key=master,context='archive'){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
 cipher.setAAD(Buffer.from(context))
 const body=Buffer.concat([cipher.update(bytes),cipher.final()])
 return Buffer.concat([iv,cipher.getAuthTag(),body])
}
export function openSeal(buf,key=master,context='archive'){
 const cipher=createDecipheriv('aes-256-gcm',key,buf.subarray(0,12))
 cipher.setAAD(Buffer.from(context));cipher.setAuthTag(buf.subarray(12,28))
 return Buffer.concat([cipher.update(buf.subarray(28)),cipher.final()])
}
export function get(k){
 const v=one('SELECT v FROM kv WHERE k=?',k)?.v??'null'
 return JSON.parse(v.startsWith('sealed:')?openSeal(Buffer.from(v.slice(7),'base64'),master,k).toString():v)
}
export function set(k,v){
 const value=JSON.stringify(v)
 run('INSERT OR REPLACE INTO kv VALUES(?,?)',k,['smtp','imageStorage','archiveConfig'].includes(k)?'sealed:'+seal(Buffer.from(value),master,k).toString('base64'):value)
}
for(const k of ['smtp','imageStorage'])if(get(k)&&!one('SELECT v FROM kv WHERE k=?',k).v.startsWith('sealed:'))set(k,get(k))
export const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})}
export function str(v,max=100,required=false){
 if(typeof v!='string'||v.length>max||required&&!v.trim())fail('文本为空或超过 '+max+' 字符')
 return v
}
const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:process.env.BLOG_TZ||'Asia/Shanghai',dateStyle:'short',timeStyle:'medium'})
export const stamp=()=>clock.format(new Date()).slice(0,16)
export const today=()=>stamp().slice(0,10)
export const sha=s=>new Bun.CryptoHasher('sha256').update(s).digest('hex')
export const random=()=>Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex')
export const settings=()=>get('settings')
export const getPost=id=>unpack(one('SELECT * FROM posts WHERE id=?',id))
function unpack(p){
 if(!p)return null
 return {...JSON.parse(p.doc),id:p.id,live:!!p.live,copy:p.copy?JSON.parse(p.copy):null,revision:p.updated}
}
export const posts=(live=false)=>all('SELECT * FROM posts '+(live?'WHERE live=1 ':'')+'ORDER BY updated DESC,id DESC').map(unpack)
const columns=all('PRAGMA table_info(comments)').map(c=>c.name)
for(const [key,type] of Object.entries({email:"TEXT NOT NULL DEFAULT ''",avatar:'INTEGER',replies:"TEXT NOT NULL DEFAULT '[]'"})){
 if(!columns.includes(key))db.exec('ALTER TABLE comments ADD COLUMN '+key+' '+type)
}
export function email(value){
 const v=str(value??'',254).trim()
 if(v&&(!/^[a-z0-9_+%'-]+(?:[.][a-z0-9_+%'-]+)*@[a-z0-9-]+(?:[.][a-z0-9-]+)+$/i.test(v)||v.split('@')[0].length>64))fail('邮箱格式不正确')
 return v
}
const expand=c=>({...c,replies:JSON.parse(c.replies)})
export const comments=()=>all('SELECT * FROM comments ORDER BY id DESC').map(expand)
// Keep list queries independent of article and draft body size.
db.exec(`CREATE TABLE IF NOT EXISTS catalog(
 id INTEGER PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
 title TEXT,cat TEXT,tags TEXT,labels TEXT,date TEXT,pin INTEGER,page INTEGER);
 CREATE INDEX IF NOT EXISTS cat_index ON catalog(cat);
 CREATE INDEX IF NOT EXISTS revised ON posts(updated,id);
 CREATE INDEX IF NOT EXISTS moderation ON comments(pending,id)`)
export const labels=s=>[...new Set(s.split(/[,，\s]+/).filter(Boolean))]
function indexPost(id,p){
 run('INSERT OR REPLACE INTO catalog VALUES(?,?,?,?,?,?,?,?)',id,p.title,p.cat,p.tags,JSON.stringify(labels(p.tags)),p.date,+p.pin,+p.page)
}
db.transaction(()=>{
 for(const p of db.query('SELECT id,doc FROM posts WHERE id NOT IN (SELECT id FROM catalog)').iterate())indexPost(p.id,JSON.parse(p.doc))
})()
export const summary=()=>all('SELECT c.*,p.slug FROM catalog c JOIN posts p USING(id) WHERE p.live=1')
export function taxonomy(){
 const groups=[new Map(),new Map()]
 for(const p of all('SELECT id,title,cat,labels FROM posts JOIN catalog USING(id) ORDER BY updated DESC,id DESC')){
  function add(i,name){
   const g=groups[i]
   if(!g.has(name))g.set(name,{name,count:0,id:p.id,title:p.title})
   g.get(name).count++
  }
  if(p.cat)add(0,p.cat)
  for(const tag of JSON.parse(p.labels))add(1,tag)
 }
 for(const [i,items] of (settings().terms||[[],[]]).entries())for(const name of items)if(!groups[i].has(name))groups[i].set(name,{name,count:0,id:null,title:''})
 return groups.map(g=>[...g.values()])
}
export function listing(query,comment=false){
 const num=(key,d,min,max)=>{
  const n=Number(query.get(key)??d)
  if(!Number.isSafeInteger(n)||n<min||n>max)fail(key+' 参数无效')
  return n
 }
 const offset=num('offset',0,0,2147483647),limit=num('limit',100,1,500)
 const flag=comment?'pending':'live',selected=query.get(flag)
 if(selected!=null&&!['0','1'].includes(selected))fail(flag+' 参数无效')
 const where=[],args=[],term=query.get('q')?.trim()
 let from=comment?'comments p LEFT JOIN catalog c ON c.id=p.post':'posts p JOIN catalog c ON p.id=c.id'
 if(term){
  const fields=comment?"p.author||' '||p.text||' '||coalesce(c.title,'')":"c.title||' '||c.tags||' '||json_extract(p.doc,'$.body')"
  where.push('instr(lower('+fields+'),lower(?))>0');args.push(term)
 }
 if(!comment){
  if(query.get('cat')){where.push('c.cat=?');args.push(query.get('cat'))}
  if(query.get('tag')){where.push('EXISTS(SELECT 1 FROM json_each(c.labels) WHERE value=?)');args.push(query.get('tag'))}
 }
 const kind=comment?null:query.get('page')
 if(kind!==null){
  if(!['0','1'].includes(kind))fail('page 参数无效')
  where.push('c.page=?');args.push(+kind)
 }
 const counts=[0,0,0]
 for(const r of all('SELECT '+flag+' f,count(*) n FROM '+(comment?'comments':kind===null?'posts':'posts JOIN catalog USING(id) WHERE page='+kind)+' GROUP BY '+flag)){
  counts[0]+=r.n;counts[r.f?1:2]=r.n
 }
 if(selected!=null){where.push('p.'+flag+'=?');args.push(+selected)}
 from+=' WHERE '+(where.join(' AND ')||'1')
 const total=where.length?one('SELECT count(*) n FROM '+from,...args).n:counts[0]
 const order=query.get('order')=='asc'?' ASC':' DESC',brief=query.get('view')=='summary'
 const fields=comment?'p.*,c.title':brief?"p.id,p.live,p.updated,ltrim(p.slug,'/') slug,substr(p.slug,1,1)='/' root,p.copy IS NOT NULL modified,c.title,c.cat,c.tags,c.date,c.pin,c.page":'p.*'
 const rows=all('SELECT '+fields+' FROM '+from+' ORDER BY '+(comment?'':'p.updated'+order+',')+'p.id'+order+' LIMIT ? OFFSET ?',...args,limit,offset)
 const items=comment?rows.map(expand):brief?rows.map(({updated,modified,...p})=>({...p,live:!!p.live,root:!!p.root,page:!!p.page,pin:!!p.pin,revision:updated,modified:!!modified})):rows.map(unpack)
 return {items,total,counts,offset,limit}
}
function isoDay(v){
 if(typeof v!='string'||!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)fail('文章日期无效')
 return v
}
export function importPost(p){
 if(!p||typeof p!='object'||Array.isArray(p)||p.draft===true&&p.live===true)fail('文章格式错误')
 const main=writePost(null,p,true)
 if(p.copy==null)return main.id
 if(!main.live||typeof p.copy!='object'||Array.isArray(p.copy))fail('无效的文章副本')
 writePost(main.id,{...p.copy,draft:true,live:false,revision:main.revision},true)
 return main.id
}
db.exec(`CREATE TABLE IF NOT EXISTS versions(id INTEGER PRIMARY KEY,post INTEGER,rev INTEGER,doc TEXT);
CREATE INDEX IF NOT EXISTS ver ON versions(post,id);
CREATE TABLE IF NOT EXISTS trash(id INTEGER PRIMARY KEY,deleted TEXT,data TEXT);
CREATE TABLE IF NOT EXISTS schedule(post INTEGER PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,due INTEGER,error TEXT)`)
export function writePost(id,input,importing=false){
 for(const k of ['live','pin','page','root','draft'])if(Object.hasOwn(input,k)&&typeof input[k]!='boolean')fail(k+' 必须为布尔值')
 if(input.live&&input.draft)fail('发布和保存草稿不可同时执行')
 if(Array.isArray(input.tags)&&input.tags.some(t=>typeof t!='string'))fail('标签必须是字符串')
 const prev=id?getPost(id):null
 if(id&&!prev)fail('文章不存在',404)
 if(input.revision!=null&&prev&&input.revision!==prev.revision)fail('文章已被其他窗口修改，请复制正文并刷新',409)
 if(prev&&!importing){
  if(input.live&&!input.draft)run('DELETE FROM schedule WHERE post=?',id)
 }
 const draft=input.draft===true
 // Withdrawing uses the most recent draft. Metadata edits never promote its body.
 const preserve=prev?.copy&&!draft&&input.live===undefined
 if(preserve&&['body','title','slug'].some(k=>Object.hasOwn(input,k)&&input[k]!==prev[k]))fail('存在暂存修改，请先保存草稿或明确发布',409)
 const base=prev?.copy&&!preserve?prev.copy:prev
 const value=(k,max)=>str(input[k]??base?.[k]??'',max)
 const slug=value('slug',96).trim()||prev?.slug||random().slice(0,10)
 if(!/^[a-z0-9][a-z0-9_-]*$/i.test(slug))fail('固定链接仅允许英文、数字、短横线和下划线')
 const live=draft?false:input.live??prev?.live??false
 if(typeof live!='boolean')fail('live 必须是布尔值')
 const tags=Array.isArray(input.tags)?str(input.tags.join(' '),500):value('tags',500)
 const doc={slug,title:value('title',160).trim(),body:value('body',500000),cat:value('cat',80).trim(),tags,date:importing&&input.date!==undefined?isoDay(input.date):prev?.live?prev.date:today(),page:!!(input.page??base?.page),pin:!!(input.pin??base?.pin)}
 doc.root=doc.page&&!!(input.root??base?.root)
 if(doc.root&&/^(admin|api|media|writing|search|404|p|page|category|tag)$/i.test(slug))fail('此路径由系统使用，请更换固定链接')
 const key=doc.root?'/'+slug:slug
 if(live&&(!doc.body.trim()&&!doc.root||!doc.title))fail('请填写文章标题和正文')
 doc.cover=value('cover',2048).trim()
 if(doc.cover&&(!/^(https:\/\/|\/(?!\/))/i.test(doc.cover)||/[\s\\]/.test(doc.cover)||!URL.canParse(doc.cover,'https://example.org')))fail('头图请使用 HTTPS 或站内路径')
 if(prev&&!importing){
  const prior=prev.copy||prev
  const same=(p)=>Object.keys(doc).every(k=>doc[k]===(p[k]??(k==='root'?false:'')))
  const copyChanged=preserve&&['pin','page','cat','tags','cover'].some(k=>Object.hasOwn(input,k)&&prior[k]!==doc[k])
  if(draft&&same(prior))return prev
  if(!draft&&live===prev.live&&(!prev.copy||preserve)&&same(prev)&&!copyChanged)return prev
  if(!preserve&&(prior.title!==doc.title||prior.body!==doc.body)){
   run('INSERT INTO versions(post,rev,doc) SELECT id,updated,coalesce(copy,doc) FROM posts WHERE id=?',id)
   run('DELETE FROM versions WHERE post=? AND id NOT IN (SELECT id FROM versions WHERE post=? ORDER BY id DESC LIMIT 30)',id,id)
  }
 }
 const rev=Math.max(Date.now(),(prev?.revision||0)+1)
 if(draft&&prev?.live)run('UPDATE posts SET copy=?,updated=? WHERE id=?',JSON.stringify(doc),rev,id)
 else{
  if(one('SELECT id FROM posts WHERE slug=? AND id<>?',key,id||0))fail('固定链接已被使用',409)
  const data=JSON.stringify(doc)
  let copy=null
  if(preserve){
   const temp={...prev.copy}
   for(const key of ['pin','page','cat','tags','cover'])if(Object.hasOwn(input,key))temp[key]=doc[key]
   copy=JSON.stringify(temp)
  }
  if(prev)run('UPDATE posts SET slug=?,live=?,updated=?,doc=?,copy=? WHERE id=?',key,+live,rev,data,copy,id)
  else id=run('INSERT INTO posts(slug,live,updated,doc) VALUES(?,?,?,?)',key,+live,rev,data).lastInsertRowid
  indexPost(id,doc)
 }
 return getPost(id)
}
if(!settings())db.transaction(()=>{
 set('settings',{name:'MiniBlog',author:'小林',intro:'**你好，我是小林。**\n\n这里记录我的开发笔记、日常阅读和周末散步。喜欢写小而实用的工具，也喜欢把复杂的事情讲清楚。',links:'[文章订阅](/feed.xml)　[站点地图](/sitemap.xml)',about:'我是小林，一名喜欢写作的开发者。欢迎来到我的个人博客。',projects:'- [MiniBlog](/p/welcome)　一个用 Bun 和 SQLite 搭建的小型博客。\n- [写作手册](/p/markdown)　整理常用的 Markdown 排版方法。\n- [阅读清单](/writing)　按时间收录这里的文章。',url:'',theme:'cactus'})
 set('salt',random())
 for(const [slug,title,body,cat,tags] of [
 ['walk','周末走过的那条小路','出门时天刚放晴。沿着河堤往前走，拐过桥，能看见一家小书店。\n\n带了一本笔记本回来，第一页只写了当天的日期。','生活','散步'],
 ['space','给写作留一点空白','写完之后我通常会合上电脑。等第二天再读，第一段往往可以删掉。','随笔','写作'],
 ['sqlite','用 SQLite 整理个人笔记','把标题、正文和最后修改时间放在一张表里，先解决写入和查找的问题。\n\n## 一个简单的查询\n\n    SELECT title FROM notes ORDER BY updated DESC LIMIT 5;','开发','SQLite'],
 ['markdown','Markdown 排版小记','## 从标题开始\n\n用两个井号写小标题，用 **粗体** 标记关键词。\n\n> 引用适合保留原话。\n\n- 写下提纲\n- 完成初稿\n- 预览并发布','开发','Markdown 写作'],
 ['welcome','欢迎来到 MiniBlog','这里是 MiniBlog 的第一篇文章。打开 [管理后台](/admin/)，就可以修改或删除这些示例文章。\n\n## 从一篇草稿开始\n\n点击「写文章」，输入标题和正文。草稿会自动保存，点击发布后读者才能看到更新。','随笔','MiniBlog']
 ])writePost(null,{slug,title,body,cat,tags,live:true})
})()

// Root pages use a leading slash in the unique DB key, independent of /p/ slugs.
export function migratePages(){
 const s=settings()
 if(s.pagesMigrated)return
 for(const [slug,title] of [['projects','项目'],['about','关于']]){
  if(!one('SELECT id FROM posts WHERE slug=?','/'+slug))writePost(null,{title,slug,body:s[slug]||'',page:true,root:true,live:true})
  s[slug]=''
 }
 s.navigation??=navigation()
 s.pagesMigrated=true
 set('settings',s)
}
export function navigation(){
 return settings().navigation??[['首页','/'],['文章','/writing'],['项目','/projects'],['关于','/about']].map(([name,url])=>{
  const p=one('SELECT id FROM posts WHERE slug=?',url)
  return {name,visible:true,...(p?{post:p.id}:{url})}
 })
}
db.transaction(migratePages)()
export function validateMenu(items){
 if(!Array.isArray(items)||items.length>100)fail('导航最多 100 项')
 return items.map(item=>{
  const name=str(item?.name,80,true).trim(),visible=item.visible??true
  if(typeof visible!=='boolean'||['url','post','cat'].filter(k=>item[k]!=null).length!==1)fail('请指定一个导航目标')
  if(item.post!=null){
   if(!Number.isSafeInteger(item.post)||item.post<1)fail('请选择文章或页面')
   return {name,visible,post:item.post}
  }
  if(item.cat!=null)return {name,visible,cat:str(item.cat,80,true).trim()}
  const url=str(item.url,2048,true).trim()
  if(!/^(?:https?:\/\/[^/]|\/(?!\/))/i.test(url)||/[\s\\\x00-\x1f]/.test(url)||!URL.canParse(url,'https://example.org'))fail('请填写站内路径或 HTTP(S) 网址')
  return {name,visible,url}
 })
}
export function updateTerm(kind,old,value){
 const i=['category','tag'].indexOf(kind)
 if(i<0)fail('请选择分类或标签')
 const s=settings(),names=new Set(taxonomy()[i].map(t=>t.name))
 if(old!==null&&!names.has(str(old,500,true)))fail('分类或标签已变化，请刷新',409)
 const name=value===null?'':str(value,i?500:80,true).trim()
 if(i&&/[,，\s]/.test(name))fail('单个标签不能包含空格或逗号')
 if(name&&names.has(name)&&name!==old)fail('名称已存在',409)
 s.terms??=[[],[]]
 s.terms[i]=s.terms[i].filter(t=>t!==old)
 if(name)s.terms[i].push(name)
 if(old&&!i&&s.navigation)s.navigation=s.navigation.flatMap(t=>t.cat!==old?[t]:name?[{...t,cat:name}]:[])
 set('settings',s)
 if(old)for(const row of all('SELECT id,doc,copy FROM posts')){
  const doc=JSON.parse(row.doc),copy=row.copy&&JSON.parse(row.copy)
  let changed=false
  for(const d of [doc,copy])if(d){
   if(!i&&d.cat===old){d.cat=name;changed=true}
   if(i&&labels(d.tags).includes(old)){
    d.tags=str([...new Set(labels(d.tags).map(t=>t===old?name:t).filter(Boolean))].join(' '),500);changed=true
   }
  }
  if(!changed)continue
  run('UPDATE posts SET doc=?,copy=?,updated=max(updated+1,?) WHERE id=?',JSON.stringify(doc),copy?JSON.stringify(copy):null,Date.now(),row.id)
  indexPost(row.id,doc)
 }
 return {ok:true}
}
