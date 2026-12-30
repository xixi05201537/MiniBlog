import {brotliCompressSync,constants} from 'node:zlib'
import {settings,getPost,one,summary,labels as tags,all,db,sha,str} from './store.js'
import {packs,hooks} from './packages.js'
const h=s=>Bun.escapeHTML(String(s))
export function markdown(source){
 return Bun.markdown.html(str(source,500000),{noHtmlBlocks:true,noHtmlSpans:true,tables:true,strikethrough:true})
  .replace(/\b(href|src)="([^"]*)"/gi,(_,attr,url)=>attr+'="'+(/^(https?:\/\/|mailto:|#|\/(?!\/))/i.test(url)?url:'#')+'"')
}
const searchBox=q=>'<form class="find" action="/search"><input type="search" name="q" maxlength="80" aria-label="搜索全文" placeholder="搜索标题和正文" value="'+h(q)+'"><button>搜索</button></form>'
export function searchPage(q){
 q=str(q,80).trim()
 const results=q?all("SELECT c.*,p.slug FROM posts p JOIN catalog c USING(id) WHERE p.live=1 AND instr(lower(c.title||c.tags||json_extract(p.doc,'$.body')),lower(?))>0 ORDER BY p.updated DESC LIMIT 100",q):[]
 const html=lookup('/writing').raw.toString().replace('<title>','<meta name="robots" content="noindex"><title>搜索 · ').replace(/<main>[\s\S]*?<\/main>/,()=>'<main><h2>搜索</h2>'+searchBox(q)+(results.length?archive(results,true):'<p>没有匹配的文章</p>')+'</main>')
 return asset(html)
}
const path=p=>p.slug.startsWith('/')?p.slug:(p.page?p.root?'/':'/page/':'/p/')+p.slug
const link=p=>`<a href="${path(p)}">${h(p.title)}</a>`
// The bundled theme marks optional blocks. Assemble them once per feature set,
// in source order so dark mode and mobile overrides retain their precedence.
function pageStyles(style){
 const parts=style.replace(/[\r\n]/g,'').split(/\/\*@(\w+)\*\//),sets=new Map()
 return content=>{
  const flags={base:true,home:content.includes('class="home"'),archive:content.includes('class="archive"'),
   article:content.includes('<article>'),cover:content.includes('class="post-cover"'),
   comments:content.includes('id="comments"'),entries:content.includes('class="byline"'),
   code:content.includes('<code'),table:content.includes('<table'),quote:content.includes('<blockquote'),
   form:content.includes('<form'),search:content.includes('class="find"'),turn:content.includes('class="turn"'),details:content.includes('<details')}
  const key=Object.keys(flags).filter(k=>flags[k]).join(' ')
  if(!sets.has(key)){
   let css=parts[0]
   for(let i=1;i<parts.length;i+=2)if(flags[parts[i]])css+=parts[i+1]
   sets.set(key,css)
  }
  return sets.get(key)
 }
}
// Only generate resize URLs for images served by MiniBlog. Keep the original
// src for clients without responsive image support or for direct CDN links.
function imageMarkup(width){
 const known=new Map()
 return content=>{
  let first=true
  return content.replace(/<img (?:class="post-cover" )?src="([^"]+)"/g,(tag,src)=>{
   const priority=first?' fetchpriority="high"':' loading="lazy" decoding="async"'
   first=false
   if(!src.startsWith('/media/')&&!src.startsWith('https://'))return tag+priority
   if(!known.has(src)){
    const info=one('SELECT w,h,mime FROM library WHERE url=?',src)
    let attrs=''
    if(info?.w>0&&info.h>0){
     const {w,h,mime}=info
     attrs=' width="'+w+'" height="'+h+'"'
     if(src.startsWith('/media/')&&!src.includes('?')&&mime!=='image/gif'&&w>480){
      const sizes=[480,800,1280].filter(n=>n<w).map(n=>src+'?w='+n+' '+n+'w')
      if(w<=1280)sizes.push(src+(mime==='image/webp'?'':'?w='+w)+' '+w+'w')
      attrs+=' srcset="'+sizes.join(',')+'" sizes="(max-width:560px) calc(100vw - 40px),min('+Math.min(width,w)+'px, 100vw - 48px)"'
     }
    }
    known.set(src,attrs)
   }
   return tag+priority+known.get(src)
  })
 }
}
function archive(list,cactus=false){
 return '<ul class="archive">'+list.map(p=>`<li><time>${p.date}</time>${link(p)}${cactus&&p.cat?`<a class="cat" href="/category/${encodeURIComponent(p.cat)}">${h(p.cat)}</a>`:""}`).join('')+'</ul>'
}
const writingSize=20
const writingUrl=n=>n===1?'/writing':'/writing/'+n
function writingPager(n,total){
 if(total===1)return ''
 const prev=n>1?`<a rel="prev" href="${writingUrl(n-1)}">上一页</a>`:'<span>上一页</span>'
 const next=n<total?`<a rel="next" href="${writingUrl(n+1)}">下一页</a>`:'<span>下一页</span>'
 const number=i=>i===n?`<span aria-current="page">${i}</span>`:`<a href="${writingUrl(i)}">${i}</a>`
 const start=Math.max(1,Math.min(n-1,total-4)),end=Math.min(total,Math.max(n+1,5))
 const numbers=[]
 if(start>1)numbers.push(number(1))
 if(start>2)numbers.push('…')
 for(let i=start;i<=end;i++)numbers.push(number(i))
 if(end<total-1)numbers.push('…')
 if(end<total)numbers.push(number(total))
 return `<nav class="pager" aria-label="文章分页">${prev} <div>${numbers.join(' ')}</div> <small hidden>${n} / ${total}</small> ${next}</nav>`
}
const sketches=[
 'M2 19h20M3 16l6-8 6 8m-2-3 3-4 5 7M16 4a2 2 0 1 0 .1 0',
 'M5 21h14M10 21V15Q4 15 4 10V8a1.5 1.5 0 0 1 3 0v2q0 2 3 2V5a2 2 0 0 1 4 0v5q3 0 3-2V6a1.5 1.5 0 0 1 3 0v2q0 5-6 5v8',
 'M3 14h18M7 14a5 5 0 0 1 10 0M12 3v2M4 6l2 2m14-2-2 2M5 17h9m3 0h2M9 20h7',
 'M12 21v-8C11 6 6 7 3 7q0 8 9 7m0-3q0-8 9-8 0 9-9 8M7 21h10'
]
const ink=d=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>'
function thread(p,{moderate},cactus,n,total){
 const rows=all('SELECT id,author,date,text,avatar,replies FROM comments WHERE post=? AND pending=0 ORDER BY id DESC LIMIT 20 OFFSET ?',p.id,n*20)
 const icon=d=>cactus?ink(d):''
 const entries=rows.map(c=>{
  const mark=sketches[(c.avatar??Array.from(c.author).reduce((n,ch)=>n*31+ch.codePointAt(0)|0,0))&3]
  const replies=JSON.parse(c.replies).map(r=>`<div class="response"><div class="byline"><b>站长回复</b><time datetime="${h(r.date.replace(' ','T'))}">${h(r.date)}</time></div><p dir="auto">${h(r.text).replaceAll('\n','<br>')}</p></div>`).join('')
  return `<li id="comment-${c.id}">${cactus?'<span class="sketch">'+ink(mark)+'</span>':''}<div><div class="byline"><bdi>${h(c.author)}</bdi> <time datetime="${h(c.date.replace(' ','T'))}">${h(c.date)}</time></div><p dir="auto">${h(c.text).replaceAll('\n','<br>')}</p>${replies}</div></li>`
 }).join('')
 return `<section id="comments" aria-labelledby="thread-title">
 <div class="thread-head"><h2 id="thread-title">评论 <span>${total}</span></h2>${moderate?'<small>评论审核后显示</small>':''}</div>
 <p id="sent" role="status" tabindex="-1">${icon('M5 12l4 4L19 6')}${moderate?'评论已提交，等待审核。':'评论已发布。'} <a href="#comments" aria-label="关闭提示">×</a></p>
 <form method="post" action="/api/v1/plugins/comments">
 <input type="hidden" name="post" value="${p.id}">
 <textarea name="text" aria-label="留言" placeholder="${rows.length?'写下你的想法…':'来写第一条评论吧…'}" rows="3" maxlength="1500" required></textarea>
 <div class="compose"><label>${icon('M15.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M5 20a7 6 0 0 1 14 0')}<input name="author" autocomplete="nickname" aria-label="昵称" placeholder="你的昵称" maxlength="48" required></label>
 <label class="contact">${icon('M3 5h18v14H3zM3 6l9 7 9-7')}<input type="email" autocomplete="email" name="email" aria-label="邮箱（选填）" placeholder="邮箱（选填）" maxlength="254"></label>
 <button>发表评论${icon('M5 12h14m-6-6 6 6-6 6')}</button></div><div class="privacy">头像随机生成 · 有回复时邮件通知 · 邮箱不公开</div></form>
 ${entries?'<ol role="list">'+entries+'</ol>':''}
 ${total>20?'<div class="turn">'+(n?'<a href="'+path(p)+(n>1?'/comments/'+(n-1):'')+'#comments">较新评论</a>':'')+'<small>'+(n+1)+' / '+Math.ceil(total/20)+'</small>'+(total>(n+1)*20?'<a href="'+path(p)+'/comments/'+(n+1)+'#comments">更早评论</a>':'')+'</div>':''}</section>`
}
let cache=new Map()
export const lookup=key=>cache.get(key)
export function asset(text,type='text/html; charset=utf-8',quality=3){
 const raw=Buffer.from(text)
 const br=raw.length>800?brotliCompressSync(raw,{params:{[constants.BROTLI_PARAM_QUALITY]:quality}}):null
 return {raw,type,br,etag:'"'+sha(raw).slice(0,24)+'"',gzip:raw.length>800?Bun.gzipSync(raw):null}
}
// Prepare a new snapshot before swapping it in. Reuse unchanged article responses.
function build(changed,preview,before){
 const site=settings()
 const partial=!!changed&&!preview&&!site.navigation?.some(t=>t.cat||t.post===Number(changed))&&!before?.root&&!getPost(changed)?.root
 const current=partial?getPost(changed):null
 const old=before?.live?before:null,now=current?.live?current:null
 const indexes=!partial||['slug','page','title','date','cat','tags','pin'].some(k=>old?.[k]!==now?.[k])
 const feed=!partial||(old&&!old.page||now&&!now.page)&&(indexes||old?.body!==now?.body)
 const next=partial?new Map(cache):new Map()
 if(old)for(const key of next.keys())if(key===path(old)||key.startsWith(path(old)+'/comments/'))next.delete(key)
 const s=site,theme=packs('themes').find(t=>t.id==(preview||s.theme))
 const enabled=packs('extensions').filter(x=>x.active)
 const hook=hooks(enabled),has=id=>enabled.find(x=>x.id==id)
 const list=summary().sort ((a,b)=>Number(b.pin)-Number(a.pin)||b.date.localeCompare(a.date)||b.id-a.id)
 const writing=list.filter(p=>!p.page),pages=list.filter(p=>p.page)
 const positions=new Map(),peers=new Map()
 const keys=p=>[...(p.cat?['@'+p.cat]:[]),...tags(p.tags).map(t=>'#'+t)]
 writing.forEach((p,i)=>{positions.set(p.id,i);for(const k of keys(p)){if(!peers.has(k))peers.set(k,[]);if(peers.get(k).length<4)peers.get(k).push(p)}})
 const seo=has('seo')
 const cactus=theme.id=='cactus'
 const targets=new Map(list.map(p=>[p.id,path(p)]))
 const menu='<nav>'+s.navigation.map(t=>{
  const url=t.post?targets.get(t.post):t.cat?list.some(p=>p.cat===t.cat)?'/category/'+encodeURIComponent(t.cat):null:t.url
  return t.visible&&url?'<a href="'+h(url)+'">'+h(t.name)+'</a>':''
 }).join('')+'</nav>'
 const inner=cactus?theme.layout.replace(/<svg class="desert"[\s\S]*?<\/svg>/,''):theme.layout
 const style=`:root{--accent:${theme.settings.accent||'#00885c'};--width:${Number(theme.settings.width)||680}px}`+theme.css
 if(!partial)next.set('/theme.css',asset(style,'text/css; charset=utf-8'))
 const cssFor=cactus?pageStyles(style):null,images=imageMarkup(Number(theme.settings.width)||680)
 function page(url,title,content,post){
  if(content.includes('<img '))content=images(content)
  const share=post?.cover||s.cover
  const full=(title?title+' | ':'')+s.name+(seo?.settings.suffix||'')
  const excerpt=(post?.body||s.intro).replace(/!\[[^\]]*\]\([^)]*\)|[#*_>]/g,'').replace(/\s+/g,' ').slice(0,150),desc=h(excerpt)
  const canonical=s.url?`<link rel="canonical" href="${h(s.url+url)}">`:''
  const meta=seo?`<meta name="description" content="${desc}"><meta property="og:title" content="${h(full)}"><meta property="og:description" content="${desc}"><meta property="og:type" content="${post?'article':'website'}"><meta property="og:url" content="${h(s.url+url)}"><meta name="twitter:card" content="summary_large_image">${share?'<meta property="og:image" content="'+h(new URL(share,s.url).href)+'">':''}${canonical}${post?'<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@type':'BlogPosting',headline:title,description:excerpt,datePublished:post.date,author:{'@type':'Person',name:s.author},url:s.url+path(post)}).replaceAll('<','\\u003c')+'</script>':''}`:''
  const active=url.startsWith('/writing/')?'/writing':url
  const slots={...Object.fromEntries(Object.entries(theme.settings).map(([k,v])=>[k,h(v)])),title:h(s.name),author:h(s.author),year:new Date().getFullYear(),nav:menu.replace('href="'+active+'"','aria-current="page" href="'+active+'"'),content}
  const body=(url=='/'?theme.layout:inner).replace(/{{([\w-]+)}}/g,(_,k)=>Object.hasOwn(slots,k)?slots[k]:'')
  const pixel=has('analytics')?`<img alt="" width="1" height="1" style="position:absolute" src="/api/v1/plugins/analytics/hit?path=${encodeURIComponent(url)}">`:''
  const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(full)}</title>${meta}${hook('render.head',post)}${s.icon?'<link rel="icon" href="'+h(s.icon)+'">':''}${cactus?'<style>'+cssFor(content)+'</style>':'<link rel="stylesheet" href="/theme.css?v='+sha(style).slice(0,12)+'">'}<link rel="alternate" type="application/rss+xml" href="/feed.xml"><body>${body}${hook('render.footer',post)}${pixel}</body></html>`
  if(preview)return html.replace(/<link rel="stylesheet" href="\/theme.css[^"]*">/,'<style>'+style.replace(/<\/style/gi,'')+'</style>')
  const cached=cache.get(url)
  next.set(url,cached&&cached.raw.toString()===html?cached:asset(html,undefined,5))
 }
 if(indexes){
 const project=pages.find(p=>path(p)==='/projects')
 const projects=project?'<h2>'+h(project.title)+'<a href="/projects">查看全部 →</a></h2><div class="projects">'+markdown(s.homeProjects??getPost(project.id).body)+'</div>':''
 const intro=markdown(s.intro),links=markdown(seo?s.links:s.links.replace(/\[[^\]]*\]\(\/sitemap\.xml\)/g,''))
 const home=page('/','',cactus?`<div class="home"><div class="intro">${intro}</div><div class="social">${links}</div><h2>最近文章<a href="/writing">全部文章 →</a></h2>${archive(writing.slice(0,5),true)}${projects}</div>`:`<div class="home">${intro}${links}<h2><a href="/writing">Writing</a></h2>${archive(writing.slice(0,5))}${projects}</div>`)
 if(preview)return home
 if(!partial||(old&&!old.page)||(now&&!now.page)){
  const title=cactus?'文章':'Writing',total=Math.max(1,Math.ceil(writing.length/writingSize))
  if(partial)for(const key of next.keys())if(key.startsWith('/writing/'))next.delete(key)
  for(let n=1;n<=total;n++){
   const rows=writing.slice((n-1)*writingSize,n*writingSize)
   page(writingUrl(n),n===1?title:title+' · 第 '+n+' 页','<h2>'+title+'</h2>'+searchBox('')+archive(rows,cactus)+writingPager(n,total))
  }
 }
 if(!partial){
  page('/404','页面不存在','<h1>404</h1>'+markdown(s.notFound||'没有找到这篇文章。')+'<a href="/">回到首页</a>')
  next.set('/robots.txt',asset('User-agent: *\nDisallow: /admin/\nDisallow: /api/\n'+(seo?'Sitemap: '+s.url+'/sitemap.xml':''),'text/plain; charset=utf-8'))
 }
 }
 const groups=new Map()
 function terms(p){
  const pairs=tags(p.tags).map(tag=>['tag',tag])
  if(p.cat)pairs.unshift(['category',p.cat])
  return pairs.map(([type,name])=>({name,key:'/'+type+'/'+encodeURIComponent(name)}))
 }
 if(indexes){
  if(partial)for(const p of [old,now])if(p)for(const {key,name} of terms(p))groups.set(key,{name,items:[]})
  for(const p of list)for(const {key,name} of terms(p)){
   if(!partial&&!groups.has(key))groups.set(key,{name,items:[]})
   groups.get(key)?.items.push(p)
  }
 }
 function renderPost(p){
  if(p.root){
   const legacy=p.slug==='about'?pages.filter(x=>!x.slug.startsWith('/')).map(x=>'<p>'+link(x)+'</p>').join(''):''
   return page(path(p),p.title,'<h2>'+h(p.title)+'</h2>'+markdown(p.body)+legacy)
  }
  const labels=terms(p) .map(({key,name})=>`<a href="${key}">${h(name)}</a>`)
  const toc=[],html=markdown(p.body).replace(/<h([23])>(.*?)<\/h[23]>/g,(_,level,text)=>{
   const id='sec-'+(toc.length+1);toc.push('<a href="#'+id+'">'+text.replace(/<[^>]*>/g,'')+'</a>')
   return '<h'+level+' id="'+id+'">'+text+'</h'+level+'>'
  })
  const i=positions.get(p.id)??-1,siblings=[writing[i+1],writing[i-1]]
  const related=[...new Set(keys(p).flatMap(k=>peers.get(k)||[]))].filter(x=>p.id!==x.id).sort((a,b)=>positions.get(a.id)-positions.get(b.id)).slice(0,3)
  const foot=i<0?'':'<div class="turn">'+siblings.map((x,j)=>x?'<a href="'+path(x)+'">'+(j?'下一篇':'上一篇')+' · '+h(x.title)+'</a>':'').join('')+'</div>'+(related.length?'<details><summary>相关文章</summary>'+related.map(link).join('')+'</details>':'')
  const cover=p.cover?'<img class="post-cover" src="'+h(p.cover)+'" alt="">':''
  const article='<article><h1>'+h(p.title)+'</h1><div class="meta">'+p.date+'　'+labels.join(' ')+'　约 '+Math.max(1,Math.ceil(p.body.length/400))+' 分钟</div>'+cover+(toc.length>=2?'<details><summary>文章目录</summary>'+toc.join('')+'</details>':'')+html+hook('render.content',p)+'</article>'+foot
  const comments=has('comments'),total=comments?all('SELECT count(*) n FROM comments WHERE post=? AND pending=0',p.id)[0].n:0
  for(let n=0;n<Math.max(1,Math.ceil(total/20));n++)page(path(p)+(n?'/comments/'+n:''),p.title,article+(comments?thread(p,comments.settings,cactus,n,total):''),p)
 }
 if(partial&&!indexes){if(now)renderPost(now)} 
 else for(const p of list)renderPost(getPost(p.id))
 for(const [url,g] of groups){
  if(g.items.length)page(url,g.name,'<h2>'+h(g.name)+'</h2>'+archive(g.items,cactus))
  else next.delete(url)
 }
 const xml='<?xml version="1.0" encoding="UTF-8"?>'
 if(seo&&indexes)next.set('/sitemap.xml',asset(xml+'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+[...next.keys()].filter(k=>!['/theme.css','/404','/robots.txt','/feed.xml','/sitemap.xml'].includes(k)&&!k.includes('/comments/')).map(k=>'<url><loc>'+h(s.url+k)+'</loc></url>').join('')+'</urlset>','application/xml; charset=utf-8'))
 if(feed)next.set('/feed.xml',asset(xml+`<rss version="2.0"><channel><title>${h(s.name)}</title><link>${h(s.url)}/</link><description>${h(s.intro)}</description>${writing.slice(0,20).map(p=>`<item><title>${h(p.title)}</title><link>${h(s.url+path(p))}</link><description>${h(getPost(p.id).body.slice(0,300))}</description></item>`).join('')}</channel></rss>`,'application/rss+xml; charset=utf-8'))
 return next
}
export const previewTheme=id=>build(null,id)
export function publish(fn=()=>{},changed){
 let next
 const result=db.transaction(()=>{
  const before=changed?getPost(changed):null
  const value=fn()
  next=build(changed??(value?.revision?value.id:null),null,before)
  return value
 })()
 cache=next
 return result
}
export {path}


