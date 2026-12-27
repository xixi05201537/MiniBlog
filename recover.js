// Offline only. Never overwrite an existing database.
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {createDecipheriv,scryptSync} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {Database} from 'bun:sqlite'
const [file,target]=process.argv.slice(2),password=process.env.ARCHIVE_PASSWORD
if(!file||!target||existsSync(target)||!password)throw Error('请设置 ARCHIVE_PASSWORD，运行 bun recover.js 备份文件 全新目录')
const bytes=readFileSync(file),cipher=createDecipheriv('aes-256-gcm',scryptSync(password,bytes.subarray(0,16),32),bytes.subarray(16,28))
cipher.setAAD(Buffer.from('archive'));cipher.setAuthTag(bytes.subarray(28,44))
const data=JSON.parse(gunzipSync(Buffer.concat([cipher.update(bytes.subarray(44)),cipher.final()])))
if(data.format!=='MiniBlog/2'||!data.database)throw Error('没有数据库副本')
mkdirSync(target,{mode:0o700})
const path=target+'/blog.sqlite'
writeFileSync(path,Buffer.from(data.database,'base64'),{flag:'wx',mode:0o600})
const db=new Database(path)
if(db.query('PRAGMA integrity_check').get().integrity_check!=='ok'||db.query('PRAGMA foreign_key_check').get())throw Error('数据库校验未通过')
db.exec('DELETE FROM auth; DELETE FROM outbox;')
for(const m of data.copies){
 db.query('INSERT OR IGNORE INTO media VALUES(?,?,?)').run(m.file,m.mime,Buffer.from(m.bytes,'base64'))
 if(m.url.startsWith('/media/cloud/'))db.query('INSERT OR IGNORE INTO aliases VALUES(?,?)').run(m.url,'/media/'+m.file)
}
db.close()
console.log('数据库已恢复并校验。请恢复原 .vault 或 BLOG_KEY 及本地插件后再启动。')
