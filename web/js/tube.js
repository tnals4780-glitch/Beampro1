import {hands} from './hands.js'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
export function createTube({onState}){
 let stream,timer,typing,tab,board,active=false,queue=Promise.resolve(),waiting=0,last='',state={view:'offline',title:'',playing:false,message:''}
 // lists: 지나온 목록들, item: 고른 영상, entry: 영상을 열기 전 목록의 자리, from: 검색을 열기 전에 보던 곳
 let lists=[],item,entry,from,opening=0,turn=0,searching=false,lost=0,moreUntil=0,endUntil=0
 function update(next){
  if(!next?.view)return
  if(next.view==='search'&&!typing){
   typing=document.createElement('input')
   typing.maxLength=100;typing.autocomplete='off'
   typing.style='position:fixed;top:0;left:0;width:1px;height:1px;opacity:0'
   typing.oninput=()=>board.postMessage({text:typing.value})
   typing.onkeydown=e=>{
    e.stopPropagation()
    if(e.isComposing)return
    if(e.key==='Enter'&&typing.value.trim())search(typing.value)
    if(e.key==='Escape')input('back')
   }
   document.body.append(typing);typing.focus({preventScroll:true})
  }else if(next.view!=='search'){typing?.remove();typing=null}
  if(typing&&document.activeElement===document.body)typing.focus({preventScroll:true}) // 메뉴를 열었다 닫아도 이어서 친다
  state={view:next.view,title:next.title||'',playing:!!next.playing,ended:!!next.ended,message:next.message||'',signed:next.signed??state.signed}
  const s=JSON.stringify(state)
  if(s!==last){last=s;onState(state)}
 }
 const login=()=>hands('login')
 const go=to=>hands('go',{tab,to})
 const steer=async key=>await hands('steer',{tab,key,saved:item?.id,entry})||{view:'offline',message:'유튜브 리모컨이 꺼졌어요. 다시 켜 주세요.'}
 async function show(to){
  lists.push({to});item=entry=null;searching=false
  await go(to)
 }
 async function control(key='',again){
  if(key&&key!=='down')moreUntil=endUntil=0
  if(key==='down'&&again&&endUntil>Date.now())return {view:'list',message:'더 없어요'}
  if(searching){
   if(key==='back'){searching=false;await go(from);return {view:'loading'}}
   if(key)board.postMessage({key,again})
   return (await steer('')).view==='offline'?{view:'offline'}:{view:'search'}
  }
  if(key==='search'){
   const s=await steer('');from=s.view==='watch'?{at:'watch',id:new URL(s.url).searchParams.get('v'),time:s.time}:lists.at(-1).to
   searching=true;await go({at:'search'});return {view:'search'}
  }
  if(key==='back'){
   let s=await steer('back')
   if(s.view&&!['lost','loading','ask'].includes(s.view))return s
   if(s.leave&&!s.list){item=lists.at(-1).item;await go(lists.at(-1).to);return {view:'loading'}}
   lists.pop()
   if(!lists.length)return {view:'offline'}
   entry=null;item=lists.at(-1).item;await go(lists.at(-1).to)
   return {view:'loading'}
  }
  if(!navigator.onLine){lost=Date.now();return {view:'lost',message:'인터넷이 끊겼어요'}}
  const expired=moreUntil&&Date.now()>=moreUntil
  const move=expired?'':moreUntil?'down':key
  let s=await steer(move)
  // 끊겼다가 이어지면 다시 연다. 이어진 것처럼 보여도 안 되면 3초마다 해 본다.
  if(s.view==='lost'){
   if(!lost)lost=Date.now()
   else if(Date.now()-lost>3000){lost=Date.now();await hands('again',{tab})}
   return {view:'lost',message:'인터넷이 끊겼어요'}
  }
  if(s.view!=='loading')lost=0
  // 다음 묶음이 아직 없으면 상태를 볼 때 이어서 내려간다. 다른 단추를 누르면 그만둔다.
  if(s.more){
   if(!moreUntil)moreUntil=Date.now()+8000
   item={...item,id:s.selected}
   return {view:'loading',message:'다음 영상을 찾고 있어요.'}
  }
  if(expired||s.end)endUntil=Date.now()+2200
  else if(key)endUntil=0
  if(endUntil>Date.now()&&s.view==='list')s.message='더 없어요'
  moreUntil=0
  if(s.search)return control('search')
  if(s.login){await login();return {view:'ask',message:'노트북에서 로그인해 주세요.'}}
  if(key==='ok'&&s.view==='loading'&&!s.opened){
   if(item?.id){await go({at:'watch',id:item.id});return {view:'loading'}} // 목록이 다시 그려지는 중이어도 고른 것을 연다
   for(let i=0;i<20&&s.view==='loading'&&!s.opened;i++){await wait(50);s=await steer('ok')}
  }
  // 유튜브가 아직 준비 중일 때 연 것은 목록으로 되돌려지기도 한다. 그러면 주소로 다시 연다.
  if(s.opened){entry=s.entry;opening=Date.now()+4000}
  else if(key||s.view==='watch')opening=0
  else if(s.view==='list'&&opening>Date.now()&&item?.id){opening=0;await go({at:'watch',id:item.id});return {view:'loading'}}
  if(s.selected){item={id:s.selected};lists.at(-1).item=item}
  return s
 }
 // 누른 것은 차례로 하나씩 한다.
 const line=fn=>{waiting++;const run=queue.then(()=>active&&fn()).finally(()=>{waiting--});queue=run.catch(()=>{});return run}
 async function send(key,again){
  const n=turn,s=await line(()=>control(key,again))
  if(!active||!s||n!==turn)return // 검색을 시작하기 전 화면의 답이면 버린다
  if(s.view==='offline')return stop(s.message)
  update(s)
 }
 const unload=()=>{hands('close',{tab})}
 async function start(){
  if(active)return true
  try{
   tab=(await hands('open'))?.tab
   if(!tab)return false
   const id=(await hands('pick'))?.stream
   if(!id){await stop();return false}
   stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{mandatory:{chromeMediaSource:'desktop',chromeMediaSourceId:id,maxWidth:1920,maxHeight:1080,maxFrameRate:60}}})
   stream.getVideoTracks()[0].onended=()=>stop()
   active=true
   window.addEventListener('pagehide',unload,{once:true})
   board=new BroadcastChannel('beam-search')
   board.onmessage=({data})=>{
    if(data.query&&searching)search(data.query)
    if(data.ready&&searching)board.postMessage({text:typing?.value||''})
   }
   await show({at:'home'})
   update({view:'list'})
   timer=setInterval(()=>{if(!waiting)send().catch(()=>{})},400)
   return true
  }catch(e){console.warn(e);await stop();return false}
 }
 async function stop(message){
  const notify=active
  active=false;clearInterval(timer);window.removeEventListener('pagehide',unload);board?.close()
  stream?.getTracks().forEach(t=>t.stop());stream=null
  typing?.remove();typing=null
  if(tab)await hands('close',{tab})
  tab=null
  if(notify)update({view:'offline',message})
 }
 async function input(key,again){
  if(!active||again&&waiting)return
  try{await send(key,again)}catch{update({view:'ask',message:'노트북에서 유튜브 창을 확인해 주세요.'})}
 }
 async function search(text){
  text=text.trim().slice(0,100)
  if(!active||!text)return
  turn++;update({view:'loading',message:'검색 결과를 불러오고 있어요.'})
  await line(()=>show({at:'results',text}))
  const old=JSON.parse(localStorage.getItem('tube-recent')||'[]')
  localStorage.setItem('tube-recent',JSON.stringify([text,...old.filter(x=>x!==text)].slice(0,5)))
 }
 return {start,input,search,login,stop:()=>stop(),get stream(){return stream}}
}
