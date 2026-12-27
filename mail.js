import net from 'node:net'
import tls from 'node:tls'
import {db,one,run,get,set,str,fail,email,settings,getPost} from './store.js'
import {path} from './render.js'
const defaults={ownerTemplate:'{site} · {title}\n\n{comment}\n\n{link}',replyTemplate:'{site} · {title}\n\n{comment}\n\n{link}',enabled:false,host:'',port:465,from:'',owner:'',user:'',password:'',secure:true}
const read=()=>({...defaults,...get('smtp')})
db.exec('CREATE TABLE IF NOT EXISTS mailLog(id INTEGER PRIMARY KEY AUTOINCREMENT,c INTEGER REFERENCES comments(id) ON DELETE CASCADE,r INTEGER,time INTEGER,result TEXT,failed INTEGER)')
function record(job,result,failed){
 if(one('SELECT id FROM comments WHERE id=?',job.c))run('INSERT INTO mailLog(c,r,time,result,failed) VALUES(?,?,?,?,?)',job.c,job.r,Date.now(),result,+failed)
 run('DELETE FROM mailLog WHERE id NOT IN (SELECT id FROM mailLog ORDER BY id DESC LIMIT 100)')
}
db.exec('CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY AUTOINCREMENT,c INTEGER REFERENCES comments(id) ON DELETE CASCADE,r INTEGER,tries INTEGER DEFAULT 0,due INTEGER DEFAULT 0)')
export function mailSettings(){
 const {password,...visible}=read()
 return {...visible,configured:!!password,waiting:one('SELECT count(*) n FROM outbox').n,status:get('mailStatus')||''}
}
export function saveMail(data){
 const old=read(),c={...old}
 for(const [key,value] of Object.entries(data)){
  if(!Object.hasOwn(defaults,key)||typeof value!==typeof defaults[key])fail('邮件选项无效')
  if(key==='password'){if(value)c.password=str(value,512,true)}
  else c[key]=typeof value==='string'?str(value,key.endsWith('Template')?3000:254).trim():value
 }
 c.from=email(c.from);c.owner=email(c.owner)||c.from;c.user=c.user||c.from
 if(!Number.isInteger(c.port)||c.port<1||c.port>65535||c.host&&!/^[a-z0-9][a-z0-9.-]*$/i.test(c.host))fail('请检查 SMTP 主机和端口')
 if(c.enabled&&(!c.host||!c.from||!c.password))fail('请填写 SMTP 主机、发件邮箱和授权码')
 if(!data.password&&old.password&&['host','port','user','secure'].some(k=>old[k]!==c[k]))fail('更换 SMTP 服务器或账号时请重新填写授权码')
 db.transaction(()=>{set('smtp',c);set('mailStatus','');if(!c.enabled)run('DELETE FROM outbox')})()
 return mailSettings()
}
const b64=s=>Buffer.from(s).toString('base64')
const crlf='\r\n'
async function send(c,to,title,body){
 const {host,port}=c,opts={host,port,servername:net.isIP(host)?undefined:host,rejectUnauthorized:true,minVersion:'TLSv1.2'}
 let socket,buf='',waiting,closed=false
 const timeout=setTimeout(()=>socket?.destroy(new Error('timeout')),20000)
 function parse(){
  if(!waiting)return
  const end=/^([0-9]{3}) [^\n]*\n/m.exec(buf)
  if(!end){if(buf.length>32768)socket.destroy();return}
  const {codes,resolve,reject}=waiting;waiting=null
  const n=end.index+end[0].length,text=buf.slice(0,n);buf=buf.slice(n)
  if(codes.includes(+end[1]))resolve(text)
  else reject(Error('SMTP '+end[1]))
 }
 function disconnect(){closed=true;waiting?.reject(Error('connection'))}
 function data(chunk){buf+=chunk.toString();parse()}
 function watch(s){socket=s;s.on('data',data).on('error',disconnect).on('close',disconnect)}
 function command(line,...codes){
  return new Promise((resolve,reject)=>{
   if(closed)return reject(Error('connection'))
   waiting={resolve,reject,codes}
   if(line)socket.write(line+crlf)
   parse()
  })
 }
 try{
  watch(c.secure?tls.connect(opts):net.connect({host,port}))
  await command(null,220)
  let caps=await command('EHLO miniblog.local',250)
  if(!c.secure){
   if(!/STARTTLS/i.test(caps))throw Error('STARTTLS')
   await command('STARTTLS',220)
   socket.off('data',data).off('close',disconnect);buf=''
   watch(tls.connect({...opts,socket}))
   caps=await command('EHLO miniblog.local',250)
  }
  if(/AUTH[^\n]*LOGIN/i.test(caps)){
   await command('AUTH LOGIN',334);await command(b64(c.user),334);await command(b64(c.password),235)
  }else await command('AUTH PLAIN '+b64('\0'+c.user+'\0'+c.password),235)
  await command('MAIL FROM:<'+c.from+'>',250)
  await command('RCPT TO:<'+to+'>',250,251)
  await command('DATA',354)
  const subject=Array.from(title.replace(/[\r\n]/g,' ')).slice(0,120).join('').match(/.{1,14}/gu).map(t=>'=?UTF-8?B?'+b64(t)+'?=').join(crlf+' ')
  await command(['From: <'+c.from+'>','To: <'+to+'>','Date: '+new Date().toUTCString(),'Message-ID: <'+crypto.randomUUID()+'@'+c.from.split('@')[1]+'>','Subject: '+subject,'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',b64(body).match(/.{1,76}/g).join(crlf),'.'].join(crlf),250)
  socket.end('QUIT'+crlf)
 }finally{clearTimeout(timeout);socket?.destroy()}
}
function reason(e){return /^SMTP [0-9]{3}$/.test(e.message)?e.message+'，请检查账号、授权码及发信权限':'连接失败，请检查主机、端口、加密方式和证书'}
export async function testMail(){
 const cfg=read()
 if(!cfg.enabled)fail('请先保存并启用邮件通知')
 try{await send(cfg,cfg.owner,'MiniBlog 邮件测试','邮件服务已连接。来自 '+settings().name)}catch(e){fail(reason(e),502)}
 return {ok:true}
}
export function enqueue(id,reply=-1){
 if(!read().enabled)return false
 run('INSERT INTO outbox(c,r) VALUES(?,?)',id,reply)
 setImmediate(deliver)
 return true
}
let running=false
async function deliver(){
 if(running)return
 const cfg=read(),job=one('SELECT * FROM outbox WHERE due<=? ORDER BY id LIMIT 1',Date.now())
 if(!cfg.enabled||!job)return
 running=true
 try{
  const c=one('SELECT * FROM comments WHERE id=?',job.c),post=c&&getPost(c.post),reply=job.r>=0
  const active=one("SELECT active FROM packs WHERE kind='extensions' AND id='comments'")?.active
  if(post?.live&&active&&(!reply||!c.pending&&c.email)){
   const n=Math.floor(one('SELECT count(*) n FROM comments WHERE post=? AND pending=0 AND id>?',c.post,c.id).n/20)
   const site=settings(),link=site.url.replace(/\/+$/,'')+path(post)+(n?'/comments/'+n:'')+'#comment-'+c.id
   const text=reply?'站长回复了你的评论：\n'+JSON.parse(c.replies)[job.r].text+'\n\n你的评论：\n'+c.text:c.author+' 留言：\n'+c.text+(c.pending?'\n\n待审核':'')
   const fields={site:site.name,title:post.title,link,comment:text}
   const template=reply?cfg.replyTemplate:cfg.ownerTemplate
   await send(cfg,reply?c.email:cfg.owner,(reply?'你的评论有新回复':'收到新评论')+' · '+post.title,(template||defaults[reply?'replyTemplate':'ownerTemplate']).replace(/\{(site|title|link|comment)\}/g,(_,k)=>fields[k]))
   record(job,'已发送',false)
   set('mailStatus','上次通知已提交至邮件服务器')
  }
  run('DELETE FROM outbox WHERE id=?',job.id)
 }catch(e){
  const retry=job.tries<2
  record(job,reason(e)+(retry?'，等待自动重试':''),!retry)
  set('mailStatus',reason(e)+(retry?'，稍后重试':'，已停止重试'))
  if(retry)run('UPDATE outbox SET tries=tries+1,due=? WHERE id=?',Date.now()+(job.tries?300000:30000),job.id)
  else run('DELETE FROM outbox WHERE id=?',job.id)
 }finally{running=false;setImmediate(deliver)}
}
setInterval(deliver,15000).unref()


export async function alertOwner(subject,body){const cfg=read();if(cfg.enabled)await send(cfg,cfg.owner,subject,body)}
