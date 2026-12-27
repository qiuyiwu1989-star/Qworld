import {el,wrap,row,title,p,note,btn,primary,link,external,select,field,tag,time} from '../interface/dom.js'
const places={reading:'问津岛',makers:'工匠岛',memories:'拾光岛'}
export async function visitor(c,a){
 const state=await c.request('visit')
 a.place??='reading'
 async function begin(){
  const info=await c.post('visit',{action:'begin',place:a.place})
  if(!c.visible()){await c.post('visit',{action:'revoke',id:info.id});return}
  a.id=info.id;a.url=info.url;c.repaint()
 }
 const stop=async()=>{
  await c.post('visit',{action:'revoke',id:state.id})
  a.id=a.url='';c.repaint()
 }
 c.render('只看风景 · 参观窗口',
 p('在本机单独打开一座岛。访客能散步、换昼夜、点景点看介绍。不会载入你的委托、外援、记忆或任何成员档案。'),
 state.open?wrap('tinted',row(tag(places[state.place]),tag(state.entered?'已进入':'等候进入')),p('最晚至 '+time(state.expires)),
  !state.entered&&a.id===state.id&&a.url?external('打开一次性参观窗口',a.url):note(state.entered?'刷新参观窗口会结束本次体验。':'一次性入口未保存在本页。可先结束这次，再创建新的窗口。'),
  row(btn('立即结束参观',stop,'danger'),link('刷新状态',c.repaint))):
 wrap('tinted',field('想展示哪座岛？',select(Object.entries(places),a.place,v=>a.place=v)),primary('创建 15 分钟参观入口',begin)),
 title('只共享新开的参观窗口'),note('入口限同一台电脑使用一次，有效期从创建时开始。请勿共享整个桌面或交出电脑，原来的私人手帐和其他标签仍能打开。'),
 note('你可以随时结束。参观窗口会在下一次连接检查时退场。已经被看到或拍摄的画面无法收回。'))
}
