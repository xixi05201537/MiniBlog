import {migratePages,validateMenu,all,run,settings,set,posts,comments,importPost,email,fail,str,sha} from './store.js'
export function siteSettings(body){
 const s=settings()
 for(const k of ['name','author','intro','about','projects','links','url','cover','icon','notFound'])if(Object.hasOwn(body,k))s[k]=str(body[k],['name','author'].includes(k)?80:20000,['name','author','url'].includes(k))
 if('homeProjects' in body)s.homeProjects=body.homeProjects?str(body.homeProjects,20000):null
 if(!/^https?:\/\/[^\s/?#]+$/.test(s.url))fail('请填写站点根地址，结尾不要加斜线')
 for(const k of ['icon','cover'])if(s[k]&&!/^(https:\/\/|\/(?!\/))/.test(s[k]))fail('图片地址须使用 HTTPS 或站内路径')
 return s
}
export function imageInfo(bytes){
 if(!bytes?.length)fail('图片为空')
 const sig=bytes.subarray(0,12).toString('hex')
 const ext=sig.startsWith('89504e470d0a1a0a')?'png':sig.startsWith('ffd8ff')?'jpeg':sig.startsWith('47494638')?'gif':/^52494646.{8}57454250/.test(sig)?'webp':fail('不支持的图片格式')
 return {file:sha(bytes)+'.'+ext,mime:'image/'+ext}
}
export function picture(bytes){
 const {file,mime}=imageInfo(bytes)
 run('INSERT OR IGNORE INTO media VALUES(?,?,?)',file,mime,bytes)
 return {url:'/media/'+file}
}
export const exported=()=>({settings:settings(),posts:posts(),comments:comments()})
export function snapshot(){
 const media=all('SELECT file,bytes FROM media').map(m=>({file:m.file,base64:Buffer.from(m.bytes).toString('base64')}))
 return {format:'MiniBlog/1',...exported(),media}
}
// Called inside publish's transaction. Never restore credentials or executable code over HTTP.
export function restore(b){
 if(b.confirm!=='REPLACE'||b.format!=='MiniBlog/1'||!b.settings||!['posts','comments','media'].every(k=>Array.isArray(b[k])))fail('需要确认并提供完整内容快照')
 const s=siteSettings(b.settings),ids=new Map()
 for(const key of ['name','author','url','intro','about','projects','links'])if(!Object.hasOwn(b.settings,key))fail('站点设置不完整')
 for(const table of ['versions','trash','variants','aliases'])run('DELETE FROM '+table)
 run("DELETE FROM library WHERE source='local'")
 run('DELETE FROM comments')
 run('DELETE FROM posts')
 run('DELETE FROM media')
 for(const p of b.posts){
  if(!Number.isSafeInteger(p?.id)||ids.has(p.id))fail('文章编号无效')
  ids.set(p.id,importPost(p))
 }
 for(const c of b.comments.slice().reverse()){
  if(!c||![0,1].includes(c.pending)||(c.post!=null&&!ids.has(c.post)))fail('评论数据无效')
  const replies=c.replies??[],avatar=c.avatar??null
  if(!Array.isArray(replies)||replies.some(r=>!r)||avatar!=null&&(!Number.isInteger(avatar)||avatar<0||avatar>255))fail('评论数据无效')
  const history=replies.map(r=>({text:str(r.text,1500,true),date:str(r.date,32,true)}))
  run('INSERT INTO comments(post,author,text,date,pending,email,avatar,replies) VALUES(?,?,?,?,?,?,?,?)',ids.get(c.post)??null,str(c.author,48,true),str(c.text,1500,true),str(c.date,32,true),c.pending,email(c.email),avatar,JSON.stringify(history))
 }
 for(const m of b.media){
  if(typeof m?.base64!=='string'||picture(Buffer.from(m.base64,'base64')).url!=='/media/'+m.file)fail('图片校验失败')
 }
 delete s.navigation;delete s.terms;delete s.pagesMigrated;delete s.homeProjects
 if(b.settings.pagesMigrated===true){
  s.pagesMigrated=true
  s.homeProjects=b.settings.homeProjects?str(b.settings.homeProjects,20000):null
  s.navigation=validateMenu(b.settings.navigation).flatMap(t=>!t.post?[t]:ids.has(t.post)?[{...t,post:ids.get(t.post)}]:[])
  const terms=b.settings.terms||[[],[]]
  if(!Array.isArray(terms)||terms.length!==2||terms.some(g=>!Array.isArray(g)))fail('分类标签格式错误')
  s.terms=terms.map((g,i)=>g.map(name=>str(name,i?500:80,true)))
 }
 set('settings',s);migratePages()
 return {ok:true}
}
