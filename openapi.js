const s={type:'string'},n={type:'integer'},b={type:'boolean'},any={type:'object'}
const list=items=>({type:'array',items})
const obj=(properties,required=Object.keys(properties))=>({type:'object',properties,required})
const nullable=schema=>({anyOf:[schema,{type:'null'}]})
const json=schema=>({'application/json':{schema}})
const post={slug:s,root:b,cover:s,title:s,body:s,cat:s,tags:s,date:s,page:b,pin:b}
const meta={id:n,live:b,revision:n}
const postKeys=Object.keys(post).filter(k=>!['root','cover'].includes(k))
const full=obj({...post,...meta,copy:nullable(obj(post,postKeys))},[...postKeys,...Object.keys(meta),'copy'])
const {body,...brief}=post
const article=obj({...brief,...meta,modified:b},[...postKeys.filter(k=>k!=='body'),...Object.keys(meta),'modified'])
const reply={text:s,date:s}
const comment=obj({id:n,post:nullable(n),author:s,text:s,date:s,pending:{enum:[0,1]},email:s,avatar:nullable(n),replies:list(obj(reply))},['id','post','author','text','date','pending'])
const smtp={enabled:b,host:s,port:n,secure:b,user:s,from:s,owner:s}
const mail=obj({...smtp,configured:b,waiting:n,status:s})
const settings=obj(Object.fromEntries('name author intro links about projects url theme'.split(' ').map(k=>[k,s])))
const base={settings,posts:list(full),comments:list(comment)}
const snapshot={...base,format:{const:'MiniBlog/1'},media:list(obj({file:s,base64:s}))}
const endpoints=list(obj({path:s,fields:list(s),write:b},['path','fields']))
const pack=obj({id:s,version:s,name:s,settings:any,active:b,description:s,layout:s,css:s,hook:s,text:s,endpoints},['id','name','settings'])
const paged=item=>obj({items:list(item),offset:n,limit:n,total:n,counts:{...list(n),description:'全部、已发布或待审核、草稿或已通过，未加搜索条件'}})
const ok=obj({ok:b}),error=obj({error:obj({message:s,code:n,buckets:list(s)},['message','code'])})
const examples={title:'我的文章',body:'Hello **MiniBlog**',live:true}
const storageFields={provider:{enum:['local','s3','oss','r2','qiniu','upyun']},bucket:s,endpoint:s,region:s,prefix:s,publicUrl:s,virtualHostedStyle:b}
const storage=obj({...storageFields,configured:b})
const archiveFields={daily:b,cloud:b,images:b,days:{enum:[7,30]}}
const backups=obj({...archiveFields,configured:b,last:nullable(any),files:list(obj({name:s,size:n}))})
const navItem=obj({name:s,url:s,cat:s,post:n,visible:b},['name'])
const results={
 'GET /navigation':list(navItem),'PATCH /navigation':list(navItem),
 'GET /navigation/targets':list(obj({id:n,title:s,url:s,live:b,page:b})),
 'GET /logs':obj({offset:n,limit:n,total:n,items:list(obj({id:n,time:n,source:s,method:s,path:s,actor:s,action:s,target:s,status:n}))}),
 'GET /status':any,'GET /media':list(obj({id:n,file:s,url:s,provider:s,mime:s,size:nullable(n),w:nullable(n),h:nullable(n),refs:list(s)})),
 'GET /backups':backups,'PATCH /backups':backups,'POST /backups':obj({ok:b,name:s}),'POST /backups/restore':obj({posts:n,comments:n,images:n}),
 'GET /trash':list(obj({id:n,title:s,deleted:s})),'POST /trash/{id}':full,'GET /schedule':list(obj({post:n,due:n,error:nullable(s)})),
 'GET /settings/image':obj({kb:n}),'GET /mail/log':list(any),'GET /posts/{id}/versions':list(obj({id:n,rev:n,doc:any})),'POST /posts/{id}/versions/restore':full,
 ...Object.fromEntries(['replace','stage','move'].map(op=>['POST /media/{id}/'+op,obj({url:s})])),
 'GET /settings/mail':mail,'PATCH /settings/mail':mail,'POST /settings/mail/test':ok,
 'POST /plugins/comments/{id}/reply':obj({...reply,queued:b}),
 'GET /settings/storage':storage,'PATCH /settings/storage':storage,
 'GET /openapi.json':any,'GET /auth/me':obj({setup:b,authenticated:b}),'POST /auth/login':obj({authenticated:b,expires:n}),
 'GET /tokens':list(obj({id:n,name:s,expires:n})),'POST /tokens':obj({id:n,token:s,expires:n}),
 'GET /settings':settings,'PATCH /settings':settings,'GET /posts':paged({oneOf:[full,article]}),
 'GET /taxonomy':list(list(obj({name:s,id:nullable(n),title:s,count:n}))),
 'POST /posts':full,'GET /posts/{id}':full,'PATCH /posts/{id}':full,
 'POST /preview':obj({html:s}),'GET /export':obj(base),'POST /import':obj({ids:list(n)}),
 'GET /snapshot':obj(snapshot),'POST /media':obj({url:s}),
 'GET /plugins/comments':{oneOf:[list(comment),paged(obj({...comment.properties,title:nullable(s)}))]},
 'POST /plugins/comments':obj({id:n,pending:b}),
 'GET /plugins/analytics':obj({daily:list(obj({day:s,pv:n,uv:n})),top:list(obj({path:s,pv:n}))}),
 'GET /plugins/{id}':pack,'PATCH /plugins/{id}':pack
}
for(const kind of ['themes','extensions']){
 results['GET /'+kind]=list(pack)
 results['GET /'+kind+'/{id}']=results['POST /'+kind]=results['PATCH /'+kind+'/{id}/settings']=pack
 results['GET /'+kind+'/{id}/settings']=any
}
const mandatory={
 '/posts/{id}/versions/restore':['version','revision'],'/media/cleanup':['ids'],'/media/{id}/replace':['url'],'/backups/restore':['name'],'/posts/{id}/schedule':['due'],'/settings/image':['kb'],
 '/auth/setup':['password'],'/auth/login':['password'],'/auth/password':['current','password'],
 '/tokens':['name'],'/preview':['body'],'/plugins/comments':['post','author','text'],
 '/plugins/comments/{id}':['pending'],'/plugins/comments/{id}/reply':['text'],'/import':['posts'],'/themes':['id','name'],'/extensions':['id','name']
}
const errors={400:'参数错误',401:'缺少登录凭证或已过期',403:'请求来源或权限错误',404:'资源不存在或插件停用',409:'版本或数据冲突',413:'请求过大',415:'请求类型不支持',429:'请求过于频繁',500:'服务器错误',502:'外部服务连接或请求失败'}
const query=(name,schema)=>({name,in:'query',schema})
export function describe(doc,method,url,fields){
 const key=method+' '+url
 const responses=doc.responses
 for(const [code,description] of Object.entries(errors))responses[code]={description,content:json(error)}
 responses.default.content=json(error)
 const success=responses[200]
 const mime=url.endsWith('/hit')?'image/gif':url.includes('{id}/preview')?'text/html':''
 success.content=mime?{[mime]:{schema:mime=='image/gif'?{type:'string',format:'binary'}:s}}:json(results[key]||(/^\/plugins\/[a-z0-9_-]+\//.test(url)&&!url.includes('{id}')?{}:ok))
 if(key==='GET /posts')doc.parameters.push(query('page',{enum:['0','1'],description:'0 文章，1 独立页面'}))
 if(url==='/taxonomy/{id}')doc.parameters[0].schema={enum:['category','tag']}
 if(url==='/logs')doc.parameters.push(query('q',s),query('source',s),query('method',s),query('before',n),query('offset',n))
 if(key=='GET /posts'||key=='GET /plugins/comments'){
  const posts=url=='/posts'
  doc.parameters.push(query('q',s),query('offset',{...n,minimum:0,default:0}),query('limit',{...n,minimum:1,maximum:500,default:100}),query('order',{enum:['asc','desc']}),query(posts?'live':'pending',{enum:['0','1']}))
  if(posts)doc.parameters.push(query('cat',s),query('tag',s),query('view',{enum:['summary','full']}))
  else doc.description='传入任意分页参数返回分页对象。兼容旧客户端，无参数返回数组。'
 }
 if(url.endsWith('/hit'))doc.parameters.push({...query('path',s),required:true})
 if(url==='/backups/file'||url==='/markdown.zip'){
  success.content={[url.endsWith('zip')?'application/zip':'application/octet-stream']:{schema:{type:'string',format:'binary'}}}
  if(url==='/backups/file')doc.parameters.push({...query('name',s),required:true})
 }
 if(!fields)return
 const props=Object.fromEntries(fields.trim().split(' ').filter(Boolean).map(k=>[k,['draft','live','page','root','pin','pending'].includes(k)?b:['days','revision','post'].includes(k)?n:s]))
 for(const k of ['version','due','kb'])if(k in props)props[k]=n
 if(url==='/media/cleanup')props.ids=list(n)
 if(url==='/backups')Object.assign(props,archiveFields)
 if(url.startsWith('/backups')&&props.password)props.password={...s,writeOnly:true}
 if(url==='/backups/restore')doc.description='仅传 name 校验。传 confirm=RESTORE 时先生成安全副本，再事务恢复。'
 if(url=='/settings/mail'){
  Object.assign(props,smtp,{password:{...s,writeOnly:true}})
  doc.description='secure=true 使用 TLS，false 使用 STARTTLS。留空 password 保留授权码，更换连接参数须重填。owner 为站长收件邮箱。'
 }
 if(url=='/plugins/comments'){
  props.randomAvatar={...b,default:true,description:'默认随机生成头像'}
  props.subscribe={...b,default:true,description:'默认订阅评论回复邮件通知'}
  doc.description='email 选填，仅用于站长回复通知。默认随机生成头像并启用回复邮件通知，API 可显式传 false 关闭对应行为。'
 }
 if(url=='/settings/storage'){
  Object.assign(props,storageFields,{accessKeyId:{...s,writeOnly:true},secretAccessKey:{...s,writeOnly:true}})
  doc.description='首次启用或更换上传目标须同时提供两项密钥。local 清除云配置。S3/R2 可直接粘贴桶端点或服务端点，未识别桶时自动查询。409 中 buckets 表示需选择桶，空数组表示需填写桶名。七牛云 qiniu 的 endpoint 填 S3 空间域名。又拍云 upyun 的 bucket 填服务名，accessKeyId 和 secretAccessKey 分别传操作员名称和密码。publicUrl 留空使用本站代理。'
 }
 if(url==='/navigation')props.items=list(navItem)
 if(props.root)props.root={...b,description:'与 page=true 一起使用，发布到 /slug'}
 if(url==='/backups')props.password={...s,writeOnly:true,description:'至少 11 位，留空保留'}
 if(props.tags)props.tags={oneOf:[s,list(s)]}
 if(props.description)Object.assign(props,{settings:any,version:s,hook:s,text:s,url:s,layout:s,css:s,endpoints})
 if(url=='/import')props.posts={...list(obj({...post,live:b,copy:nullable(obj(post,[]))},[])),maxItems:500}
 if(url=='/restore')Object.assign(props,snapshot,{confirm:{const:'REPLACE'}})
 const required=['/navigation','/taxonomy/{id}'].includes(url)?Object.keys(props):url=='/restore'?Object.keys(props):mandatory[url]||[]
 const schema=obj(props,required)
 if(props.live)schema.allOf=[{if:{properties:{live:{const:true}},required:['live']},then:url=='/posts'?{required:['title','body']}:{} }]
 doc.requestBody={required:!!required.length,content:json(schema)}
 if(key==='POST /posts'){
  doc.requestBody.content['application/json'].example=examples
  success.content['application/json'].example={...examples,id:1,revision:123,slug:'hello',tags:'',cat:'',page:false,pin:false,copy:null,date:'2026-01-01'}
 }
 if(key==='POST /plugins/comments'){
  doc.requestBody.content['application/x-www-form-urlencoded']={schema:{...schema,properties:{...props,post:s,randomAvatar:{enum:['on']},subscribe:{enum:['on']}}}}
  responses[303]={description:'表单成功后跳转回文章'}
 }
}
export function document(spec,entries){
 const paths={...spec.paths}
 for(const entry of entries){
  const path=paths[entry.url]={}
  for(const method of entry.write?['get','patch']:['get']){
   const doc=path[method]={summary:entry.name,parameters:[],security:[{bearer:[]},{cookie:[]}],responses:{200:{description:'成功'},default:{description:'错误'}}}
   describe(doc,method.toUpperCase(),entry.url)
   doc.responses[200].content=json(obj(entry.fields))
   if(method==='patch')doc.requestBody={required:true,content:json({...obj(entry.fields,[]),additionalProperties:false})}
  }
 }
 return {...spec,paths}
}

