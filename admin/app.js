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
const names=['文章','分类','标签','评论','主题','插件','站点设置','API 访问','媒体库','回收站','备份','系统状态','页面管理','导航管理','操作日志']
let db,tag='',commentQ='',review=0
let tab=0,filter=0,q='',cat='',page=1,reverse=false,edit,timer,autosave
const base='/api/v1'
async function api(url,method='GET',body){
 const headers={'X-MiniBlog':'admin'},file=body instanceof File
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
const menuIcons=[0,15,1,2,3,4,5,6,22,7,16,14,11,20,12]
const search=(label,value)=>`<label class="search">${icon(9)}<input type="search" placeholder="${label}" aria-label="${label}" value="${esc(value)}"><kbd>/</kbd></label>`
const switcher=(labels,groups,current,action)=>labels.map((name,i)=>btn(action+':'+i,name+'<span>'+groups[i]+'</span>','tab '+(current==i?'active':''),'aria-pressed="'+(current==i)+'"')).join('')
const root=document.documentElement
for(const key of ['fold','compact'])root.classList.toggle(key,localStorage[key]=='1')
const density=()=>btn('compact',icon(12),'density','title="切换列表密度" aria-label="紧凑模式" aria-pressed="'+root.classList.contains('compact')+'"')
function show(i=tab){
 if(i!==tab){listPage=1;keyword='';mediaFilter=0;logFilter='';logMethod='';logBefore=0}
 generation++;clearTimeout(searchTimer);tab=i;edit=null;document.body.className=''
 const sections={0:'内容',4:'外观与扩展',6:'系统'},pending=db.pending
 $('aside').innerHTML=`<strong>${logo}<span>MiniBlog</span>${btn('fold',icon(11),'','aria-label="切换侧栏"')}</strong>`+
 [0,12,1,2,3,8,9,4,5,13,6,7,10,11,14].map(j=>{const x=names[j];return (sections[j]?'<small>'+sections[j]+'</small>':'')+btn('nav:'+j,icon(menuIcons[j])+'<span>'+x+'</span>'+(j==3&&pending?'<small>'+pending+'</small>':''),tab==j?'on':'','title="'+x+'" aria-label="'+x+'"'+(tab==j?' aria-current="page"':''))}).join('')+
 '<div class="space"></div>'+btn('site',icon(10)+'<span>预览博客</span>','','title="预览博客"')+`<div class="user row"><b>${esc(Array.from(db.author)[0])}</b><div>${esc(db.author)}<small>${esc(db.name)}</small></div>${btn('logout','退出')}</div>`
 main.innerHTML=row('<h1>'+names[i]+'</h1>'+(i==0||i===12?search(i?'搜索页面':'搜索文章',q)+btn('new',icon(8)+(i?'新建页面':'写文章'),'primary'):''),'toolbar')+'<section></section>'
 if(i===12){$('section').before(tools());$('section').innerHTML='<div id="list"></div>';$('.search input').oninput=e=>{q=e.target.value;page=1;delay(list)};return list()}
 if(i>=8)return manage(i).catch(report)
 if(i){other();paginateItems();return}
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
 const seq=++generation,size=10
 const n=isComment?reviewPage:page
 const params=new URLSearchParams({offset:(n-1)*size,limit:size,q:isComment?commentQ:q})
 if(isComment){
  if(review)params.set('pending',review===1?1:0)
 }else{
  params.set('page',tab===12?1:0)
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
 const pages=tab===12
 const tabs=()=>$('.tabs').innerHTML=switcher(['全部','已发布','草稿'],counts,filter,'filter')
 tabs()
 $('#list').innerHTML=`<div class="grid head">${selectBox(0,'全选本页')}<span>${pages?'页面标题':'文章标题'}</span><span class="extra">分类</span><span class="extra">标签</span><span>状态</span>${btn('sort','更新时间 '+(reverse?'↑':'↓'))}</div>`+
 data.map(p=>`<div class="grid entry">
 ${selectBox(p.id,'选择 '+p.title)}
 ${btn('edit:'+p.id,esc(p.title||'无标题草稿')+(p.pin?icon(13):''),'link','title="'+esc(p.title)+'"')}
 <span class="extra">${esc(p.cat||'未分类')}</span><span class="extra tags" title="${esc(p.tags)}">${tagsOf(p).map(t=>'<span>'+esc(t)+'</span>').join('')}</span>
 <span class="state ${p.live&&!p.modified?'':'pending'}">${p.live?(p.modified?'有修改':'已发布'):'草稿'}</span>
 <time>${esc(p.date)}</time>${btn('more:'+p.id,'•••','more','aria-label="更多操作"')}</div>`).join('')+
 pager(total,page,limit,'page:')
 if(pages){
  const fields=main.querySelectorAll('.head .extra');fields[0].textContent='路径';fields[1].remove()
  main.querySelectorAll('.grid').forEach((r,j)=>{
   r.classList.add('pageRow')
   if(!j)return
   const x=data[j-1],el=r.querySelector('.extra');el.nextElementSibling.remove();el.textContent=(x.root?'/':'/page/')+x.slug;el.title=el.textContent
  })
 }
 if(!data.length)$('#list').innerHTML='<div class="empty">没有符合条件的内容'+btn('reset','清除筛选','border')+'</div>'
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
 edit={...(p?.copy||p||{title:'',tags:'',cat:'',body:'',page:tab===12,root:tab===12}),id:p?.id,revision:p?.revision,live:p?.live}
 document.body.className='edit'
 main.innerHTML=row(btn('back','←　文章')+'<small id="saved">'+(p?.copy?'已恢复修改':p?'已保存':'新草稿')+'</small>'+row(btn('rescue','导出草稿','','hidden')+btn('meta',icon(11),'','title="切换文章设置" aria-label="切换文章设置"')+btn('preview','预览','border')+btn('publish',p?.live?'更新文章':'发布文章','primary')),'editbar')+
 `<div class="workspace"><div class="paper"><div id="write"><input aria-label="文章标题" class="title" name="title" maxlength="160" value="${esc(edit.title)}" placeholder="文章标题">
 ${row(['二级标题','加粗','引用','代码','列表','链接','图片'].map((x,i)=>btn(i==6?'upload':'md:'+i,icon(16+i),'','aria-label="'+x+'" title="'+x+'"')).join(''),'bar')}
 <small id="transfer" role="status"></small><textarea aria-label="正文" name="body" placeholder="开始写作，或直接粘贴图片…">${esc(edit.body)}</textarea></div>
 <div id="view" hidden></div>
 ${row('<small>Markdown</small><small id="count"></small>','count')}</div>
 <div class="info"><h2>文章设置</h2>
 <div class="toolset">${btn('history','历史版本','border')+btn('split','实时预览','border')+btn('full','沉浸写作','border')+btn('markdown','导出 MD','border')+btn('plan','定时发布','border')}</div>
 ${edit.page?'':`<label>分类<input name="cat" list="cats" placeholder="选择或新建分类" value="${esc(edit.cat)}" maxlength="80"></label>
 <datalist id="cats">${cats().map(c=>'<option value="'+esc(c)+'">').join('')}</datalist>
 <label>标签<input name="tags" list="tagList" maxlength="500" value="${esc(edit.tags)}" placeholder="用空格或逗号分隔"></label><datalist id="tagList">${tags().map(t=>'<option value="'+esc(t)+'">').join('')}</datalist><div id="chips"></div>
 <label>固定链接<input name="slug" maxlength="96" value="${esc(edit.slug)}" placeholder="留空自动生成"></label>
 ${check('pin','置顶文章',edit.pin)}`}
 </div></div>`
 if(edit.page){
  for(const el of main.querySelectorAll('.editbar button,.info h2'))el.textContent.includes('文章')&&(el.textContent=el.textContent.replace('文章','页面'))
  $('.title').placeholder='页面标题';$('.title').setAttribute('aria-label','页面标题')
  $('.info').insertAdjacentHTML('beforeend','<label>页面路径<input maxlength="96" name="slug" placeholder="如 links" value="'+esc(edit.slug)+'"></label><small>'+(edit.root?'/':'/page/')+'路径名，留空自动生成</small>')
 }else{
  $('.info').insertAdjacentHTML('beforeend','<label>文章头图（可选）<input name="cover" value="'+esc(edit.cover)+'" placeholder="粘贴图片链接或上传"></label><img id="coverPreview" alt="头图预览">'+row(btn('coverUpload','上传头图','border')+btn('coverClear','移除头图')))
  showCover()
 }
 const area=$('#write textarea')
 area.onpaste=pasteImages
 area.ondragover=e=>e.preventDefault()
 area.ondrop=e=>{e.preventDefault();uploadImages(area,[...e.dataTransfer.files].filter(f=>f.type.startsWith('image/'))).catch(report)}
 $('.title').focus()
 for(const el of main.querySelectorAll('[name]'))el.oninput=()=>{edit[el.name]=el.type=='checkbox'?el.checked:el.value;draft()}
 chips();count()
}
function showCover(){
 const img=$('#coverPreview');if(!img)return
 img.hidden=!/^(https:\/\/|\/(?!\/))/i.test(edit.cover||'')
 if(!img.hidden)img.src=edit.cover
 $('[data-a=coverClear]').disabled=!edit.cover
}
function chips(){
 if(!$('#chips'))return
 $('#chips').innerHTML=tagsOf(edit).map((t,i)=>btn('chip:'+i,esc(t)+' ×','','aria-label="移除标签 '+esc(t)+'"')).join('')
}
function count(){$('#count').textContent=edit.body.replace(/\s/g,'').length+' 字 · 约 '+Math.max(1,Math.ceil(edit.body.length/400))+' 分钟'}
let queue=Promise.resolve(),dirty=false,change=0
const draftKey=id=>'mini.offline.'+(id||(tab===12?'page':'new'))
let liveTimer
function draft(){
 try{localStorage.setItem(draftKey(edit.id),JSON.stringify(edit))}catch{notify('本机存储不足，请导出草稿')}
 clearTimeout(liveTimer)
 if($('.split'))liveTimer=setTimeout(async()=>{
  const view=$('#view'),n=change
  try{const html=await preview(edit);if(n===change&&view?.isConnected)view.innerHTML=html}catch{if(view)view.textContent='恢复网络后可预览'}
 },350)
 if($('#coverPreview')?.getAttribute('src')!==edit.cover)showCover();chips();count();dirty=true;change++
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
  const {title,body,cat,tags,slug,pin,page,root,cover,revision}=current
  const data={title,body,cat,tags,slug,pin,page,root,cover,revision,draft:!publish,live:publish}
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
 return `<article><h1>${esc(p.title)}</h1>${p.cover?'<img src="'+esc(p.cover)+'" alt="">':''}<small>${esc(db.author)}　${esc(p.cat)}</small>${html}</article>`
}
let listPage=1,keyword='',mediaFilter=0,logFilter='',logMethod='',logBefore=0
const segment=items=>{
 listPage=Math.min(listPage,Math.max(1,Math.ceil(items.length/10)))
 return items.slice((listPage-1)*10,listPage*10)
}
function table(type,head,rows,total){
 return '<div class="tableWrap"><table class="records '+type+'"><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(cols=>'<tr>'+cols.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(rows.length?'':'<div class="empty">暂无匹配记录</div>')+pager(total,listPage,10,'listPage:')
}
function toolbar(actions,placeholder,fn){
 $('.toolbar').innerHTML='<h1>'+names[tab]+'</h1>'+(placeholder?search(placeholder,keyword):'')+actions
 if(placeholder)$('.search input').oninput=e=>{keyword=e.target.value.trim();listPage=1;fn()}
}
const matches=(...values)=>values.join(' ').toLowerCase().includes(keyword.toLowerCase())
const termPath=()=>'/taxonomy/'+(tab===1?'category':'tag')
function taxonomy(){
 const name=names[tab],groups=db.terms[tab-1]
 toolbar(btn('termNew',icon(8)+'新增'+name,'primary'),'搜索'+name,renderTerms);renderTerms()
}
function renderTerms(){
 const groups=db.terms[tab-1],items=groups.filter(t=>matches(t.name))
 $('section').innerHTML=table('termTable',[names[tab]+'名称','文章数','最近更新的文章','操作'],segment(items).map(t=>{
  const i=groups.indexOf(t)
  return [btn((tab===2?'tag:':'cat:')+i,esc(t.name),'link'),t.count+' 篇',t.id?btn('edit:'+t.id,esc(t.title||'无标题草稿'),'link'):'—',row(btn('termEdit:'+i,'重命名')+btn('termDelete:'+i,'删除'),'actions')]
 }),items.length)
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
const fieldNames={homeProjects:'首页项目摘要（留空同步项目页）',blocked:'评论拦截词（逗号分隔）',filter:'可疑重复字符或大量链接送审',cover:'分享封面地址',icon:'网站图标地址',notFound:'404 页面文字',name:'博客名称',author:'作者',url:'站点根地址',intro:'首页简介',links:'首页链接',about:'关于',projects:'项目',width:'正文宽度',accent:'主题色',moderate:'新评论需要审核',randomAvatar:'默认勾选随机头像',suffix:'页面标题后缀'}
const form=(id,content,t='保存')=>`<form id="${id}">${content}<button class="primary">${t}</button></form>`
const control=(k,v)=>{
 const label=esc(fieldNames[k]||k)
 if(typeof v=='boolean')return check(k,label,v)
 if(['about','projects','homeProjects','intro','links'].includes(k))return `<label>${label} · Markdown<textarea name="${k}" rows="3">${esc(v)}</textarea></label>`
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
  target.innerHTML=row(row(btn('general','站点资料','tab active','aria-pressed="true"')+btn('storage','图片存储','tab','aria-pressed="false"')+btn('mail','邮件通知','tab','aria-pressed="false"'),'tabs'),'tools')+'<div id="mailPanel" hidden></div><div id="storagePanel" hidden></div><div id="sitePanel">'+form('site',['name','author','url','intro','links','homeProjects','cover','icon','notFound'].map(k=>control(k,db[k])).join(''),'保存设置')+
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
 case 'termForm':{
  if(v.original)await patch(termPath(),{name:v.original,next:v.name})
  else await post(termPath(),{name:v.name})
  keyword='';listPage=1;box.close();await refresh();return
 }
 case 'menuForm':{
  const items=db.menu.slice(),index=Number(f.dataset.index)
  const target=v.kind==='url'?{url:v.dest}:v.kind==='cat'?{cat:v.dest}:{post:Number(v.dest)}
  items[index]={...target,name:v.name,visible:!!v.visible}
  await saveMenu(items);box.close();return
 }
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
  if(publish){const isPage=edit.page;if(isPage){page=1;q='';filter=0;show(12)}else reset();notify(isPage?'页面已发布':'文章已发布')}
  else show()
 }finally{main.inert=false;leaving=false}
}
async function click(e){
 if(leaving)return
 const b=e.target.closest('[data-a]')
 const toggle=b&&b===dropAnchor;closeDrop();if(toggle)return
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
  if(!ids.length||!confirm('将选中的 '+ids.length+' 项移至回收站？可恢复为草稿。'))return
  try{for(const id of ids)await remove('/posts/'+id)}
  finally{await refresh()}
  break
 }
 case 'recover':await post('/trash/'+i);await refresh();notify('已恢复为草稿');break
 case 'purge':if(confirm('永久删除这篇文章、相关评论和历史版本？此操作不可撤销。')){await remove('/trash/'+i);await refresh()}break
 case 'testStorage':{const r=await post('/status/storage');notify(r.clean===false?'读写成功，测试对象未能删除':'存储测试通过');break}
 case 'backupNow':b.disabled=true;try{notify('正在生成并校验备份');await post('/backups');await manage(10);notify('备份完成')}finally{b.disabled=false}break
 case 'verify':dialogForm('校验与恢复','verify','<input type="hidden" name="name" value="'+esc(db.archiveFiles[i].name)+'"><label>备份密码<input type="password" name="password" placeholder="留空使用已保存的密码"></label>','开始校验');break
 case 'itemPage':listPage=i;paginateItems();break
 case 'listPage':listPage=i;if(tab===8)renderMedia();else if(tab===13)renderMenu();else if(tab===14)await renderLogs();else renderTerms();break
 case 'logRefresh':listPage=1;logBefore=0;await renderLogs();break
 case 'termNew':case 'termEdit':{
  const name=db.terms[tab-1][i]?.name||''
  dialogForm((name?'重命名':'新增')+names[tab],'termForm','<input type="hidden" name="original" value="'+esc(name)+'">'+field('name',names[tab]+'名称',name),'保存');$('#termForm [name=name]').select();break
 }
 case 'termDelete':{
  const t=db.terms[tab-1][i]
  if(confirm('删除“'+t.name+'”并移除关联？会保留所有文章。')){await api(termPath(),'DELETE',{name:t.name});await refresh()}
  break
 }
 case 'navAdd':case 'navEdit':editMenu(a==='navAdd'?db.menu.length:i);break
 case 'navUp':case 'navDown':await reorder(i,i+(a==='navUp'?-1:1));break
 case 'navDelete':if(confirm('移除这个导航链接？关联内容会保留。'))await saveMenu(db.menu.filter((_,j)=>i!==j));break
 case 'navToggle':await saveMenu(db.menu.map((t,j)=>i===j?{...t,visible:!t.visible}:t));break
 case 'mediaConfig':show(6);await settingsTab('storage');break
 case 'mediaFilter':mediaFilter=i;listPage=1;renderMedia();break
 case 'cancelMedia':renderMedia();break
 case 'copyURL':case 'copyMD':{
  const url=new URL(db.media[i].url,db.url||location.origin).href,value=a==='copyMD'?'![]('+url+')':url
  try{await navigator.clipboard.writeText(value);notify('已复制'+(a==='copyMD'?' Markdown':'图片链接'))}
  catch{modal(['复制图片链接','<textarea readonly>'+esc(value)+'</textarea>']);box.querySelector('textarea').select()}
  break
 }
 case 'imageMore':dropdown(b,btn('copyMD:'+i,'复制 Markdown')+btn('replace:'+i,'替换图片'));break
 case 'addImage':filePicker(imageTypes,async files=>{for(const f of files)await post('/media',f);await manage(8)},true);break
 case 'replace':filePicker(imageTypes,async f=>{const m=db.media[i];if(!confirm('替换本站使用此图的全部文章？云端旧直链不会在站外改变。'))return;const r=await post('/media',f);await post('/media/'+m.id+'/replace',r);await manage(8)});break
 case 'stage':case 'move':case 'clean':{
  const ids=[...main.querySelectorAll('.mediaTable td input:checked')].map(el=>+el.value)
  if(!ids.length)return notify('请先选择图片')
  if(a!=='stage'&&!confirm((a==='clean'?'移除未引用的图片记录和本地文件，保留云端原件':'迁移图片并更新文章链接')+'，共 '+ids.length+' 张？'))return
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
 case 'nav':if(i===12){q=tag=cat='';page=1;filter=0;reverse=false}if([1,2,3,13].includes(i))await load();if(i==0)reset();else show(i);break
 case 'reset':if(tab===12){q='';filter=0;page=1;show()}else reset();break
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
  db.history=list;historyList(1);break
 }
 case 'histPage':historyList(i);break
 case 'compare':compareVersion(db.history.find(v=>v.id===i));break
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
 case 'more':dropdown(b,btn('edit:'+i,p.page?'编辑页面':'编辑文章')+btn('read:'+i,'预览')+(p.live?btn('undo:'+i,'撤回为草稿'):'')+btn('delete:'+i,p.page?'删除页面':'删除文章','danger'));break
 case 'delete':modal([p.page?'删除页面？':'删除文章？','<p>可从回收站恢复为草稿。</p>'+btn('confirm:'+i,'确认删除','danger')]);break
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
 case 'coverUpload':filePicker(imageTypes,async file=>{
  if(uploading)return
  uploading=true;b.disabled=true
  try{const {url}=await post('/media',file);edit.cover=$('[name=cover]').value=url;draft()}finally{uploading=false;b.disabled=false}
 });break
 case 'coverClear':edit.cover=$('[name=cover]').value='';draft();break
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
 if(e.key==='Escape'&&dropAnchor){dropAnchor.focus();closeDrop();return}
 if(box.open||leaving)return
 if(e.key=='/'&&$('.search input')&&e.target.tagName!='INPUT'){e.preventDefault();$('.search input').focus()}
 if(edit&&e.key=='s'&&(e.ctrlKey||e.metaKey)){e.preventDefault();flush().catch(report)}
 if(e.key=='Escape')document.body.classList.remove('open','focus','zen')
}
start().catch(report)



const sizeText=n=>n>=1048576?(n/1048576).toFixed(1)+' MiB':Math.ceil(n/1024)+' KB'
function paginateItems(){
 const rows=[...main.querySelectorAll('section>.item')].filter((_,j)=>tab!==7||j>1)
 if(rows.length<=10)return
 const pageRows=new Set(segment(rows))
 for(const row of rows)row.hidden=!pageRows.has(row)
 $('section>.pages')?.remove()
 $('section').insertAdjacentHTML('beforeend',pager(rows.length,listPage,10,'itemPage:'))
}
async function manage(section){
 const target=$('section')
 target.innerHTML='<p class="muted">加载中…</p>'
 if(section===9){
  const trash=await api('/trash')
  target.innerHTML=trash.map(x=>item('<strong>'+esc(x.title||'无标题')+'</strong><p>'+esc(x.deleted)+'</p>',row(btn('recover:'+x.id,'恢复为草稿','border')+btn('purge:'+x.id,'永久删除')))).join('')||'<p class="empty">回收站为空</p>'
 }else if(section===8){
  const [images,limit,storage]=await Promise.all([api('/media'),api('/settings/image'),api('/settings/storage')])
  if(!target.isConnected)return
  db.media=images
  toolbar(btn('addImage',icon(8)+'上传图片','primary'),'搜索图片、来源或文章',renderMedia)
  const dest=[providers[storage.provider],storage.bucket,storage.prefix].filter(Boolean).join(' / ')
  const limits=[...new Set([100,200,500,1000,0,limit.kb])]
  target.innerHTML=row('<div class="tabs row"></div>'+row(btn('mediaConfig','上传至 '+esc(dest),'destination','title="更改默认存储"')+'<label class="choose">压缩<select id="kb">'+limits.map(k=>'<option value="'+k+'" '+(limit.kb===k?'selected':'')+'>'+(k?k+' KB':'保留原图')+'</option>').join('')+'</select></label>'+density()),'tools mediaTools')+'<div id="mediaRows"></div>'
  $('#kb').onchange=async e=>{const el=e.target;try{await patch('/settings/image',{kb:+el.value});limit.kb=+el.value;notify('压缩设置已保存')}catch(err){el.value=limit.kb;report(err)}}
  renderMedia()
 }else if(section===13){
  const [items,targets]=await Promise.all([api('/navigation'),api('/navigation/targets')])
  if(!target.isConnected)return
  db.menu=items;db.targets=targets;toolbar(btn('navAdd',icon(8)+'添加导航','primary'));renderMenu()
 }else if(section===14){
  toolbar(btn('logRefresh','刷新','border'),'搜索操作、对象或路径',()=>{logBefore=0;delay(()=>renderLogs().catch(report))})
  const selector=(label,items,value)=>'<label class="choose"><select aria-label="'+label+'"><option value="">全部'+label+'</option>'+items.map(k=>'<option '+(k===value?'selected':'')+'>'+k+'</option>').join('')+'</select></label>'
  target.innerHTML=row(selector('来源',['后台','API','前台','系统'],logFilter)+selector('方法',['GET','POST','PATCH','DELETE','HEAD'],logMethod),'tools filters')+'<div id="logs"></div>'
  target.querySelector('.filters').onchange=()=>{const [a,b]=target.querySelectorAll('select');logFilter=a.value;logMethod=b.value;listPage=1;logBefore=0;renderLogs().catch(report)}
  await renderLogs()
 }else if(section===10){
  const c=await api('/backups');db.archiveFiles=c.files
  target.innerHTML=form('policy','<p>加密备份包含文章、历史、评论、本地图片、统计与站点资料。账户和程序升级前请另做完整备份。</p>'+check('daily','每日自动备份',c.daily)+check('cloud','同步到当前图片存储桶',c.cloud)+check('images','同时下载云端图片原件',c.images)+'<div class="pair"><label>本地保留<select name="days"><option value="7">7 天</option><option value="30" '+(c.days===30?'selected':'')+'>30 天</option></select></label><label>备份密码<input type="password" name="password" autocomplete="new-password" minlength="11" placeholder="'+(c.configured?'已保存，留空保留':'至少 11 位，请另存密码')+'"></label></div>','保存策略')+'<div class="toolset controls">'+btn('backupNow','立即备份','border')+'<small>'+esc(c.last?.error||c.last?.date||'尚未生成备份')+'</small></div>'+c.files.map((f,i)=>item('<a href="'+base+'/backups/file?name='+encodeURIComponent(f.name)+'">'+new Date(+f.name.slice(0,13)).toLocaleString()+' ↓</a><p>'+sizeText(f.size)+'</p>',btn('verify:'+i,'校验与恢复','border'))).join('')
 }else if(section===11){
  const s=await api('/status')
  target.innerHTML='<div class="toolset controls">'+btn('nav:11','刷新','border')+btn('testStorage','测试存储读写','border')+btn('log','邮件记录','border')+'</div><div class="metrics">'+Object.entries({'系统版本':s.version,'已运行':Math.floor(s.uptime/60)+' 分钟','进程内存':sizeText(s.rss),'数据库':sizeText(s.db),'核心文件':sizeText(s.app),'今日浏览 / 访客':db.enabled('analytics')?s.pv+' / '+s.uv:'统计未启用','响应体流量':sizeText(s.bytes),'缓存响应占比':(100*s.hits/Math.max(s.requests,1)).toFixed(1)+'%','处理耗时':(s.time/Math.max(s.requests,1)).toFixed(2)+' ms','图片存储':s.provider,'待发送邮件':s.mail.waiting,'上次备份':s.backup?.error||s.backup?.date||'暂无'}).map(([k,v])=>'<div><small>'+k+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div><p class="muted">流量按本次启动后有长度记录的响应体统计，不含协议开销。缓存占比为直接从内存返回的请求比例。</p><h3>定时发布</h3>'+ (s.plans.map(x=>item(esc(x.title)+'<p>'+esc(x.error||new Date(x.due).toLocaleString())+'</p>',btn('edit:'+x.post,'打开'))).join('')||'<p class="muted">暂无发布计划</p>')
 }
 if(target.isConnected&&[9,10,11].includes(section))paginateItems()
}

async function renderLogs(){
 const target=$('#logs'),seq=++generation
 const {items,total}=await api('/logs?'+new URLSearchParams({q:keyword,offset:(listPage-1)*10,source:logFilter,method:logMethod,before:logBefore}))
 if(!target?.isConnected||seq!==generation)return
 logBefore||=items[0]?.id||0
 target.innerHTML=table('logTable',['时间','来源','操作者','操作 / 对象','请求','状态'],items.map(l=>[new Date(l.time).toLocaleString('zh-CN',{hour12:false}),esc(l.source),esc(l.actor||'—'),esc(l.action)+(l.target?'<small>'+esc(l.target)+'</small>':''),esc(l.method+' '+l.path),l.status]),total)
}
function renderMedia(){
 const images=db.media,counts=[images.length,0,0]
 for(const m of images)counts[m.refs.length?1:2]++
 const source=m=>providers[m.provider]||'旧云端配置'
 const items=images.filter(m=>(!mediaFilter||mediaFilter===(m.refs.length?1:2))&&matches(m.file,m.url,m.provider,source(m),...m.refs))
 const area=$('#mediaRows')
 const tabs=()=>$('.tabs').innerHTML=switcher(['全部','已引用','未引用'],counts,mediaFilter,'mediaFilter')
 tabs()
 area.innerHTML=table('mediaTable',[selectBox(0,'全选本页'),'图片','来源','大小 / 尺寸','引用位置','上传时间','操作'],segment(items).map(m=>{
  const i=images.indexOf(m),refs=m.refs.join('、')||'未引用'
  const link='<a class="thumbnail" target="_blank" rel="noopener" href="'+esc(m.url)+'" title="'+esc(m.file)+'"><img src="'+esc(m.url)+'" alt="" loading="lazy"><span>'+esc(m.file.slice(0,10)+'…'+m.file.slice(m.file.lastIndexOf('.')))+'</span></a>'
  return [selectBox(m.id,'选择 '+m.file),link,'<span class="badge">'+esc(source(m))+'</span>',(m.size?sizeText(m.size):'—')+(m.w?'<small>'+m.w+' × '+m.h+'</small>':''),'<span title="'+esc(refs)+'">'+esc(refs)+'</span>',esc(m.added||'—'),row(btn('copyURL:'+i,'复制链接')+btn('imageMore:'+i,'•••','more','aria-label="图片操作"'),'actions')]
 }),items.length)
 const all=area.querySelector('th input'),boxes=[...area.querySelectorAll('td input')];all.disabled=!boxes.length
 area.onchange=e=>{
  if(e.target===all)for(const c of boxes)c.checked=all.checked
  const checked=boxes.filter(c=>c.checked),n=checked.length
  all.checked=n===boxes.length;all.indeterminate=n>0&&!all.checked
  if(!n)return tabs()
  const used=checked.some(c=>images.some(m=>m.id===+c.value&&m.refs.length))
  $('.tabs').innerHTML='已选 '+n+' 张'+btn('cancelMedia','取消')+btn('stage','暂存到本地')+btn('move','迁移到当前存储')+btn('clean','移除所选','border',used?'disabled title="已引用图片不能移除"':'')
 }
}

let dropAnchor
function closeDrop(){
 dropAnchor?.setAttribute('aria-expanded','false');dropAnchor=null;$('.rowMenu')?.remove()
}
function dropdown(anchor,html){
 const popup=document.createElement('div');popup.className='rowMenu';popup.innerHTML=html
 document.body.append(popup);dropAnchor=anchor;anchor.setAttribute('aria-expanded','true')
 const r=anchor.getBoundingClientRect()
 popup.style.right=Math.max(8,innerWidth-r.right)+'px'
 popup.style.top=(r.bottom+popup.offsetHeight+10>innerHeight&&r.top>popup.offsetHeight?r.top-popup.offsetHeight-4:r.bottom+4)+'px'
 popup.querySelector('button').focus({preventScroll:true})
}
window.addEventListener('resize',closeDrop)
window.addEventListener('scroll',closeDrop,true)
document.addEventListener('focusin',e=>{if(dropAnchor&&!e.target.closest('.rowMenu')&&e.target!==dropAnchor)closeDrop()})
function editMenu(i){
 const t=db.menu[i]||{name:'',url:'',visible:true},post=db.targets.find(p=>p.id===t.post)
 const kind=t.post?(post?.page?'page':'post'):t.cat?'cat':'url'
 const options=Object.entries({page:'页面',post:'文章',cat:'分类',url:'站内路径或外部网址'}).map(([k,v])=>'<option value="'+k+'" '+(k===kind?'selected':'')+'>'+v+'</option>').join('')
 dialogForm(t.name?'编辑导航':'添加导航','menuForm',field('name','显示名称',t.name)+'<label>链接类型<select name="kind">'+options+'</select></label><label id="destination"></label>'+check('visible','在导航中显示',t.visible),'保存')
 const f=$('#menuForm'),el=f.elements;f.dataset.index=i
 function choices(){
  const k=el.kind.value,items=k==='cat'?cats().map(c=>[c,c]):db.targets.filter(p=>p.page===(k==='page')).map(p=>[p.id,(p.title||'无标题')+(p.live?'':'（草稿）')+' · '+p.url])
  $('#destination').innerHTML=k==='url'?'链接地址<input required name="dest" placeholder="/writing 或 https://…" value="'+esc(t.url)+'">':'关联内容<select required name="dest"><option value="">请选择</option>'+items.map(([v,n])=>'<option value="'+esc(v)+'" '+(v===(t.post??t.cat)?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select>'
  el.dest.onchange=()=>{if(!el.name.value&&k!=='url')el.name.value=k==='cat'?el.dest.value:db.targets.find(p=>p.id===+el.dest.value)?.title||''}
 }
 el.kind.onchange=choices;choices();el.name.focus()
}
async function saveMenu(items){
 if(db.saving)return
 const data=db;data.saving=true
 try{data.menu=await patch('/navigation',{items});if(tab===13&&data===db){renderMenu();notify('导航已保存')}}finally{data.saving=false}
}
async function reorder(i,j){
 if(i===j||j<0||j>=db.menu.length)return
 const items=db.menu.slice();items.splice(j,0,...items.splice(i,1));await saveMenu(items)
}
function renderMenu(){
 const menu=db.menu
 $('section').innerHTML=table('navTable',['排序','导航名称','链接目标','显示','操作'],segment(menu).map(t=>{
  const i=menu.indexOf(t),p=db.targets.find(x=>x.id===t.post)
  return [row('<span title="拖动排序">⠿</span>'+btn('navUp:'+i,'↑','','aria-label="上移" '+(!i?'disabled':''))+btn('navDown:'+i,'↓','','aria-label="下移" '+(i===menu.length-1?'disabled':'')),'sortNav'),btn('navEdit:'+i,esc(t.name),'link'),esc(t.url||(t.cat?'分类 · '+t.cat:p?p.url+(p.live?'':'（草稿）'):'已移入回收站')),btn('navToggle:'+i,t.visible?'显示':'隐藏',t.visible?'state':'state pending'),row(btn('navEdit:'+i,'编辑')+btn('navDelete:'+i,'删除'),'actions')]
 }),menu.length)
 let from
 main.querySelectorAll('tbody tr').forEach((el,n)=>{
  const i=(listPage-1)*10+n;el.draggable=true
  el.ondragstart=e=>{from=i;e.dataTransfer.setData('text/plain',String(i))}
  el.ondragover=e=>{e.preventDefault();el.classList.add('dragging')};el.ondragleave=()=>el.classList.remove('dragging')
  el.ondrop=e=>{e.preventDefault();el.classList.remove('dragging');if(from!=null)reorder(from,i).catch(report)}
 })
}

function historyList(n){
 const list=db.history
 modal(['历史版本','<div class="history">'+(list.slice((n-1)*10,n*10).map(v=>btn('compare:'+v.id,'<span>'+esc(v.doc.title||'无标题')+'<small>'+new Date(v.rev).toLocaleString()+' · '+v.doc.body.length+' 字</small></span>对比 ›')).join('')||'<p>尚无历史版本。标题或正文变化时保留上一版。</p>')+'</div>'+pager(list.length,n,10,'histPage:')])
}
// Align changed lines, keeping memory bounded for long manuscripts.
function diffLines(a,b){
 let start=0,end=0
 while(start<a.length&&a[start]===b[start])start++
 while(end<Math.min(a.length,b.length)-start&&a[a.length-1-end]===b[b.length-1-end])end++
 const m=a.length-end,n=b.length-end,rows=a.slice(0,start).map((_,i)=>[i,i])
 let i=start,j=start
 if((m-i)*(n-j)<=500000&&m>i&&n>j&&m+n-2*i<15000){
  const d=Array.from({length:m-i+1},()=>new Uint16Array(n-j+1))
  for(let x=m-1;x>=start;x--)for(let y=n-1;y>=start;y--){
   const u=x-start,v=y-start
   d[u][v]=a[x]===b[y]?1+d[u+1][v+1]:Math.max(d[u+1][v],d[u][v+1])
  }
  while(i<m&&j<n){
   if(a[i]===b[j])rows.push([i++,j++])
   else if(d[i+1-start][j-start]>=d[i-start][j+1-start])rows.push([i++,null])
   else rows.push([null,j++])
  }
 }
 while(i<m||j<n)rows.push([i<m?i++:null,j<n?j++:null])
 while(i<a.length)rows.push([i++,j++])
 return rows
}
function compareVersion(v){
 const a=v.doc.body.split('\n'),b=edit.body.split('\n'),lines=diffLines(a,b)
 let plus=0,minus=0
 const cell=(set,index,mark)=>index===null?'<div></div>':'<div><small>'+mark+(index+1)+'</small><span>'+esc(set[index])+'</span></div>'
 const html=lines.map(([i,j])=>{
  const changed=a[i]!==b[j];if(changed){if(i!==null)minus++;if(j!==null)plus++}
  return '<div class="pairLine'+(changed?' changed':'')+'">'+cell(a,i,changed?'− ':'')+cell(b,j,changed?'+ ':'')+'</div>'
 }).join('')
 const title=(label,t)=>'<div><small>'+label+'</small><b>'+esc(t||'无标题')+'</b></div>'
 modal(['版本对比','<div class="comparison"><div class="pairLine captions">'+title(new Date(v.rev).toLocaleString(),v.doc.title)+title('当前编辑',edit.title)+'</div><div class="changes">'+html+'</div></div>'+row(btn('histPage:'+(Math.floor(db.history.indexOf(v)/10)+1),'‹ 历史版本')+'<small>新增 '+plus+' 行　删除 '+minus+' 行</small>'+btn('revert:'+v.id,'恢复为草稿','primary'),'compareFooter')])
 const el=$('.changes .changed');if(el)$('.changes').scrollTop=Math.max(0,el.offsetTop-96)
}
