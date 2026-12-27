const $=q=>document.querySelector(q), main=$('main'), box=$('dialog')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const paths=[
'M5 3h10l5 5v13H5z M14 3v6h6 M9 13h7m-7 4h5',
'M3 3h9l10 10-9 9L3 12z M8 8h.1',
'M4 4h16v13H9l-5 4z M8 9h8m-8 4h5',
'M3 4h18v16H3z M3 10h18M10 10v10',
'M4 9h16v3a8 8 0 0 1-16 0z M8 9V3m8 6V3m-4 17v2',
'M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11M9 4h4v4H9zM14 10h4v4h-4zM6 16h4v4H6z',
'M8 7l-5 5 5 5m8-10 5 5-5 5M14 4l-4 16',
'M4 20L17 7M7 17V11L15 3Q23 1 21 9L13 17Z M12 12h6',
'M12 5v14M5 12h14',
'M10 3a7 7 0 1 0 .01 14A7 7 0 0 0 10 3M15 15l6 6',
'M14 3h7v7M21 3L11 13M10 5H4v15h15v-6',
'M3 4h18v16H3z M10 4v16',
'M3 4h5v5H3z M3 15h5v5H3z M12 5h9m-9 4h6m-6 7h9m-9 4h6',
'M3 21l6-6m-4-4 8 8 1-5 6-6 1-1-4-4-7 7z',
'M3 5h18l-7 8v7l-4-2v-5z',
'M2 6h7l2 2h11v12H2z',
'M4 5v14m9-14v14M4 12h9m4 2q0-3 3-3t1 4l-4 4h5',
'M7 4h6a4 4 0 0 1 0 8H7zM7 12h7a4 4 0 0 1 0 8H7z',
'M5 12h5v6H4v-6q0-6 5-6M15 12h5v6h-6v-6q0-6 5-6',
'M8 6l-6 6 6 6m8-12 6 6-6 6',
'M4 6h.1M4 12h.1M4 18h.1M9 6h11M9 12h11M9 18h11',
'M9 15l6-6M7 11l-2 2a4 4 0 0 0 6 6l2-2M11 7l2-2a4 4 0 0 1 6 6l-2 2',
'M3 4h18v16H3zM3 16l5-5 5 5 4-4 4 4M15 9h.1'
]
const logo='<svg width="26" height="28" viewBox="0 0 26 28" fill="currentColor" aria-hidden="true"><path d="M0 6q0-1 1-1l6-1v22l-7 1zm9-2 7-1v17l-7 1zm9-2 7-2v23l-7 2z"/></svg>'
const icon=i=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[i]}"/></svg>`
const btn=(a,t,c='',attr='')=>`<button type="button" data-a="${a}" class="${c}" ${attr}>${t}</button>`
const row=(s,c='')=>`<div class="row ${c}">${s}</div>`
const field=(k,l,v='')=>`<label>${l}<input name="${k}" value="${esc(v)}" maxlength="80"></label>`
const names=['文章','分类','标签','评论','主题','插件','站点设置','API 访问','媒体库','回收站','备份','系统状态']
let db,tag='',commentQ='',review=0
let tab=0,filter=0,q='',cat='',page=1,reverse=false,edit,timer,autosave
const base='/api/v1'
async function api(url,method='GET',body){
 const headers={},file=body instanceof File
 if(body!==undefined)headers['Content-Type']=file?(url=='/media'?'application/octet-stream':'application/zip'):'application/json'
 const r=await fetch(base+url,{method,headers,body:file?body:JSON.stringify(body)})
 const result=await r.json().catch(()=>null)
 if(r.status==401&&url!='/auth/login'){
  if(!edit)login(false)
  else throw Error('登录过期，请复制未保存内容后再刷新登录')
 }
 if(!r.ok)throw Object.assign(Error(result?.error?.message||'请求失败 '+r.status),{buckets:result?.error?.buckets})
 return result
}
const post=(url,b={})=>api(url,'POST',b)
const patch=(url,b)=>api(url,'PATCH',b)
const remove=url=>api(url,'DELETE')
function login(setup){
 edit=null;clearTimeout(autosave);if(box.open)box.close()
 document.body.className='edit'
 main.innerHTML=`<form id="login" class="login"><strong>${logo}MiniBlog</strong><h1>${setup?'设置管理员密码':'管理登录'}</h1>
 <label>密码<input type="password" autocomplete="${setup?'new':'current'}-password" name="password" minlength="10" maxlength="128" required autofocus></label>
 ${setup?'<label>确认密码<input type="password" autocomplete="new-password" name="confirm" required></label><small>至少 10 个字符，初始化后请妥善保管。</small>':''}
 <button class="primary">${setup?'创建并登录':'登录'}</button><a href="/">返回博客</a></form>`
}
async function load(){
 const [s,terms,themes,extensions,tokens]=await Promise.all(['/settings','/taxonomy','/themes','/extensions','/tokens'].map(x=>api(x)))
 const enabled=id=>extensions.some(p=>p.id==id&&p.active)
 const pending=enabled('comments')?(await api('/plugins/comments?pending=1&limit=1')).total:0
 db={...s,terms,pending,posts:[],comments:[],themes,extensions,tokens,enabled}
}
async function start(){
 const state=await api('/auth/me')
 if(!state.authenticated)return login(state.setup)
 await load()
 show()
}
function report(e){
 if(e.message)notify(e.message)
 else notify('操作失败，请重试')
}
function notify(t){
 clearTimeout(timer);$('output').textContent=t
 timer=setTimeout(()=>$('output').textContent='',2600)
}
function modal(s){
 box.innerHTML=row('<h2>'+s[0]+'</h2>'+btn('close','✕','','aria-label="关闭"'))+s[1]
 if(!box.open)box.showModal()
}
const cats=()=>db.terms[0].map(t=>t.name)
const tagsOf=p=>[...new Set(p.tags.split(/[,，\s]+/).filter(Boolean))]
const tags=()=>db.terms[1].map(t=>t.name)
const menuIcons=[0,15,1,2,3,4,5,6,22,7,16,14]
const search=(label,value)=>`<label class="search">${icon(9)}<input type="search" placeholder="${label}" aria-label="${label}" value="${esc(value)}"><kbd>/</kbd></label>`
const switcher=(labels,groups,current,action)=>labels.map((name,i)=>btn(action+':'+i,name+'<span>'+groups[i]+'</span>','tab '+(current==i?'active':''),'aria-pressed="'+(current==i)+'"')).join('')
const root=document.documentElement
for(const key of ['fold','compact'])root.classList.toggle(key,localStorage[key]=='1')
const density=()=>btn('compact',icon(12),'density','title="切换列表密度" aria-label="紧凑模式" aria-pressed="'+root.classList.contains('compact')+'"')
function show(i=tab){
 generation++;clearTimeout(searchTimer);tab=i;edit=null;document.body.className=''
 const sections={0:'内容',4:'外观与扩展',6:'系统',8:'管理'},pending=db.pending
 $('aside').innerHTML=`<strong>${logo}<span>MiniBlog</span>${btn('fold',icon(11),'','aria-label="切换侧栏"')}</strong>`+
 names.map((x,j)=>(sections[j]?'<small>'+sections[j]+'</small>':'')+btn('nav:'+j,icon(menuIcons[j])+'<span>'+x+'</span>'+(j==3&&pending?'<small>'+pending+'</small>':''),tab==j?'on':'','title="'+x+'" aria-label="'+x+'"'+(tab==j?' aria-current="page"':''))).join('')+
 '<div class="space"></div>'+btn('site',icon(10)+'<span>预览博客</span>','','title="预览博客"')+`<div class="user row"><b>${esc(Array.from(db.author)[0])}</b><div>${esc(db.author)}<small>${esc(db.name)}</small></div>${btn('logout','退出')}</div>`
 main.innerHTML=row('<h1>'+names[i]+'</h1>'+(i==0?search('搜索文章',q)+btn('new',icon(8)+'写文章','primary'):''),'toolbar')+'<section></section>'
 if(i>=8)return manage(i).catch(report)
 if(i)return other()
 if(!cats().includes(cat))cat=''
 if(!tags().includes(tag))tag=''
 const choose=`<label class="choose">${icon(14)}<select aria-label="分类"><option value="">全部分类</option>${cats().map(x=>`<option ${x==cat?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`
 $('section').before(tools(choose))
 $('section').innerHTML=(tag?btn('untag','#'+esc(tag)+'　×','on','aria-label="清除标签筛选"'):'')+'<div id="list"></div>'
 $('select').onchange=e=>{cat=e.target.value;page=1;list()}
 $('.search input').oninput=e=>{q=e.target.value;page=1;delay(list)}
 list()
}
function tools(extra=''){
 const bar=document.createElement('div')
 bar.className='row tools'
 bar.innerHTML='<div class="tabs row"></div>'+row(extra+density())
 return bar
}
let generation=0,searchTimer,reviewPage=1
function delay(fn){
 clearTimeout(searchTimer);generation++
 searchTimer=setTimeout(fn,180)
}
function pager(total,n,size,action){
 const last=Math.ceil(total/size),pages=[]
 for(let i=Math.max(1,Math.min(n-2,last-4));i<=Math.min(last,Math.max(5,n+2));i++)pages.push(btn(action+i,i,i===n?'on':''))
 return row('共 '+total+' '+(action=='page:'?'篇':'条')+(last>1?row(btn(action+(n-1),'‹','',n===1?'disabled':'aria-label="上一页"')+pages.join('')+btn(action+(n+1),'›','',n===last?'disabled':'aria-label="下一页"')):''),'pages')
}
function loadPage(isComment){
 clearTimeout(searchTimer)
 const seq=++generation,size=root.classList.contains('compact')?14:11
 const n=isComment?reviewPage:page
 const params=new URLSearchParams({offset:(n-1)*size,limit:size,q:isComment?commentQ:q})
 if(isComment){
  if(review)params.set('pending',review===1?1:0)
 }else{
  if(filter)params.set('live',filter===1?1:0)
  for(const [k,v] of Object.entries({view:'summary',tag,cat,order:reverse?'asc':'desc'}))if(v)params.set(k,v)
 }
 const target=isComment?$('section'):$('#list')
 target.inert=true
 api((isComment?'/plugins/comments?':'/posts?')+params).then(data=>{
  if(seq!==generation||!target.isConnected)return
  if(n>1&&!data.items.length){
   const last=Math.max(1,Math.ceil(data.total/size))
   if(isComment)reviewPage=last
   else page=last
   return loadPage(isComment)
  }
  target.inert=false
  if(isComment)renderComments(data)
  else renderList(data)
 }).catch(e=>{if(seq===generation){target.inert=false;report(e)}})
}
function list(){loadPage(false)}
function commentList(){loadPage(true)}
const selectBox=(id,label)=>`<input type="checkbox" value="${id}" aria-label="${esc(label)}">`
function renderList({items:data,total,limit,counts}){
 db.posts=data
 const tabs=()=>$('.tabs').innerHTML=switcher(['全部','已发布','草稿'],counts,filter,'filter')
 tabs()
 $('#list').innerHTML=`<div class="grid head">${selectBox(0,'全选本页')}<span>文章标题</span><span class="extra">分类</span><span class="extra">标签</span><span>状态</span>${btn('sort','更新时间 '+(reverse?'↑':'↓'))}</div>`+
 data.map(p=>`<div class="grid entry">
 ${selectBox(p.id,'选择 '+p.title)}
 ${btn('edit:'+p.id,esc(p.title||'无标题草稿')+(p.pin?icon(13):''),'link','title="'+esc(p.title)+'"')}
 <span class="extra">${esc(p.cat||'未分类')}</span><span class="extra tags" title="${esc(p.tags)}">${tagsOf(p).map(t=>'<span>'+esc(t)+'</span>').join('')}</span>
 <span class="state ${p.live&&!p.modified?'':'pending'}">${p.live?(p.modified?'有修改':'已发布'):'草稿'}</span>
 <time>${esc(p.date)}</time>${btn('more:'+p.id,'•••','more','aria-label="更多操作"')}</div>`).join('')+
 pager(total,page,limit,'page:')
 if(!data.length)$('#list').innerHTML='<div class="empty">没有符合条件的文章'+btn('reset','清除筛选','border')+'</div>'
 $('#list').onchange=e=>{
  const all=$('.head input'),boxes=[...main.querySelectorAll('.entry input')]
  if(e.target===all)for(const el of boxes)el.checked=all.checked
  const n=boxes.filter(el=>el.checked).length
  all.checked=n===boxes.length;all.indeterminate=n>0&&!all.checked
  if(n)$('.tabs').innerHTML='已选 '+n+' 篇'+btn('clear','取消选择')+btn('bulk','删除所选','border')
  else tabs()
 }
}
const imageTypes='image/png,image/jpeg,image/gif,image/webp'
function pasteImages(e){
 const data=e.clipboardData
 if(!data)return
 let files=Array.from(data.files).filter(f=>f.type.startsWith('image/'))
 if(!files.length)files=Array.from(data.items||[]).filter(i=>i.kind==='file'&&i.type.startsWith('image/')).map(i=>i.getAsFile()).filter(Boolean)
 if(!files.length)return
 e.preventDefault()
 uploadImages(e.currentTarget,files).catch(report)
}
async function uploadImages(t,files){
 if(!t.isConnected||!files.length)return
 if(leaving||uploading)return notify('请等待当前操作完成')
 const status=$('#transfer'),bar=$('.bar'),preview=$('[data-a=preview]')
 let start=t.selectionStart,end=t.selectionEnd
 uploading=t.readOnly=bar.inert=preview.disabled=true
 try{
  for(const [i,file] of files.entries()){
   if(file.size>20971520)throw Error('单张原图不能超过 20 MiB')
   status.textContent=(file.size>1000000?'正在上传并压缩图片 ':'正在上传图片 ')+(i+1)+' / '+files.length
   const {url}=await post('/media',file)
   if(!t.isConnected)return
   t.setRangeText((i?'\n':'')+'![图片]('+url+')',start,end,'end')
   start=end=t.selectionEnd
   edit.body=t.value;draft()
  }
  status.textContent=''
 }catch(error){
  status.textContent=error.message
  throw error
 }finally{
  uploading=t.readOnly=bar.inert=preview.disabled=false
  if(t.isConnected)t.focus({preventScroll:true})
 }
}
function editor(p){
 edit={...(p?.copy||p||{title:'',tags:'',cat:'',body:''}),id:p?.id,revision:p?.revision,live:p?.live}
 document.body.className='edit'
 main.innerHTML=row(btn('back','←　文章')+'<small id="saved">'+(p?.copy?'已恢复修改':p?'已保存':'新草稿')+'</small>'+row(btn('rescue','导出草稿','','hidden')+btn('meta',icon(11),'','title="切换文章设置" aria-label="切换文章设置"')+btn('preview','预览','border')+btn('publish',p?.live?'更新文章':'发布文章','primary')),'editbar')+
 `<div class="workspace"><div class="paper"><div id="write"><input aria-label="文章标题" class="title" name="title" maxlength="160" value="${esc(edit.title)}" placeholder="文章标题">
 ${row(['二级标题','加粗','引用','代码','列表','链接','图片'].map((x,i)=>btn(i==6?'upload':'md:'+i,icon(16+i),'','aria-label="'+x+'" title="'+x+'"')).join(''),'bar')}
 <small id="transfer" role="status"></small><textarea aria-label="正文" name="body" placeholder="开始写作，或直接粘贴图片…">${esc(edit.body)}</textarea></div>
 <div id="view" hidden></div>
 ${row('<small>Markdown</small><small id="count"></small>','count')}</div>
 <div class="info"><h2>文章设置</h2>
 <div class="toolset">${btn('history','历史版本','border')+btn('split','实时预览','border')+btn('full','沉浸写作','border')+btn('markdown','导出 MD','border')+btn('plan','定时发布','border')}</div>
 <label>分类<input name="cat" list="cats" placeholder="选择或新建分类" value="${esc(edit.cat)}" maxlength="80"></label>
 <datalist id="cats">${cats().map(c=>'<option value="'+esc(c)+'">').join('')}</datalist>
 <label>标签<input name="tags" maxlength="500" value="${esc(edit.tags)}" placeholder="用空格或逗号分隔"></label><div id="chips"></div>
 <label>固定链接<input name="slug" maxlength="96" value="${esc(edit.slug)}" placeholder="留空自动生成"></label>
 ${check('pin','置顶文章',edit.pin)+check('page','独立页面，列在关于页',edit.page)}
 </div></div>`
 const area=$('#write textarea')
 area.onpaste=pasteImages
 area.ondragover=e=>e.preventDefault()
 area.ondrop=e=>{e.preventDefault();uploadImages(area,[...e.dataTransfer.files].filter(f=>f.type.startsWith('image/'))).catch(report)}
 $('.title').focus()
 for(const el of main.querySelectorAll('[name]'))el.oninput=()=>{edit[el.name]=el.type=='checkbox'?el.checked:el.value;draft()}
 chips();count()
}
function chips(){
 $('#chips').innerHTML=tagsOf(edit).map((t,i)=>btn('chip:'+i,esc(t)+' ×','','aria-label="移除标签 '+esc(t)+'"')).join('')
}
function count(){$('#count').textContent=edit.body.replace(/\s/g,'').length+' 字 · 约 '+Math.max(1,Math.ceil(edit.body.length/400))+' 分钟'}
let queue=Promise.resolve(),dirty=false,change=0
const draftKey=id=>'mini.offline.'+(id||'new')
let liveTimer
function draft(){
 try{localStorage.setItem(draftKey(edit.id),JSON.stringify(edit))}catch{notify('本机存储不足，请导出草稿')}
 clearTimeout(liveTimer)
 if($('.split'))liveTimer=setTimeout(async()=>{
  const view=$('#view'),n=change
  try{const html=await preview(edit);if(n===change&&view?.isConnected)view.innerHTML=html}catch{if(view)view.textContent='恢复网络后可预览'}
 },350)
 chips();count();dirty=true;change++
 $('#saved').textContent='尚未保存'
 clearTimeout(autosave)
 autosave=setTimeout(()=>flush().catch(report),700)
}
function flush(publish=false){
 clearTimeout(autosave)
 const current=edit,version=change
 const job=queue.then(async()=>{
  if(!current||current!==edit||!dirty&&!publish)return
  if(version!=change)return
  $('#saved').textContent='保存中…'
  const {title,body,cat,tags,slug,pin,page,revision}=current
  const data={title,body,cat,tags,slug,pin,page,revision,draft:!publish,live:publish}
  const result=await (current.id?patch('/posts/'+current.id,data):post('/posts',data))
  if(version===change||!current.id)localStorage.removeItem(draftKey(current.id))
  current.id=result.id;if(version!==change)localStorage.setItem(draftKey(current.id),JSON.stringify(current));current.revision=result.revision
  if(edit!==current)return
  $('[data-a=rescue]').hidden=true
  if(!current.slug&&version==change)$('[name=slug]').value=current.slug=result.copy?.slug||result.slug
  dirty=version!=change
  $('#saved').textContent=dirty?'尚未保存':result.copy?'修改已暂存，尚未更新':'已保存'
 })
 queue=job.catch(()=>{if(edit===current&&current)$('[data-a=rescue]').hidden=false;if($('#saved'))$('#saved').textContent='保存失败，按 Ctrl+S 重试'})
 return job
}
window.onbeforeunload=e=>{if(dirty||uploading||leaving){e.preventDefault();e.returnValue=true}}
const check=(k,t,v)=>`<label class="check"><input type="checkbox" name="${k}" ${v?'checked':''}>${t}</label>`
async function preview(p){
 const {html}=await post('/preview',{body:p.body})
 return `<article><h1>${esc(p.title)}</h1><small>${esc(db.author)}　${esc(p.cat)}</small>${html}</article>`
}
function taxonomy(){
 const byTag=tab==2,groups=db.terms[tab-1]
 $('section').innerHTML=groups.length?'<div class="terms head"><span>'+names[tab]+'名称</span><span>文章数</span><span>最近更新的文章</span></div>'+
 groups.map(({name,count,id,title},i)=>`<div class="terms entry">
 ${btn((byTag?'tag:':'cat:')+i,(byTag?'# ':'')+esc(name),'link')}
 <span>${count} 篇</span>${btn('edit:'+id,esc(title||'无标题草稿'),'link')}</div>`).join(''):
 '<p class="empty">编辑文章时可添加'+names[tab]+'。</p>'
}
function comments(){
 if(!db.enabled('comments')){
  $('section').innerHTML=btn('nav:5','去启用评论插件','border')
  return
 }
 $('.toolbar').insertAdjacentHTML('beforeend',search('搜索评论人、正文或文章',commentQ))
 $('section').before(tools())
 $('.search input').oninput=e=>{commentQ=e.target.value;reviewPage=1;delay(commentList)}
 commentList()
}
function renderComments({items,total,limit,counts}){
 db.comments=items
 $('.tabs').innerHTML=switcher(['全部','待审核','已通过'],counts,review,'review')
 const result=items.map(c=>{
  const p=c.post?{id:c.post,title:c.title}:null,i=c.id
  return `<div class="comment entry">
   <div class="who"><i>${esc(Array.from(c.author)[0])}</i><b>${esc(c.author||'未知读者')}</b></div>
   <div><p>${esc(c.text)}</p>${c.email?'<small>'+esc(c.email)+'</small>':''}${c.replies.map(r=>'<p class="answer">站长回复 · '+esc(r.text)+'</p>').join('')}
   <div class="source">${p?btn('read:'+p.id,icon(0)+esc(p.title||'无标题草稿'),'link'):c.post==null?'未关联文章':'原文已删除'}</div></div>
   <span class="state ${c.pending?'pending':''}">${c.pending?'待审核':'已通过'}</span>
   <time>${esc(c.date||"时间未知")}</time><div class="actions">${(!c.pending&&c.post?btn('reply:'+i,'回复'):'')+btn('approve:'+i,c.pending?'通过':'撤回')+btn('remove:'+i,'删除')}</div>
  </div>`
 }).join('')
 $('section').innerHTML=result?'<div class="comment head"><span>评论人</span><span>评论内容</span><span>状态</span><span>评论时间</span><span>操作</span></div>'+result+pager(total,reviewPage,limit,'cpage:'):
 '<div class="empty">'+(commentQ?'没有匹配的评论':review==1?'没有待审核的评论':'暂无评论')+'</div>'
}
const item=(a,b)=>row('<div>'+a+'</div>'+b,'item')
const fieldNames={blocked:'评论拦截词（逗号分隔）',filter:'可疑重复字符或大量链接送审',cover:'分享封面地址',icon:'网站图标地址',notFound:'404 页面文字',name:'博客名称',author:'作者',url:'站点根地址',intro:'首页简介',links:'首页链接',about:'关于',projects:'项目',width:'正文宽度',accent:'主题色',moderate:'新评论需要审核',randomAvatar:'默认勾选随机头像',suffix:'页面标题后缀'}
const form=(id,content,t='保存')=>`<form id="${id}">${content}<button class="primary">${t}</button></form>`
const control=(k,v)=>{
 const label=esc(fieldNames[k]||k)
 if(typeof v=='boolean')return check(k,label,v)
 if(['about','projects','intro','links'].includes(k))return `<label>${label} · Markdown<textarea name="${k}" rows="3">${esc(v)}</textarea></label>`
 return `<label>${label}<input type="${typeof v=='number'?'number':k=='accent'?'color':'text'}" name="${k}" value="${esc(v)}"></label>`
}
const kind=()=>tab==4?'themes':'extensions'
const providers={local:'本地',s3:'S3',r2:'Cloudflare R2',oss:'阿里云 OSS',qiniu:'七牛云',upyun:'又拍云'}
function storageForm(cfg){
 const field=(k,label,hint='',type='text')=>`<label>${label}<input name="${k}" type="${type}" autocomplete="${type==='password'?'new-password':'off'}" spellcheck="false" placeholder="${hint}" value="${esc(cfg[k])}"></label>`
 const keyHint=cfg.configured?'已保存，留空保留':'粘贴密钥'
 return form('storage',`<div class="presets" role="radiogroup" aria-label="存储预设">${Object.entries(providers).map(([k,name])=>`<label><input type="radio" name="provider" value="${k}" ${cfg.provider===k?'checked':''}><span>${name}</span></label>`).join('')}</div>
 <small id="storageHint"></small>
 <div id="cloud">
 ${field('endpoint','服务端点 Endpoint')}
 <div class="pair">${field('accessKeyId','Access Key ID',keyHint,'password')}${field('secretAccessKey','Secret Access Key',keyHint,'password')}</div>
 <div id="bucketPick" hidden></div>
 <details><summary>高级设置</summary><div class="advanced">
 <div class="pair">${field('bucket','存储桶','自动识别')}${field('region','区域','自动识别')}</div>
 ${check('virtualHostedStyle','使用桶名作为子域名',cfg.virtualHostedStyle)}
 ${field('publicUrl','图片域名或 CDN（可选）','留空由本站提供图片','url')}
 ${field('prefix','上传目录（可选）','blog/images')}
 </div></details>
 <small id="storageMode"></small>
 </div><small>图片压缩目标可在「媒体库」中调整。</small><p id="storageResult" role="status"></p>`,'保存图片设置')
}
function bindStorage(cfg){
 const f=$('#storage'),el=f.elements,details=f.querySelector('details')
 function mode(){
  $('#storageMode').textContent=el.publicUrl.value.trim()?'上传后自动插入 CDN 链接。请确保图片可公开读取。':'自动生成本站图片链接。请授予桶内对象读写权限，图片流量经过本站。'
 }
 function resetPicker(){
  $('#bucketPick').hidden=true
  $('#bucketPick').replaceChildren()
  el.bucket.closest('label').hidden=false
  el.bucket.placeholder='自动识别'
  $('#storageResult').textContent=''
 }
 function sync(reset){
  const k=el.provider.value,cloud=k!=='local',oss=k==='oss',up=k==='upyun',qn=k==='qiniu'
  $('#cloud').hidden=!cloud
  for(const input of f.querySelectorAll('#cloud input'))input.disabled=!cloud
  if(reset){
   resetPicker()
   for(const name of ['bucket','endpoint','region','publicUrl','prefix','accessKeyId','secretAccessKey'])el[name].value=cfg.provider===k?cfg[name]||'':''
   el.virtualHostedStyle.checked=k===cfg.provider&&cfg.virtualHostedStyle
  }
  const label=(input,text)=>input.closest('label').firstChild.textContent=text
  label(el.endpoint,up?'存储服务名':qn?'S3 空间域名':'服务端点 Endpoint')
  label(el.accessKeyId,up?'操作员名称':qn?'Access Key':'Access Key ID')
  label(el.secretAccessKey,up?'操作员密码':qn?'Secret Key':'Secret Access Key')
  if(up)el.endpoint.value=cfg.provider===k?cfg.bucket:''
  if(qn&&cfg.provider===k)el.endpoint.value=cfg.bucket+'.'+new URL(cfg.endpoint).hostname
  el.bucket.closest('label').parentElement.hidden=up
  el.bucket.disabled=el.region.disabled=up||!cloud
  details.open=oss
  for(const name of ['accessKeyId','secretAccessKey']){
   el[name].required=cloud&&k!==cfg.provider
   el[name].placeholder=k===cfg.provider&&cfg.configured?'已保存，留空保留':name==='accessKeyId'?'粘贴访问密钥 ID':'粘贴访问密钥'
  }
  if(up&&k!==cfg.provider){el.accessKeyId.placeholder='填写操作员名称';el.secretAccessKey.placeholder='填写操作员密码'}
  el.region.closest('label').hidden=k==='r2'||qn
  el.region.placeholder=oss?'cn-hangzhou':'自动识别'
  el.endpoint.placeholder=up?'填写又拍云存储服务名':qn?'粘贴空间概览中的 S3 域名':k==='r2'?'粘贴 R2 S3 API 地址或账户 ID':oss?'留空自动生成 OSS 端点':'粘贴桶地址或 S3 服务端点'
  el.virtualHostedStyle.closest('label').hidden=k!=='s3'
  el.endpoint.required=cloud&&!oss
  el.bucket.required=el.region.required=oss
   $('#storageHint').textContent={local:cfg.configured?'保存后会清除云配置，原云端代理链接将暂停访问。':'图片保存在本站，无需额外配置。',s3:'粘贴 S3 服务端点或桶地址。保存时自动识别存储桶和 AWS 区域。',r2:'从 R2 控制台复制 S3 API 端点。区域和图片地址自动配置。',oss:'请在高级设置填写存储桶和区域。',qiniu:'从七牛云空间概览复制 S3 域名，自动识别空间和区域。',upyun:'使用已授权的操作员，系统自动配置又拍云上传地址。'}[k]
  if(k===cfg.provider&&cfg.configured)$('#storageHint').textContent=up?'当前服务 · '+cfg.bucket:'当前存储桶 · '+cfg.bucket+'　'+cfg.region
  mode()
 }
 f.querySelector('.presets').onchange=()=>sync(true)
 el.endpoint.oninput=()=>{
  resetPicker()
  if(el.provider.value==='oss')return
  el.bucket.value=el.region.value=''
  if(cfg.configured&&el.provider.value===cfg.provider){
   $('#storageHint').textContent='更换上传目标需重新填写密钥，换桶后原云端代理链接将暂停访问。'
   if(el.publicUrl.value===cfg.publicUrl)el.publicUrl.value=''
   mode()
  }
  el.virtualHostedStyle.checked=false
 }
 el.publicUrl.oninput=mode
 f.addEventListener('invalid',event=>{if(details.contains(event.target))details.open=true},true)
 sync(false)
}
function pickBucket(names,message){
 const panel=$('#bucketPick'),f=$('#storage')
 panel.hidden=false
 panel.innerHTML=names.length?'<label>选择存储桶<select required><option value="">请选择</option>'+names.map(n=>'<option>'+esc(n)+'</option>').join('')+'<option value="_">手动输入</option></select></label>':''
 const bucket=f.elements.bucket,picker=panel.querySelector('select')||bucket
 if(!names.length){panel.hidden=true;f.querySelector('details').open=true;bucket.placeholder='只填写桶名'}
 else picker.oninput=()=>{
  if(picker.value==='_')return pickBucket([],'请填写存储桶名称后保存')
  bucket.value=picker.value
  $('#storageResult').textContent=''
 }
 bucket.closest('label').hidden=!!names.length
 $('#storageResult').textContent=message
 picker.focus()
}
function mailForm(c){
 const input=(name,title,hint,type='text')=>`<label>${title}<input name="${name}" type="${type}" value="${esc(c[name])}" autocomplete="${type==='password'?'new-password':'off'}" placeholder="${hint}"></label>`
 return form('mail',check('enabled','启用评论邮件通知',c.enabled)+
 '<small>有新评论时通知站长。回复已通过的评论时，通知留下邮箱的读者。</small>'+
 '<div class="pair">'+input('from','发件邮箱','name@example.com','email')+input('owner','站长收件邮箱','留空使用发件邮箱','email')+'</div>'+
 input('host','SMTP 服务器','smtp.example.com')+
 '<div class="pair"><label>加密方式<select name="secure"><option value="tls">TLS</option><option value="start" '+(c.secure?'':'selected')+'>STARTTLS</option></select></label>'+input('port','端口','465','number')+'</div>'+
 '<div class="pair">'+input('user','SMTP 账号','留空使用发件邮箱')+input('password','授权码或应用密码',c.configured?'已保存，留空保留':'输入授权码','password')+'</div>'+
 '<details><summary>通知模板</summary><p>可用变量 {site}、{title}、{comment}、{link}</p><label>站长通知<textarea rows="4" name="ownerTemplate">'+esc(c.ownerTemplate)+'</textarea></label><label>读者通知<textarea rows="4" name="replyTemplate">'+esc(c.replyTemplate)+'</textarea></label></details>'+btn('log','发送记录与重试','border')+
 '<small id="mailStatus" role="status">'+esc(c.status)+(c.waiting?' · '+c.waiting+' 封待发送':'')+'</small>'+btn('testMail','发送测试邮件至已保存的站长邮箱','','disabled'.repeat(+!c.enabled)),'保存邮件设置')
}
function showMail(panel,c){
 panel.innerHTML=mailForm(c)
 const el=$('#mail').elements
 el.secure.onchange=()=>el.port.value=el.secure.value==='tls'?465:587
 $('#mail').oninput=()=>{panel.querySelector('[data-a=testMail]').disabled=true;$('#mailStatus').textContent='保存设置后可以发送测试邮件'}
}
async function settingsTab(key){
 const storage=key==='storage',mail=key==='mail',mp=$('#mailPanel')
 mp.hidden=!mail
 const panel=$('#storagePanel')
 $('#sitePanel').hidden=storage||mail
 panel.hidden=!storage
 for(const b of main.querySelectorAll('.tabs button')){
  const active=b.dataset.a===key
  b.classList.toggle('active',active)
  b.setAttribute('aria-pressed',active)
 }
 if(mail&&!$('#mail')){
  mp.textContent='加载中…'
  const cfg=await api('/settings/mail')
  if(mp.isConnected)showMail(mp,cfg)
 }
 if(storage&&!$('#storage')){
  panel.textContent='加载中…'
  try{
   const cfg=await api('/settings/storage')
   if(panel.isConnected){panel.innerHTML=storageForm(cfg);bindStorage(cfg)}
  }catch(e){panel.textContent='加载失败，点击图片存储重试';throw e}
 }
}
function other(){
 if(tab==1||tab==2)return taxonomy()
 if(tab==3)return comments()
 const target=$('section')
 if(tab==4||tab==5){
  const theme=tab==4
  $('.toolbar').insertAdjacentHTML('beforeend',btn('install','安装'+names[tab],'primary'))
  target.innerHTML=db[kind()].map((p,i)=>{
   const status=p.active?'已启用':'未启用'
   return item(`<h3>${esc(p.name)} <small>${status}</small></h3><p>${esc(p.description||p.id)}</p>${(p.endpoints||[]).map(e=>'<code>GET'+(e.write?' / PATCH':'')+' /api/v1/plugins/'+esc(p.id+e.path)+'</code>').join('<br>')}`,row(
   (theme?btn('inspect:'+i,'预览'):p.active&&p.id=='analytics'?btn('stats','查看统计'):'')+
   (Object.keys(p.settings).length?btn('config:'+i,'配置'):'')+
   (!p.builtin&&!p.active?btn('uninstall:'+i,'卸载','danger'):'')+
   (theme&&p.active?'':btn('toggle:'+i,p.active?'停用':'启用','border'))))
  }).join('')+'<p class="muted">可安装 JSON 或 ZIP 格式的 MiniBlog 扩展。请仅使用可信来源。</p>'
 }else if(tab==6){
  target.innerHTML=row(row(btn('general','站点资料','tab active','aria-pressed="true"')+btn('storage','图片存储','tab','aria-pressed="false"')+btn('mail','邮件通知','tab','aria-pressed="false"'),'tabs'),'tools')+'<div id="mailPanel" hidden></div><div id="storagePanel" hidden></div><div id="sitePanel">'+form('site',['name','author','url','intro','links','about','projects','cover','icon','notFound'].map(k=>control(k,db[k])).join(''),'保存设置')+
  row(btn('rebuild','重建页面','border')+btn('export','导出数据','border')+btn('import','导入文章','border')+btn('mdImport','导入 Markdown','border')+btn('mdExport','导出 Markdown','border')+btn('password','修改密码','border'),'options')+
  row(btn('snapshot','下载内容快照','border')+btn('restore','恢复内容快照','border'),'options')+
  '<p class="muted">快照含文章、评论、本地图片和站点资料。云端图片需单独备份。超过 5 MiB 或需备份插件与账户，请停服使用 backup.js。</p></div>'
 }else{
  target.innerHTML=item('API 根路径　<code>/api/v1</code>','<a href="/api/v1/openapi.json" target="_blank">OpenAPI 文档</a>')+
   item('管理令牌具有完整管理权限，请妥善保管。',btn('token','创建令牌','primary'))+
   db.tokens.map(t=>item(esc(t.name)+'　<small>'+new Date(t.expires).toLocaleDateString()+' 到期</small>',btn('revoke:'+t.id,'撤销','border'))).join('')
 }
}
function download(data,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([typeof data==='string'?data:JSON.stringify(data)],{type:typeof data==='string'?'text/markdown':'application/json'}))
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
function filePicker(accept,fn,multiple=false){
 const input=document.createElement('input')
 input.type='file';input.accept=accept;input.multiple=multiple
 input.onchange=()=>{if(input.files[0])fn(multiple?[...input.files]:input.files[0]).catch(report)}
 input.click()
}
function dialogForm(title,id,fields,action){modal([title,form(id,fields,action)])}
async function refresh(){await load();show()}
function reset(category='',label=''){q='';cat=category;tag=label;reverse=false;filter=0;page=1;show(0)}
async function submit(e){
 const f=e.target,v=Object.fromEntries(new FormData(f))
 switch(f.id){
 case 'login':
  if('confirm'in v){
   if(v.password!==v.confirm)throw Error('两次输入的密码不一致')
   await post('/auth/setup',{password:v.password})
  }
  await post('/auth/login',{password:v.password});return start()
 case 'storage':{
  const data=v.provider==='local'?{provider:'local'}:{...v,virtualHostedStyle:!!v.virtualHostedStyle}
  if(v.provider==='upyun'){data.bucket=v.endpoint;delete data.endpoint}
  let cfg
  f.inert=true
  $('#storageResult').textContent='正在配置…'
  try{cfg=await patch('/settings/storage',data)}
  catch(err){
   if(!f.isConnected)return
   f.inert=false
   if(err.buckets)return pickBucket(err.buckets,err.message)
   $('#storageResult').textContent=err.message
   return
  }finally{f.inert=false}
  if(f.isConnected){
   $('#storagePanel').innerHTML=storageForm(cfg)
   bindStorage(cfg)
   $('#storageResult').textContent='已保存 · '+providers[cfg.provider]
  }
  return
 }
 case 'mail':{
  f.inert=true
  try{
   const cfg=await patch('/settings/mail',{...v,enabled:!!v.enabled,secure:v.secure==='tls',port:Number(v.port)})
   if(f.isConnected){showMail(f.parentElement,cfg);notify('邮件设置已保存')}
  }finally{f.inert=false}
  return
 }
 case 'answer':{
  const result=await post('/plugins/comments/'+box.dataset.comment+'/reply',v)
  box.close();await refresh();notify(result.queued?'回复已发布，通知邮件已排队':'回复已发布，未发送邮件');return
 }
 case 'policy':await patch('/backups',{...v,days:+v.days,daily:!!v.daily,images:!!v.images,cloud:!!v.cloud});await manage(10);notify('备份策略已保存');return
 case 'verify':{
  const result=await post('/backups/restore',v)
  if(!confirm('校验通过。备份含 '+result.posts+' 篇文章、'+result.comments+' 条评论、'+result.images+' 张图片。将先创建安全副本，再替换当前内容。确定恢复？'))return
  await post('/backups/restore',{...v,confirm:'RESTORE'});box.close();await refresh();notify('恢复完成');return
 }
 case 'schedule':await patch('/posts/'+edit.id+'/schedule',{due:new Date(v.due).getTime()});box.close();notify('定时发布已设置');return
 case 'site':Object.assign(db,await patch('/settings',v));notify('设置已保存');return
 case 'token':{
  const result=await post('/tokens',{name:v.name,days:+v.days})
  await refresh()
  modal(['请复制令牌','<p>关闭后无法再次查看</p><input readonly aria-label="访问令牌" value="'+result.token+'">'])
  $('dialog input').select() 
  return
 }
 case 'password':
  await patch('/auth/password',v);box.close();login(false);return
 case 'config':{
  const p=db[kind()][box.dataset.index],data={}
  for(const [k,val] of Object.entries(p.settings))data[k]=typeof val=='boolean'?!!v[k]:typeof val=='number'?Number(v[k]):v[k]
  await patch('/'+kind()+'/'+p.id+'/settings',data);break
 }
 }
 if(box.open)box.close()
 await refresh()
}
document.onsubmit=e=>{
 e.preventDefault()
 const b=e.target.querySelector('button[type=submit],button:not([type])')
 if(b)b.disabled=true
 submit(e).catch(err=>{if(box.open){box.querySelector('.error')?.remove();box.insertAdjacentHTML('beforeend','<p class="error">'+esc(err.message)+'</p>')}else report(err)}).finally(()=>{if(b)b.disabled=false})
}
let leaving=false,uploading=false
async function leave(publish){
 if(leaving||uploading)return notify('请等待当前操作完成')
 if(publish&&(!edit.title.trim()||!edit.body.trim()))return notify('请填写标题和正文')
 const version=change
 leaving=true
 main.inert=true
 try{
  await flush(publish)
  if(dirty||version!==change)return notify('内容有变化，请重新保存')
  if(publish){edit.live=true;$('#saved').textContent='已发布'}
  await load()
  if(dirty||version!==change)return notify('内容有变化，请重新保存')
  if(publish){reset();notify('文章已发布')}
  else show()
 }finally{main.inert=false;leaving=false}
}
async function click(e){
 if(leaving)return
 const b=e.target.closest('[data-a]')
 if(document.body.classList.contains('open')&&!e.target.closest('aside')){
   document.body.classList.remove('open');return
 }
 if(edit&&document.body.classList.contains('focus')&&matchMedia('(max-width:940px)').matches&&!e.target.closest('.info,.editbar')){
  document.body.classList.remove('focus');return
 }
 if(!b)return
 const [a,x]=b.dataset.a.split(':'),i=Number(x),p=db.posts.find(p=>p.id==i)
 if(box.open)box.close()
 switch(a){
 case 'fold':case 'compact':
 localStorage[a]=root.classList.toggle(a)?'1':'0'
 if(a=='compact')show()
 break
 case 'clear':list();break
 case 'bulk':{
  const ids=[...main.querySelectorAll('.entry input:checked')].map(x=>x.value)
  if(!ids.length||!confirm('移到回收站共 '+ids.length+' 篇文章？无法恢复。'))return
  try{for(const id of ids)await remove('/posts/'+id)}
  finally{await refresh()}
  break
 }
 case 'recover':await post('/trash/'+i);await refresh();notify('已恢复为草稿');break
 case 'purge':if(confirm('永久删除这篇文章、相关评论和历史版本？此操作不可撤销。')){await remove('/trash/'+i);await refresh()}break
 case 'testStorage':{const r=await post('/status/storage');notify(r.clean===false?'读写成功，测试对象未能删除':'存储测试通过');break}
 case 'backupNow':b.disabled=true;try{notify('正在生成并校验备份');await post('/backups');await manage(10);notify('备份完成')}finally{b.disabled=false}break
 case 'verify':dialogForm('校验与恢复','verify','<input type="hidden" name="name" value="'+esc(db.archiveFiles[i].name)+'"><label>备份密码<input type="password" name="password" placeholder="留空使用已保存的密码"></label>','开始校验');break
 case 'addImage':filePicker(imageTypes,async files=>{for(const f of files)await post('/media',f);await manage(8)},true);break
 case 'replace':filePicker(imageTypes,async f=>{const m=db.media[i];if(!confirm('替换本站使用此图的全部文章？云端旧直链不会在站外改变。'))return;const r=await post('/media',f);await post('/media/'+m.id+'/replace',r);await manage(8)});break
 case 'stage':case 'move':case 'clean':{
  const ids=[...main.querySelectorAll('.photo input:checked')].map(el=>+el.value)
  if(!ids.length)return notify('请先选择图片')
  if(a!=='stage'&&!confirm((a==='clean'?'移除未引用的图片记录和本地文件':'迁移图片并更新文章链接')+'，共 '+ids.length+' 张？'))return
  b.disabled=true
  try{if(a==='clean')await post('/media/cleanup',{ids});else for(const id of ids)await post('/media/'+id+'/'+a);notify('已完成 '+ids.length+' 张')}finally{await manage(8)}break
 }
 case 'log':{
  const logs=await api('/mail/log')
  modal(['邮件发送记录',logs.map(m=>item('<strong>'+(m.r<0?'评论通知':'回复通知')+' #'+m.c+'</strong><p>'+new Date(m.time).toLocaleString()+' · '+esc(m.result)+'</p>',m.failed?btn('retry:'+m.id,'重试'):'')).join('')||'暂无发送记录']);break
 }
 case 'retry':await post('/mail/log/'+i+'/retry');notify('已重新排队');break
 case 'general':case 'storage':case 'mail':return settingsTab(a)
 case 'testMail':{
  const status=$('#mailStatus'),button=$('[data-a=testMail]')
  button.disabled=true;status.textContent='正在发送…'
  try{await post('/settings/mail/test');status.textContent='邮件服务器已接收，请查收测试邮件'}
  catch(e){status.textContent=e.message}
  finally{button.disabled=false}
  break
 }
 case 'reply':{
  const c=db.comments.find(x=>x.id===i)
  box.dataset.comment=i
  dialogForm('回复 '+esc(c.author),'answer','<p>'+esc(c.text)+'</p><label>公开回复<textarea name="text" maxlength="1500" rows="4" required></textarea></label><small>'+(c.email?'启用邮件通知后将发送给 '+esc(c.email):'读者未留邮箱，仅在原文展示。')+'</small>','发布回复')
  $('#answer textarea').focus();break
 }
 case 'menu':document.body.classList.add('open');break
 case 'nav':if(i==3)await load();if(i==0)reset();else show(i);break
 case 'reset':reset();break
 case 'filter':filter=i;page=1;list();break
 case 'sort':reverse=!reverse;page=1;list();break
 case 'prev':page--;list();break
 case 'next':page++;list();break
 case 'page':page=i;list();break
 case 'cat':reset(cats()[i]);break
 case 'tag':reset('',tags()[i]);break
 case 'untag':tag='';page=1;show();break
 case 'review':review=i;reviewPage=1;commentList();break
 case 'cpage':reviewPage=i;commentList();break
 case 'approve':
 await patch('/plugins/comments/'+i,{pending:!db.comments.find(c=>c.id===i).pending})
 await refresh();break
 case 'history':{
  await flush();if(!edit.id)return notify('还没有历史版本')
  const list=await api('/posts/'+edit.id+'/versions')
  modal(['历史版本',list.map(v=>item('<strong>'+esc(v.doc.title||'未命名')+'</strong><p>'+new Date(v.rev).toLocaleString()+'</p>',btn('compare:'+v.id,'对比'))).join('')||'暂无旧版本'])
  break
 }
 case 'compare':{
  const v=(await api('/posts/'+edit.id+'/versions')).find(x=>x.id===i)
  if(!v)return notify('版本已更新，请重新选择')
  modal(['版本对比','<div class="diff">'+[v.doc,edit].map((x,k)=>'<div><b>'+(k?'当前':'历史')+' · '+esc(x.title)+'</b><pre>'+esc(x.body)+'</pre></div>').join('')+'</div>'+btn('revert:'+i,'恢复到草稿','primary')]);break
 }
 case 'revert':await flush();editor(await post('/posts/'+edit.id+'/versions/restore',{version:i,revision:edit.revision}));break
 case 'split':{
  const active=$('.paper').classList.toggle('split');$('#view').hidden=!active;$('#write').hidden=false
  document.body.classList.remove('focus');b.textContent=active?'结束实时预览':'实时预览';if(active)$('#view').innerHTML=await preview(edit);break
 }
 case 'full':document.body.classList.toggle('zen');document.body.classList.remove('focus');break
 case 'markdown':download(edit.body,(edit.slug||'draft')+'.md');break
 case 'plan':{
  await flush();if(!edit.id)return notify('请先写下文章')
  const plan=(await api('/schedule')).find(s=>s.post===edit.id)
  dialogForm('定时发布','schedule','<small>按本机时间发布届时的最新草稿</small>'+(plan?'<p>'+new Date(plan.due).toLocaleString()+esc(plan.error||'')+'</p>'+btn('unschedule','取消计划'):'')+'<label>发布时间<input type="datetime-local" required name="due"></label>','保存计划');break
 }
 case 'unschedule':await patch('/posts/'+edit.id+'/schedule',{due:0});notify('已取消');break
 case 'more':modal([esc(p.title||'无标题草稿'),btn('edit:'+i,'编辑文章')+btn('read:'+i,'预览')+(p.live?btn('undo:'+i,'撤回为草稿'):'')+btn('delete:'+i,'删除文章','danger')]);break
 case 'delete':modal(['删除文章？','<p>可从回收站恢复为草稿。</p>'+btn('confirm:'+i,'确认删除','danger')]);break
 case 'confirm':await remove('/posts/'+i);await refresh();break
 case 'undo':await patch('/posts/'+i,{revision:p.revision,live:false});await refresh();break
 case 'new':case 'edit':{
  const seq=++generation
  clearTimeout(searchTimer)
  const article=a=='edit'?await api('/posts/'+i):null
  if(seq===generation){dirty=false;editor(article)
   const saved=localStorage.getItem(draftKey(article?.id))
   if(saved&&confirm('恢复此浏览器未同步的草稿？请核对内容再保存。')){
    const data=JSON.parse(saved);editor({...article,copy:data});draft()
   }}
  break
 }
 case 'back':return leave(false)
 case 'rescue':download({originalSlug:edit.slug,posts:[{...edit,slug:'',live:false,copy:null}]},'draft.json');break
 case 'chip':{
  const labels=tagsOf(edit)
  labels.splice(i,1)
  edit.tags=$('[name=tags]').value=labels.join(' ')
  draft();break
 }
 case 'md':{
 const t=$('textarea'),s=t.selectionStart,end=t.selectionEnd,mark=['## ','**','> ',String.fromCharCode(96),'- ','['][i]
 t.setRangeText(mark+t.value.slice(s,end)+(i==5?'](https://)':i%2?mark:''),s,end)
 t.focus();t.setSelectionRange(s+mark.length,end+mark.length);edit.body=t.value;draft();break
 }
 case 'upload':{
  const t=$('textarea')
  filePicker(imageTypes,files=>uploadImages(t,files),true);break
 }
 case 'meta':if(document.body.classList.contains('zen'))document.body.classList.remove('zen');else document.body.classList.toggle('focus');break
 case 'preview':{
 if($('.split')){$('.split').classList.remove('split');$('#view').hidden=true;$('[data-a=split]').textContent='实时预览';return}
 const view=$('#view')
 if(view.hidden)view.innerHTML=await preview(edit)
 $('#write').hidden=view.hidden;view.hidden=!view.hidden
 b.textContent=view.hidden?'预览':'继续编辑';break
 }
 case 'publish':return leave(true)
 case 'site':window.open('/','_blank','noopener');break
 case 'read':{
 const seq=++generation
 clearTimeout(searchTimer)
 const html=await preview(await api('/posts/'+i))
 if(seq!==generation)return
 document.body.className='edit'
 main.innerHTML=row(btn('back','‹　返回管理')+'<b>'+esc(db.name)+'</b>')+html;break
 }
 case 'remove':modal(['删除这条评论？',btn('erase:'+i,'确认删除','danger')]);break
 case 'erase':await remove('/plugins/comments/'+i);await refresh();break
 case 'logout':await post('/auth/logout');login(false);break
 case 'token':dialogForm('创建令牌','token',field('name','用途')+control('days',30).replace('>days<','>有效天数<'),'创建');break
 case 'revoke':await remove('/tokens/'+i);await refresh();break
 case 'password':dialogForm('修改后将注销全部会话和令牌','password','<label>原密码<input name="current" type="password" required></label><label>新密码<input name="password" type="password" minlength="10" required></label>');break
 case 'install':{
  const url='/'+kind()
  filePicker('.zip,.json',async f=>{
   await post(url,/\.zip$/i.test(f.name)?f:JSON.parse(await f.text()))
   await refresh();notify('已安装，请预览或启用')
  });break
 }
 case 'toggle':case 'inspect':case 'config':case 'uninstall':{
  const item=db[kind()][i],url='/'+kind()+'/'+item.id
  if(a=='inspect')return window.open(base+url+'/preview','_blank','noopener')
  if(a=='config'){
   box.dataset.index=i
   return dialogForm(esc(item.name),'config',Object.entries(item.settings).map(([k,v])=>control(k,v)).join(''))
  }
  if(a=='uninstall'){
   if(!confirm('确认卸载 '+item.name+'？'))return
   await remove(url)
  }else await post(url+'/'+(tab==4?'activate':item.active?'disable':'enable'))
  await refresh();break
 }
 case 'stats':{
  const {daily,top}=await api('/plugins/analytics')
  modal(['近 30 天','<h3>浏览量 / 估算访客</h3>'+(daily.map(d=>item(d.day,d.pv+' / '+d.uv)).join('')||'<p>暂无访问记录</p>')+'<h3>访问最多的页面</h3>'+top.map(d=>item(esc(d.path),''+d.pv)).join('')]);break
 }
 case 'rebuild':await post('/rebuild');notify('页面已重建');break
 case 'export':download(await api('/export'),'miniblog.json');break
 case 'snapshot':download(await api('/snapshot'),'miniblog-snapshot.json');break
 case 'restore':filePicker('.json',async f=>{
  if(f.size+64>5242880)throw Error('快照超过上传限制，请使用离线备份')
  const data=JSON.parse(await f.text())
  if(data.format!=='MiniBlog/1')throw Error('请使用内容快照，普通导出请用导入文章')
  if(prompt('将覆盖文章、图片、评论和站点设置。请先另存当前快照，输入“恢复”继续')!=='恢复')return
  await post('/restore',{...data,confirm:'REPLACE'})
  await refresh();notify('快照已恢复')
 });break
 case 'mdImport':filePicker('.md,.markdown',async files=>{
  const posts=await Promise.all(files.map(async f=>({title:f.name.replace(/\.[^.]+$/,''),body:await f.text()})))
  await post('/import',{posts});await refresh();notify('已导入 '+posts.length+' 篇草稿')
 },true);break
 case 'mdExport':location.href=base+'/markdown.zip';break
 case 'import':filePicker('.json',async f=>{
  const data=JSON.parse(await f.text())
  if(!confirm('追加导入文章并保留其发布状态？'))return
  await post('/import',data);await refresh();notify('导入成功')
 });break
 }
}
document.onclick=e=>click(e).catch(report)
document.onkeydown=e=>{
 if(box.open||leaving)return
 if(e.key=='/'&&$('.search input')&&e.target.tagName!='INPUT'){e.preventDefault();$('.search input').focus()}
 if(edit&&e.key=='s'&&(e.ctrlKey||e.metaKey)){e.preventDefault();flush().catch(report)}
 if(e.key=='Escape')document.body.classList.remove('open','focus','zen')
}
start().catch(report)



const sizeText=n=>n>=1048576?(n/1048576).toFixed(1)+' MiB':Math.ceil(n/1024)+' KB'
async function manage(section){
 const target=$('section')
 target.innerHTML='<p class="muted">加载中…</p>'
 if(section===9){
  const trash=await api('/trash')
  target.innerHTML=trash.map(x=>item('<strong>'+esc(x.title||'无标题')+'</strong><p>'+esc(x.deleted)+'</p>',row(btn('recover:'+x.id,'恢复为草稿','border')+btn('purge:'+x.id,'永久删除')))).join('')||'<p class="empty">回收站为空</p>'
 }else if(section===8){
  const [images,limit,storage]=await Promise.all([api('/media'),api('/settings/image'),api('/settings/storage')]);db.media=images
  target.innerHTML='<div class="media-top"><div><h2>媒体库</h2><p>图片统一在这里查找、复制、替换和迁移。切换上传目标不会删除已有图片。</p></div>'+btn('addImage','上传图片','primary')+'</div><div class="media-destination"><span></span><div><small>新上传默认保存到</small><strong>'+esc(providers[storage.provider]||'本地')+'</strong><small>'+esc(storage.provider==='local'?'保存在 MiniBlog 数据目录':([storage.bucket,storage.prefix].filter(Boolean).join(' / ')||storage.endpoint||'当前图片存储配置'))+'</small></div></div><div class="media-tools"><label class="media-search">搜索文件名或文章<input id="mediaQ" type="search" placeholder="输入关键词…"></label><label>图片压缩<select id="kb">'+[100,200,500,1000,0].map(k=>'<option value="'+k+'" '+(limit.kb===k?'selected':'')+'>'+(k?k+' KB':'保留原图')+'</option>').join('')+'</select></label><label class="media-check"><input id="unused" type="checkbox">仅看未引用</label></div><div class="media-bulk"><label><input id="selectMedia" type="checkbox">全选当前结果</label><span id="mediaCount"></span><div>'+btn('stage','暂存到本地','border')+btn('move','迁移到当前目标','border')+btn('clean','清理未引用','border')+'</div></div><p class="media-note">清理只移除未引用图片的本站记录与本地文件，不删除云端原件。迁移会更新文章中的图片链接。</p><div class="library"></div>'
  const render=()=>{target.querySelector('.library').innerHTML=images.map((m,i)=>m.refs.length&&$('#unused').checked?'':`<div class="photo"><label><input type="checkbox" value="${m.id}"><img loading="lazy" alt="" src="${esc(m.url)}"></label><div><a target="_blank" rel="noopener" href="${esc(m.url)}">${esc(m.file.slice(0,12))}…${esc(m.file.split('.').pop())}</a><small>${m.source==='local'?'本地':'云端'} · ${m.size?sizeText(m.size):'未知大小'} ${m.w?m.w+' × '+m.h:''} ${esc(m.added||'')}</small><small>${esc(m.refs.join('、')||'未引用')}</small></div>${btn('replace:'+i,'替换','border')}</div>`).join('')||'<p class="empty">暂无图片</p>'}
  const enhance=()=>{const q=$('#mediaQ').value.trim().toLocaleLowerCase(),unused=$('#unused').checked,cards=[...target.querySelectorAll('.photo')];for(const card of cards){const m=images.find(x=>x.id==card.querySelector('input')?.value),info=card.querySelector('div');if(!m)continue;card.hidden=!!(unused&&m.refs.length)||!!(q&&!((m.file+' '+(providers[m.provider]||'')+' '+m.refs.join(' ')).toLocaleLowerCase().includes(q)));if(card.hidden)card.querySelector('input').checked=false;const preview=card.querySelector('img');if(preview)preview.alt=m.file;info?.classList.add('photo-info');let tag=card.querySelector('.source-tag');if(!tag){tag=document.createElement('span');tag.className='source-tag';info?.prepend(tag)}tag.textContent=providers[m.provider]||'旧云端配置';tag.classList.toggle('local',m.provider==='local');if(!card.querySelector('[data-copy]'))for(const [kind,label] of [['url','复制链接'],['markdown','复制 Markdown']]){const copy=document.createElement('button');copy.type='button';copy.className='border media-copy';copy.dataset.copy=kind;copy.textContent=label;card.append(copy)} }$('#mediaCount').textContent=cards.filter(c=>!c.hidden).length+' 张图片 · '+images.length+' 张总计';$('#selectMedia').checked=false};$('#unused').onchange=()=>{render();enhance()};$('#mediaQ').oninput=enhance;$('#selectMedia').onchange=e=>target.querySelectorAll('.photo input').forEach(c=>{if(!c.closest('.photo').hidden)c.checked=e.target.checked});target.querySelector('.library').onchange=e=>{if(e.target.matches('.photo input')){const visible=[...target.querySelectorAll('.photo:not([hidden]) input')];$('#selectMedia').checked=!!visible.length&&visible.every(c=>c.checked)}};target.querySelector('.library').onclick=async e=>{const b=e.target.closest('[data-copy]');if(!b)return;const m=images.find(x=>x.id==b.closest('.photo').querySelector('input').value),url=new URL(m.url,location.origin).href,value=b.dataset.copy==='markdown'?'![]('+url+')':url;try{await navigator.clipboard.writeText(value);notify(b.dataset.copy==='markdown'?'Markdown 图片链接已复制':'图片链接已复制')}catch{modal(['复制图片链接','<textarea readonly>'+esc(value)+'</textarea>']);$('#dialog textarea')?.select()}};render();enhance()
  $('#kb').onchange=e=>patch('/settings/image',{kb:+e.target.value}).then(()=>notify('压缩设置已保存')).catch(report)
 }else if(section===10){
  const c=await api('/backups');db.archiveFiles=c.files
  target.innerHTML=form('policy','<p>加密备份包含文章、历史、评论、本地图片、统计与站点资料。账户和程序升级前请另做完整备份。</p>'+check('daily','每日自动备份',c.daily)+check('cloud','同步到当前图片存储桶',c.cloud)+check('images','同时下载云端图片原件',c.images)+'<div class="pair"><label>本地保留<select name="days"><option value="7">7 天</option><option value="30" '+(c.days===30?'selected':'')+'>30 天</option></select></label><label>备份密码<input type="password" name="password" autocomplete="new-password" minlength="12" placeholder="'+(c.configured?'已保存，留空保留':'至少 12 位，请另存密码')+'"></label></div>','保存策略')+'<div class="toolset controls">'+btn('backupNow','立即备份','border')+'<small>'+esc(c.last?.error||c.last?.date||'尚未生成备份')+'</small></div>'+c.files.map((f,i)=>item('<a href="'+base+'/backups/file?name='+encodeURIComponent(f.name)+'">'+new Date(+f.name.slice(0,13)).toLocaleString()+' ↓</a><p>'+sizeText(f.size)+'</p>',btn('verify:'+i,'校验与恢复','border'))).join('')
 }else if(section===11){
  const s=await api('/status')
  target.innerHTML='<div class="toolset controls">'+btn('nav:11','刷新','border')+btn('testStorage','测试存储读写','border')+btn('log','邮件记录','border')+'</div><div class="metrics">'+Object.entries({'系统版本':s.version,'已运行':Math.floor(s.uptime/60)+' 分钟','进程内存':sizeText(s.rss),'数据库':sizeText(s.db),'核心文件':sizeText(s.app),'今日浏览 / 访客':db.enabled('analytics')?s.pv+' / '+s.uv:'统计未启用','响应体流量':sizeText(s.bytes),'缓存响应占比':(100*s.hits/Math.max(s.requests,1)).toFixed(1)+'%','处理耗时':(s.time/Math.max(s.requests,1)).toFixed(2)+' ms','图片存储':s.provider,'待发送邮件':s.mail.waiting,'上次备份':s.backup?.error||s.backup?.date||'暂无'}).map(([k,v])=>'<div><small>'+k+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div><p class="muted">流量按本次启动后有长度记录的响应体统计，不含协议开销。缓存占比为直接从内存返回的请求比例。</p><h3>定时发布</h3>'+ (s.plans.map(x=>item(esc(x.title)+'<p>'+esc(x.error||new Date(x.due).toLocaleString())+'</p>',btn('edit:'+x.post,'打开'))).join('')||'<p class="muted">暂无发布计划</p>')
 }
}
