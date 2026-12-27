// 우리 화면(127.0.0.1)이 부탁한 정해진 일만 한다. 다른 페이지와 다른 확장의 말은 manifest의 externally_connectable에서 막힌다.
// 크롬은 이 파일을 기억해 두고 쓴다. 고치면 이 수와 web/js/hands.js의 수를 함께 올린다. 다르면 앱이 새로 읽게 한다.
const VERSION=3
const PAGE=chrome.runtime.getManifest().externally_connectable.matches[0],APP=PAGE.slice(0,-2)
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const home='https://www.youtube.com/',SIGNED=home+'?beam=login'
const places={
 home:()=>home,search:()=>APP+'/search.html',
 results:({text})=>home+'results?search_query='+encodeURIComponent(String(text).slice(0,100)),
 watch:({id,time})=>/^[\w-]{11}$/.test(id)?home+'watch?v='+id+(time>0?'&t='+Math.floor(time)+'s':''):home
}
const front=async id=>{
 const w=await chrome.windows.get(id)
 await chrome.windows.update(id,w.state==='minimized'?{state:'normal',focused:true}:{focused:true})
}
const picks=new Map()
const does={
 async ping(){return {version:VERSION}},
 async reload(){setTimeout(()=>chrome.runtime.reload(),50);return {ok:true}},
 async open(){ // 제목으로 이 창을 집어 받으므로 우리 페이지부터 연다
  const w=await chrome.windows.create({url:APP+'/tube.html',type:'popup',focused:false,width:1280,height:800})
  const tab=w.tabs[0].id
  for(let i=0;i<50&&(await chrome.tabs.get(tab)).title!=='beamcontrol-youtube';i++)await wait(60)
  return {tab}
 },
 async gameBack(m,sender){
  const id=picks.get(sender.tab.id)
  if(id!==undefined){chrome.desktopCapture.cancelChooseDesktopMedia(id);picks.delete(sender.tab.id)}
  await front(sender.tab.windowId)
  return true
 },
 async game(m,sender){
  const tab=sender.tab
  return new Promise(resolve=>{
   const id=chrome.desktopCapture.chooseDesktopMedia(['window'],tab,stream=>{
    picks.delete(tab.id)
    resolve({stream})
   })
   picks.set(tab.id,id)
  })
 },
 async pick(m,sender){
  await front(sender.tab.windowId)
  return {stream:await new Promise(r=>chrome.desktopCapture.chooseDesktopMedia(['tab'],sender.tab,r))}
 },
 // 로그인은 벽에 비추지 않는 새 창에서 사람이 직접 한다. 이 확장은 구글 로그인 화면에 권한이 없어 볼 수도 없다.
 async login(){
  const next=home+'signin?action_handle_signin=true&app=desktop&next='+encodeURIComponent('/?beam=login')
  await chrome.windows.create({url:'https://accounts.google.com/ServiceLogin?service=youtube&continue='+encodeURIComponent(next),type:'popup',focused:true,width:560,height:760})
  return {ok:true}
 },
 async close({tab}){await chrome.tabs.remove(tab);return {ok:true}},
 async go({tab,to}){
  const url=places[to.at](to),at=Date.now()
  await chrome.tabs.update(tab,{url})
  // 앞 화면이 단추를 받지 않게 새 화면으로 바뀐 다음에 돌아간다
  const there=async()=>url.startsWith(APP)?(await chrome.tabs.get(tab)).url===url:await chrome.tabs.sendMessage(tab,{born:true},{frameId:0}).catch(()=>0)>=at-50
  for(let i=0;i<100&&!await there();i++)await wait(50)
  return {ok:true}
 },
 async again({tab}){await chrome.tabs.reload(tab);return {ok:true}},
 async steer({tab,key,saved,entry},sender){
  const t=await chrome.tabs.get(tab).catch(()=>null)
  if(!t)return {view:'offline'}
  const url=t.url||''
  if(url.startsWith(APP))return {view:'loading'}
  if(!url&&t.status==='complete'){await chrome.tabs.update(tab,{url:home});return {view:'loading',message:'유튜브 밖의 화면이라 돌아왔어요.'}} // 권한 없는 곳은 주소가 안 보인다
  if(!/^https:\/\/(www|consent)\.youtube\.com\//.test(url)&&t.status==='complete'){
   if(key&&key!=='back')await front(t.windowId)
   return {view:'ask',message:'노트북에서 유튜브 창을 확인해 주세요.'}
  }
  const s=await chrome.tabs.sendMessage(tab,{key,saved,entry},{frameId:0}).catch(()=>null)
  if(!s)return {view:t.status==='complete'?'lost':'loading'}
  if(s.manual)await front(t.windowId)
  if(s.done)await front(sender.tab.windowId)
  return s
 },
 // 비추기 창을 프로젝터로 옮겨 가득 채운다. 조이스틱만으로도 된다.
 async beam(m,sender){
  const to=(await chrome.system.display.getInfo()).find(d=>!d.isPrimary)?.bounds
  const [t]=await chrome.tabs.query({url:APP+'/beam.html'})
  if(!to||!t)return {ok:false}
  const put=o=>chrome.windows.update(t.windowId,o)
  await put({state:'normal'});await wait(150)
  await put({left:to.left,top:to.top,width:to.width,height:to.height});await wait(100)
  await put({state:'fullscreen'})
  await front(sender.tab.windowId)
  return {ok:true}
 }
}
chrome.runtime.onMessageExternal.addListener((m,sender,reply)=>{
 if(sender.origin!==APP||!sender.tab||sender.frameId||!Object.hasOwn(does,m?.do))return
 does[m.do](m,sender).then(reply,e=>reply({error:String(e)}))
 return true
})
// 비추기 창은 조이스틱으로도 열린다. 우리 주소에만 허락한다.
chrome.contentSettings.popups.set({primaryPattern:PAGE,setting:'allow'})
chrome.runtime.onInstalled.addListener(async()=>{ // 넣자마자 안내하던 화면으로 돌아간다
 const [t]=await chrome.tabs.query({url:APP+'/setup.html'})
 if(t)await chrome.tabs.update(t.id,{active:true})
})
// 열기.cmd를 한 번 더 누르면 새로 열지 않고 있던 화면을 앞으로 가져온다.
chrome.tabs.onUpdated.addListener(async(id,change,tab)=>{
 if(change.url?.startsWith(SIGNED)){ // 로그인을 마쳤다. 그 창을 닫고 보던 유튜브를 새로 연다
  for(const t of await chrome.tabs.query({url:home+'*'}))await (t.id===id?chrome.tabs.remove(id):chrome.tabs.reload(t.id))
  const [app]=await chrome.tabs.query({url:APP+'/index.html*'})
  if(app)await front(app.windowId)
  return
 }
 if(change.status!=='complete'||!tab.url?.startsWith(APP+'/index.html'))return
 const old=(await chrome.tabs.query({url:APP+'/index.html*'})).find(t=>t.id!==id&&t.id<id)
 if(!old)return
 await chrome.tabs.update(old.id,{active:true});await front(old.windowId)
 await chrome.tabs.remove(id)
})
