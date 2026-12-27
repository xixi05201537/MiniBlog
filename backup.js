// Offline backups include the SQLite database and trusted local plugin files.
// Both commands create a new directory and never overwrite an existing site.
import {existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync,renameSync,copyFileSync,realpathSync,lstatSync} from 'node:fs'
import {join,resolve,dirname,basename,relative,isAbsolute} from 'node:path'
import {Database} from 'bun:sqlite'
import {createHash} from 'node:crypto'
const [mode,source,destination]=process.argv.slice(2)
if(!['backup','restore'].includes(mode)||!source||!destination)throw Error('bun backup.js backup|restore 源目录 新目录')
const src=realpathSync(source),dest=join(realpathSync(dirname(resolve(destination))),basename(destination))
const rel=relative(src,dest)
if(existsSync(dest)||(!isAbsolute(rel)&&!rel.startsWith('..'+(process.platform==='win32'?'\\':'/'))))throw Error('请选择源目录之外、不存在的新目录')
const work=dest+'.partial-'+crypto.randomUUID(),manifest='.miniblog-backup.json'
if(!lstatSync(join(src,'blog.sqlite')).isFile())throw Error('数据库缺失')
mkdirSync(work,{mode:0o700})
function copy(dir=''){
 for(const f of readdirSync(join(src,dir),{withFileTypes:true})){
  const key=dir?dir+'/'+f.name:f.name
  if(key===manifest)continue
  if(f.isDirectory()){mkdirSync(join(work,key),{mode:0o700});copy(key)}
  else if(f.isFile())copyFileSync(join(src,key),join(work,key))
  else throw Error('不支持链接或特殊文件 '+key)
 }
}
async function digest(dir=''){
 const result=[]
 for(const f of readdirSync(join(work,dir),{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1)){
  const key=dir?dir+'/'+f.name:f.name
  if(f.isDirectory())result.push(...await digest(key))
  else{
   const hash=createHash('sha256')
   for await(const part of Bun.file(join(work,key)).stream())hash.update(part)
   result.push([key,hash.digest('hex')])
  }
 }
 return result
}
copy()
const files=JSON.stringify(await digest())
if(mode==='restore'&&files!==readFileSync(join(src,manifest),'utf8'))throw Error('文件校验失败，未恢复')
const db=new Database(join(work,'blog.sqlite'),{readonly:true})
if(db.query('PRAGMA integrity_check').get().integrity_check!=='ok'||db.query('PRAGMA foreign_key_check').get())throw Error('SQLite 完整性检查失败')
db.query('SELECT id FROM posts LIMIT 1').get()
db.close()
if(mode==='backup')writeFileSync(join(work,manifest),JSON.stringify(await digest()))
if(existsSync(dest))throw Error('目标已存在')
renameSync(work,dest)
console.log(mode+' OK',dest)
