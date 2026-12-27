import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {zip} from './zip.js'
export {zip}
const release=['app.js','recover.js','backup.js','store.js','admin/index.html','admin/app.js','admin/style.css','themes/cactus/theme.json','themes/cactus/layout.html','themes/cactus/style.css','start.ps1','README.md','examples/notes.js','examples/paper.json','examples/signature.json']
if(import.meta.main){
 const panel=process.argv.includes('--1panel')
 if(panel)release.push('docker-compose.yml','install.sh','1Panel.md')
 const files=await Promise.all(release.map(async file=>{
  let raw=readFileSync(file)
  if(/\.(js|css)$/.test(file)&&!file.startsWith('examples/')){
   const {outputs}=await Bun.build({entrypoints:['./'+file],target:file.includes('/')?'browser':'node',
    external:['bun:sqlite','./store.js'],minify:true})
   if(outputs.length!==1)throw Error('Unexpected output count '+file)
   if(file==='app.js'||outputs[0].size<raw.length)raw=Buffer.from(await outputs[0].arrayBuffer())
  }
  return [file,raw]
 }))
 if(panel)for(const f of files)if(f[0]=='install.sh')f[1]=Buffer.from(f[1].toString().replaceAll('\r',''))
 const total=files.reduce((sum,[,bytes])=>sum+bytes.length,0)
 if(total>100000)console.warn('发行文件超过 100 KB 目标，继续构建：'+total)
 const archive=zip(files)
 mkdirSync('dist',{recursive:true})
 writeFileSync(panel?'dist/MiniBlog-1Panel.zip':'dist/MiniBlog.zip',archive)
 console.log({files:files.length,bytes:total,zip:archive.length})
}
