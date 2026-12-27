// 조이스틱에서 온 뜻 하나를 유튜브 화면에서 대신 한다. 답은 지금 보이는 것({view,title,playing,...})이다.
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const SKIP='광고를 건너뛰려면 노트북에서 Enter를 누르세요.'
let skipping=false
const LATER=/나중에|아니|괜찮|닫기|건너뛰기|취소|No thanks|Not now|Dismiss|Close|Skip/i
// 유튜브의 단축키를 재생기에 보낸다.
const press=(to,[key,code,keyCode,shiftKey])=>{for(const type of ['keydown','keyup'])to.dispatchEvent(new KeyboardEvent(type,{key,code,keyCode,which:keyCode,shiftKey:!!shiftKey,bubbles:true,cancelable:true}))}
const fill=()=>document.documentElement.classList.toggle('beam-watch',location.pathname==='/watch')
fill()
async function steer(key,saved,entry){
 fill()
 const state={title:document.title,url:location.href,playing:false,message:'',view:'list'}
 const visible=e=>{
  const r=e.getBoundingClientRect()
  return r.width>12&&r.height>12&&r.bottom>0&&r.right>0&&r.left<innerWidth&&r.top<innerHeight&&e.checkVisibility({visibilityProperty:true,opacityProperty:true})
 }
 // 로그인했는지 아닌지만 본다. 누구인지는 읽지 않는다.
 state.signed=document.querySelector('ytd-masthead #avatar-btn')?true:document.querySelector('ytd-masthead a[href*="accounts.google.com"]')?false:undefined
 if(!navigator.onLine||/오프라인 상태입니다|You.re offline/i.test(document.querySelector('ytd-background-promo-renderer,yt-offline-promo-renderer')?.innerText||''))return {view:'lost',message:'인터넷이 끊겼어요'}
 if(!document.body)return {view:'loading'}
 if(location.pathname!=='/watch'&&document.body.style.zoom!=='1.2')document.body.style.zoom='1.2'
 if(location.pathname==='/watch')document.body.style.zoom=''
 const modal=[...document.querySelectorAll('dialog[open],[role=dialog],tp-yt-paper-dialog')].find(visible)
 const player=document.querySelector('#movie_player'),v=player?.querySelector('video')
 if(key==='back'){
  if(modal){
   const no=[...modal.querySelectorAll('button,[role=button]')].find(e=>visible(e)&&LATER.test(e.innerText+e.ariaLabel))
   if(no)no.click();else press(modal,['Escape','Escape',27])
   return {...state,view:location.pathname==='/watch'?'watch':'list'}
  }
  if(!['/','/results'].includes(location.pathname)&&navigation.entries().some(e=>e.key===entry)){
   navigation.traverseTo(entry)
   return {view:'list'}
  }
  return {leave:true,list:['/','/results'].includes(location.pathname)}
 }
 const watching=!!(v&&visible(v)&&location.pathname==='/watch')
 const skip=player&&[...player.querySelectorAll('button.ytp-skip-ad-button,button.ytp-ad-skip-button,.ytp-ad-skip-button-modern')].find(visible)
 const mark=(e,box=e)=>{
  const old=window.__beamBox
  if(old&&old!==box){
   old.style.outline=old.__outline
   old.style.outlineOffset=old.__offset
  }
  if(box&&old!==box){
   box.__outline=box.style.outline
   box.__offset=box.style.outlineOffset
  }
  if(box){
   box.style.outline='9px solid #ffe160'
   box.style.outlineOffset=box===e?'2px':'-4px'
  }
  window.__beamMark=e
  window.__beamBox=box
 }
 const point=e=>{
  const r=e.getBoundingClientRect()
  return [(Math.max(0,r.left)+Math.min(innerWidth,r.right))/2,(Math.max(0,r.top)+Math.min(innerHeight,r.bottom))/2]
 }
 if(watching&&!modal){
  // 끝나도 video는 멈췄다고도 끝났다고도 하지 않는다. 재생기의 0이 끝이고, 다음 영상이 나올 때까지 몇 초 이어진다
  state.view='watch';state.ended=!player.classList.contains('ad-showing')&&player.classList.contains('ended-mode');state.playing=!v.paused&&!state.ended;state.time=v.currentTime
  mark(skip)
  // 유튜브는 건너뛰기를 사람이 직접 누른 것만 받는다. 창을 앞으로 가져와 Enter만 누르면 되게 하고, 넘어가면 우리 화면으로 돌아온다.
  if(skip&&skipping)state.message=SKIP
  else if(skipping){skipping=false;state.done=true}
  if(skip&&key==='ok'){
   skip.focus();skipping=true;state.manual=true;state.message=SKIP
   return state
  }
  const shortcut=({ok:['k','KeyK',75],pause:['k','KeyK',75],left:['j','KeyJ',74],right:['l','KeyL',76],up:['ArrowUp','ArrowUp',38],down:['ArrowDown','ArrowDown',40],captions:['c','KeyC',67],next:['N','KeyN',78,true]})[key]
  if(shortcut)press(player,shortcut)
  return state
 }
 // 영상이 아직 안 나왔다. 못 트는 영상이면 유튜브의 안내에서 고르게 내려간다.
 if(!modal&&location.pathname==='/watch'&&![...document.querySelectorAll('.ytp-error,yt-player-error-message-renderer,yt-playability-error-supported-renderers')].some(visible))return {...state,view:'loading'}
 if(modal||location.hostname.startsWith('consent.'))state.view='ask'
 if(!modal&&['/','/results'].includes(location.pathname)){
  const results=location.pathname==='/results'
  const cards=new Map()
  for(const a of document.querySelectorAll('a[href^="/watch?"]')){
   const box=a.closest('ytd-video-renderer,ytd-rich-item-renderer,yt-lockup-view-model')
   if(a.closest('ad-button-view-model')||!box||box.closest('ytd-ad-slot-renderer,ytd-promoted-video-renderer,ytd-in-feed-ad-layout-renderer')||!box.offsetWidth)continue
   const id=new URL(a.href).searchParams.get('v')
   if(id&&!cards.has(id))cards.set(id,{a,box,id})
  }
  const list=[...cards.values()]
  const previous=saved&&cards.get(saved)
  if(saved&&!previous&&list.length&&key==='ok')return {...state,view:'loading'}
  let item=previous||list.find(c=>visible(c.box))||list[0]
  if(!item){
   const empty=document.querySelector('ytd-message-renderer,yt-message-view-model,ytd-background-promo-renderer,ytd-search-no-results-renderer')
   if(results&&!empty&&(saved||!document.querySelector('ytd-search ytd-item-section-renderer #contents > *'))){mark(null);return {view:'loading',message:'검색 결과를 불러오고 있어요.'}}
   const box=document.querySelector('input[name="search_query"],#search-input,input.ytSearchboxComponentInput')
   mark(box,box?.closest('form')||box)
   state.message=results?'결과가 없어요. X로 다시 찾기':'X로 검색하기'
   if(key==='ok')state.search=true
   return state
  }
  if(['up','down','left','right'].includes(key)){
   const delta=key==='up'||key==='left'?-1:1
   if(results){
    const next=list[list.indexOf(item)+delta]
    if(!next&&delta>0){
     // 이어 받을 것이 있으면 맨 아래로 가야 유튜브가 다음 묶음을 준다
     if([...document.querySelectorAll('ytd-search ytd-continuation-item-renderer')].some(e=>e.offsetWidth)){
      window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'})
      return {...state,more:true,selected:item.id}
     }
     state.end=true
    }
    item=next||item
   }
   else{
    const r=item.box.getBoundingClientRect(),vertical=key==='up'||key==='down'
    let best=Infinity
    for(const c of list){
     const p=c.box.getBoundingClientRect(),x=p.left-r.left,y=p.top-r.top
     const along=delta*(vertical?y:x),across=Math.abs(vertical?x:y)
     if(along>10&&along+2*across<best){best=along+2*across;item=c}
    }
   }
  }
  const {a,box,id}=item
  mark(a,box)
  const rect=box.getBoundingClientRect()
  if(rect.top<85||rect.bottom>innerHeight)box.scrollIntoView({block:'center',behavior:'instant'})
  state.selected=id;state.href=a.href
  if(key==='ok'&&(!saved||previous)){
   state.view='loading';state.opened=true;state.entry=navigation.currentEntry.key
   a.click()
   for(let i=0;i<10&&location.pathname!=='/watch';i++)await wait(35) // 주소의 띄어쓰기만 바뀌는 것을 열린 것으로 보지 않는다
   if(location.pathname!=='/watch')location.href=a.href
  }
  return state
 }
 const root=modal||document
 const cards='a[href^="/watch?"],a[href^="/shorts/"],a[href^="/playlist?"]'
 const valid=e=>{
  if(!visible(e))return false
  const hit=document.elementFromPoint(...point(e))
  return hit&&e.contains(hit)
 }
 const links=[...root.querySelectorAll(cards)].filter(valid)
 const first=links.find(x=>x.pathname==='/watch'&&x.closest('ytd-video-renderer,ytd-rich-item-renderer,yt-lockup-view-model')&&!x.closest('ytd-ad-slot-renderer,ytd-promoted-video-renderer,ytd-in-feed-ad-layout-renderer'))
 const buttons=[...root.querySelectorAll('button:not([disabled]),[role=button]:not([aria-disabled=true]),input[type=submit]')].filter(valid)
 if(!modal&&location.pathname==='/'&&!first)state.message='세모를 눌러 영상을 검색하세요.'
 const all=[...links,...buttons]
 if(!all.length){
  if(key){state.manual=true;state.message='노트북의 유튜브 창에서 선택해 주세요.';state.view='ask'}
  return state
 }
 if(window.__beamPath!==location.href){
  window.__beamPath=location.href;window.__beamMoved=false;window.__beamSelection=null
 }
 if(!window.__beamMoved&&first&&window.__beamSelection?.el?.pathname!=='/watch')window.__beamSelection=null
 if(key)window.__beamMoved=true
 const prev=window.__beamSelection
 let e=all.find(x=>x===prev?.el&&x.href===prev.href)||links.find(x=>x.href===prev?.href)
 if(!e&&prev?.url===location.href)e=all.sort((a,b)=>distance(a)-distance(b))[0]
 function distance(x){const [a,b]=point(x);return Math.hypot(a-prev.x,b-prev.y)}
 e??=modal&&buttons.find(x=>LATER.test(x.innerText+x.ariaLabel))||first||links[0]||buttons[0]
 if(key==='ok'&&window.__beamMark===e){
  if(e.matches('a[href^="/shorts/"]')){state.manual=true;state.message='쇼츠는 노트북에서 조작해 주세요.'}
  if(e.closest('a[href*="accounts.google.com"]')||/^(로그인|Sign in)$/.test(e.innerText?.trim()))return {...state,login:true} // 로그인은 벽에 비추지 않는 창에서 한다
  e.click()
 }
 if(['up','down','left','right'].includes(key)){
  const [x,y]=point(e),vertical=key==='up'||key==='down',sign=key==='left'||key==='up'?-1:1
  let best=Infinity,next
  for(const item of all){
   const [a,b]=point(item),along=sign*(vertical?b-y:a-x),across=Math.abs(vertical?a-x:b-y)
   if(along<10||across>along*2)continue
   const score=along+across*2
   if(score<best){best=score;next=item}
  }
  if(next){e=next;e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})}
  else if(vertical)window.scrollBy({top:sign*innerHeight*.65,behavior:'instant'})
 }
 mark(e)
 const [x,y]=point(e)
 window.__beamSelection={el:e,href:e.href,x,y,url:location.href}
 return state
}
chrome.runtime.onMessage.addListener(({key,saved,entry,born},sender,reply)=>{
 if(born)return reply(performance.timeOrigin)
 steer(key,saved,entry).then(reply,e=>{console.warn(e);reply({view:'loading'})})
 return true
})
