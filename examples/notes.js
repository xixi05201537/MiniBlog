// Copy this trusted example into data/plugins/notes.js, restart and enable it.
export const manifest={name:'阅读提示',settings:{notice:'感谢阅读'}}
export default function(api){
 api.on('render.content',()=>'<p>'+Bun.escapeHTML(api.settings().notice)+'</p>')
 api.get('/message',()=>({message:api.store.get('message')}))
 api.post('/message',({body})=>{
  api.store.set('message',String(body.message||'').slice(0,1000))
  return {ok:true}
 },{fields:'message',summary:'保存管理员备注'})
}
