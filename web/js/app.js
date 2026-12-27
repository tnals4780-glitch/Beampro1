// 조종 창. 계산은 wall.js, 그림은 decor.js, 장치는 엔진 파일이 맡고 여기서는 잇기만 한다.
import {display,measure} from './measure.js'
import {renderer} from './warp.js'
import {grid} from './manual.js'
import {openBeam,media} from './output.js'
import {hands,ready as handsReady} from './hands.js'
import {KINDS,createDecor,draw,createMood,oval,enough,sceneOf,facesOf,rims,starter,within} from './decor.js'
import {SKINS,drawGrid} from './skins.js'
import {SCENES,MOODS} from './scenes.js'
import {crop,fit,tee,applyEdit,folds,landing,wallFrom,flatWall,halfTurn,upright,blank,soundWall,playArea} from './wall.js'
import {createGame} from './game.js'
import {createInput} from './input.js'
import {createFx,createSound} from './fx.js'
import {SHELVES,drawShelves} from './shelves.js'
import {createBoard} from './board.js'
import * as battery from './battery.js'
import * as phone from './photo.js'
import {drawQR} from './qr.js'
import {virtualRoom,roomView,demo} from './virtual.js'

const el=id=>document.getElementById(id)
const page=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const video=el('video'),stage=el('stage'),lines=el('lines'),photo=el('photo')
const SCREENS=[['home','처음'],['video','영상 보기'],['decor','꾸미기'],['play','놀이'],['measure','벽 맞추기'],['fix','문제 해결']]
// 비추기 창은 live가 켜진 canvas를 매번 새로 그린다.
const view=Object.assign(page(1920,1080),{live:true}),pen=view.getContext('2d')
const light=page(1920,1080),pattern=page(1920,1080)

let at='',place='virtual',wall=null,map=null,win=null,input=null,youtube=false
let busy=false,shooting='',raw=false,problem='',sure=false,wanted=''
let type='2',from=null
let tip=null,tray='' // 고치는 중인 점, 꾸미기 바닥에 펼친 것
let decor=createDecor(),draft=null,picked=null,photos=[]
let act='wear',face=null,adding=false,zoom=1 // 고른 물건: 'fit'은 꼭짓점 맞추기, 'wear'는 입히기. face는 고른 면
let spot={mode:'full'},dim=false,recent=null,sim,showRoom,gpu,target=null
let tint=localStorage.getItem('tint')!=='0',fine=false
let game=null,power={level:null},padGone=false
let maker=null,who=null,mine=null,erased=null,extra=[],chosen=localStorage.getItem('character')||'모리'

/* 저장 */
localStorage.removeItem('best-lights') // 전등이 하나이던 때의 기록
const bestOf=id=>'best-'+(id==='lights'?'lights-2':id)
const db=new Promise((ok,no)=>{const r=indexedDB.open('beamcontrol-room',1);r.onupgradeneeded=()=>r.result.createObjectStore('keep');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})
const store=async(mode,fn)=>{
  const s=(await db).transaction('keep',mode).objectStore('keep'),r=fn(s)
  return new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})
}
const load=key=>store('readonly',s=>s.get(key)).catch(()=>null)
const save=(key,value)=>store('readwrite',s=>s.put(value,key)).catch(e=>{
  // 자리가 모자란 것이 아니면 하던 일은 그대로 된다. 이어 볼 자리(recent)를 못 적은 것까지 공간 탓으로 말하지 않는다.
  console.warn('저장 못 함',key,e?.name,e?.message)
  if(e?.name==='QuotaExceededError') say('이 브라우저에 저장하지 못했어요. 남은 공간을 확인하세요.');else if(key!=='recent') say('저장하지 못했어요. 다시 켜면 지금 것이 없을 수 있어요.')
})
const saveDecor=()=>localStorage.setItem('decor-'+place,JSON.stringify(decor))

/* 말과 단추 */
let said='',fresh=false // fresh: 벽에 그린 메뉴가 지금 화면과 같은지
function say(text){said=text;fresh=false;el('status').textContent=text||factLine()}
// 잠깐 보이고 사라지는 말
function brief(text){say(text);setTimeout(()=>{if(said===text) say('')},4000)}
function factLine(){
  if(place==='real') return astray()?'화면이 아직 노트북에 있어요. 벽에는 나오지 않아요':connected()?loose()?'벽 화면이 가득 차지 않았어요. 이 화면을 한 번 누르면 가득 차요':shooting?qrOn()&&shooting!=='read'?'벽에 QR이 떠 있어요':'벽에 시범 화면이 떠 있어요':odd()?'맞출 때와 화면 모양이 달라요. 사진으로 다시 맞추세요':(!wall||(wall.flat&&!wall.edits.length)?'맞추지 않음. 화면을 그대로 비추고 있어요':wall.flat?'손으로 맞춤':sure?'벽에 맞춤. 평평하게 비추고 있어요':'지난번 맞춤으로 비추고 있어요'):'프로젝터를 찾았어요'
  return screen.isExtended?'가상 방에서 보고 있어요':'프로젝터를 기다리고 있어요. 지금 보이는 벽은 연습용 가상 방이에요'
}
const safely=fn=>async e=>{
  try{await fn(e)}catch(x){
    say(x.name==='NotAllowedError'?'허락이 없어서 멈췄어요. 다시 누르고 ‘허용’이나 ‘공유’를 고르세요.':x.name==='AbortError'?'':/[가-힣]/.test(x.message)?x.message:'잘 안됐어요. 한 번 더 눌러 보세요.')
    render()
  }
}
function button(id,label,fn,cls='',more={}){
  const b=document.createElement('button')
  b.className='btn '+cls;b.dataset.id=id;b.innerHTML=label;b.onclick=safely(fn)
  Object.assign(b,more)
  return b
}
function html(text){const t=document.createElement('template');t.innerHTML=text.trim();return t.content.firstElementChild}
const todo=text=>html(`<p class="todo">${text}</p>`)
function put(box,...nodes){
  const old=document.activeElement?.dataset?.id,had=box.contains(document.activeElement)
  box.replaceChildren(...nodes.filter(Boolean))
  if(had) (box.querySelector(`[data-id="${old}"]:not(:disabled)`)||box.querySelector('[data-id=pin],.main')||box.querySelector('button'))?.focus()
}
function row(id,label,small,fn,cls=''){
  const li=document.createElement('li'),b=button(id,'<span></span><small></small>',fn)
  b.className='row '+cls;b.children[0].textContent=label;b.children[1].textContent=small||''
  li.append(b)
  return li
}
// 좌우로 바꾸는 줄. names는 고를 수 있는 값의 이름, set(n)은 바꾸고 바로 느끼게 한다. X나 누르기는 다음 값으로 넘기고 끝에서 처음으로 돌아온다.
function dial(id,label,names,value,set,other=''){
  const li=row(id,label,'',e=>{const d=+e?.target?.dataset?.step;d?b.turn(d):change((value+1)%names.length)}),b=li.firstElementChild,change=n=>{if(n!==value){set(n);render()}}
  b.classList.add('dial');Object.assign(b,{names,value,other,turn:d=>change(Math.max(0,Math.min(names.length-1,value+d)))})
  b.setAttribute('aria-label',`${label}: ${names[value]??other}`)
  b.lastElementChild.innerHTML=`<i data-step="-1"${value>0?'':' class="end"'}>‹</i><span>${names.length>3&&value?names.slice(1).map((_,i)=>`<i class="bar${i<value?' full':''}"></i>`).join(''):names[value]??other}</span><i data-step="1"${value<names.length-1?'':' class="end"'}>›</i>`
  return li
}
const rows=(...items)=>{const ul=document.createElement('ul');ul.className='rows';ul.append(...items.filter(Boolean));return ul}
const clock=s=>{s=Math.floor(s||0);const m=Math.floor(s/60);return (m>=60?Math.floor(m/60)+':'+String(m%60).padStart(2,'0'):m)+':'+String(s%60).padStart(2,'0')}

/* 방 모양: 안쪽 벽 네 변에서 소실점(80,38)으로 선을 긋는다. */
function planes(){
  const at=n=>parseFloat(getComputedStyle(document.body).getPropertyValue(n))
  const [l,t,r,b]=['--l','--t','--r','--b'].map(at),X=80,Y=38
  const to=(x,y,edge)=>y+(y-Y)/(x-X)*(edge-x),lt=to(l,t,0),lb=to(l,b,0),rt=to(r,t,100),rb=to(r,b,100),e=l*.7
  let tiles=''
  for(let i=1;i<7;i++){const x=l+(r-l)*i/7;tiles+=`M${x} ${b}L${X+(x-X)*(120-Y)/(b-Y)} 120`}
  for(const k of [.34,.8]) tiles+=`M0 ${lb+(100-lb)*k+(100-b)*k*.3}L100 ${b+(100-b)*k}`
  el('planes').innerHTML=`<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="ceil" d="M0 -30H100V${rt}L${r} ${t}H${l}L0 ${lt}Z"/><path class="side" d="M0 ${lt}L${l} ${t}V${b}L0 ${lb}Z"/><path class="edge" d="M${e} ${to(l,t,e)}L${l} ${t}V${b}L${e} ${to(l,b,e)}Z"/><path class="right" d="M${r} ${t}L100 ${rt}V${rb}L${r} ${b}Z"/><path class="floor" d="M0 ${lb}L${l} ${b}H${r}L100 ${rb}V120H0Z"/><path class="tile" d="${tiles}"/><path class="trim" d="M0 ${lb}L${l} ${b}H${r}L100 ${rb}"/></svg>`
}

/* 벽 */
const connected=()=>win&&!win.closed&&win.beam
const ready=()=>wall||(place==='real'&&connected())
const beamSize=()=>{const {w,h}=win.beam.size();return {width:w,height:h}}
const beamRatio=()=>{if(place!=='real'||!connected()) return 16/9;const {width,height}=beamSize();return width/height}
// 재지 않은 벽에서는 그림이 프로젝터 화면 비율대로 늘어난다.
// 두 화면인데 비추기 창의 가운데가 조종 창과 같은 화면에 있으면 벽에는 아무것도 나오지 않는다.
const astray=()=>{
  if(!connected()||!screen.isExtended||here) return false
  const x=win.screenX+win.outerWidth/2,y=win.screenY+win.outerHeight/2,X=screen.availLeft??0,Y=screen.availTop??0
  return x>=X&&x<X+screen.availWidth&&y>=Y&&y<Y+screen.availHeight
}
// 프로젝터에 있는데 가득 차지 않았다. Esc를 누르거나 크롬이 전체 화면을 풀면 이렇게 된다.
const loose=()=>connected()&&screen.isExtended&&!here&&!astray()&&!(win.innerWidth>=win.screen.width-1&&win.innerHeight>=win.screen.height-1)
// 가득 찬 화면으로 되돌린다. 확장이 있으면 스스로, 없으면 조종 창을 막 누른 때만 된다(크롬의 규칙).
let filling=null
async function fill(){
  if(!loose()) return true
  if(ours) await (filling||=hands('beam').catch(()=>{}).finally(()=>{filling=null}))
  else if(navigator.userActivation.isActive) win.postMessage('full',{targetOrigin:location.origin,delegate:'fullscreen'})
  for(let i=0;i<15&&loose();i++) await wait(100)
  if(at) render()
  return !loose()
}
let here=false,barred=false,strayed=false // here: 노트북 화면에 띄운 채로 쓰겠다고 골랐다. barred: 크롬의 ‘창 관리’ 허락이 막혔다.
navigator.permissions?.query({name:'window-management'}).then(p=>{const see=()=>{barred=p.state==='denied';if(at) render()};see();p.onchange=see},()=>{})
// 맞출 때와 프로젝터 화면의 가로세로 비율이 다르면 그 맞춤은 맞지 않는다.
const odd=()=>{const p=place==='real'&&connected()&&wall?.map.projector;return !!p&&Math.abs(beamRatio()*p.h/p.w-1)>.01}
const resized=()=>{aim();if(at) render()}
const viewRatio=()=>place==='real'&&(!wall||wall.flat)?beamRatio():16/9
const edited=m=>wall.edits.reduce((n,e)=>applyEdit(n,wall.axes,e),m)
const rebuild=()=>{map=wall&&edited(wall.map);aim()}
const mapNow=()=>map

async function usePlace(next){
  shooting='';raw=false;problem='';sure=next==='virtual'
  place=next
  wall=await load('wall-'+next)||null
  if(wall&&!soundWall(wall)){wall=null;say('')}
  spot=keptSpot()
  decor=createDecor(localStorage.getItem('decor-'+next));draft=picked=null
  if(next==='virtual') await openRoom()
  rebuild();showPhoto()
}
async function openRoom(){
  if(sim) return
  const img=new Image();img.src='room.svg';await img.decode()
  const c=page(1280,720),x=c.getContext('2d',{willReadFrequently:true})
  x.drawImage(img,0,0,1280,720)
  sim=virtualRoom(x.getImageData(0,0,1280,720))
  showRoom=roomView(el('room'),sim,c)
  gpu=renderer(light)
}
function showPhoto(){
  const real=place==='real',{w,h}=wall?.seen||{w:1280,h:Math.round(1280/beamRatio())}
  el('room').hidden=real;photo.hidden=!real
  if(real){photo.width=1280;photo.height=Math.round(1280*h/w)}
  stage.style.setProperty('--ratio',real?w/h:16/9)
}
const own=()=>wall?.rect||[0,0,1,1]
const toStage=([x,y])=>{const [a,b,w,h]=own();return [a+x*w,b+y*h]}
const toView=e=>{const r=stage.getBoundingClientRect(),[a,b,w,h]=own();return [((e.clientX-r.left)/r.width-a)/w,((e.clientY-r.top)/r.height-b)/h].map(v=>Math.max(0,Math.min(1,v)))}

/* 화면 자리. full은 벽 가득, avoid는 빈 벽, own은 직접 끌어 놓은 자리다. */
function keptSpot(){
  try{
    const s=JSON.parse(localStorage.getItem('spot-'+place)),r=s?.rect
    if(s?.mode==='avoid') return s
    if(s?.mode==='own'&&r?.length===4&&r.every(Number.isFinite)&&r[2]>.05&&r[3]>.05&&r[0]>=0&&r[1]>=0&&r[0]+r[2]<1.001&&r[1]+r[3]<1.001) return s
  }catch{}
  return {mode:'full'}
}
function setSpot(next){spot=next;localStorage.setItem('spot-'+place,JSON.stringify(next));aim();render()}
const filled=()=>([input.videoWidth||input.width,input.videoHeight||input.height].reduce((a,b)=>a/b)||16/9)*(16/9)/viewRatio()
let emptied={}
function emptySpot(){
  const key=JSON.stringify(decor.items)
  if(emptied.map!==wall.map||emptied.key!==key) emptied={map:wall.map,key,rect:blank(wall.map,decor.items)}
  return emptied.rect
}
/* 무엇을 비출지 정한다. 지도는 바뀔 때만 다시 보낸다. */
function placeRect(){
  if(!wall) return [0,0,1,1]
  return spot.mode==='own'?spot.rect:spot.mode==='avoid'&&emptySpot()||wall.big
}
// steady: 창이 조금 줄어도 그림을 프로젝터의 같은 점에 둔다(beam.html)
const steady=()=>screen.isExtended&&!here&&!astray()
function aim(thin=1,map=raw||focusing?null:mapNow()){
  if(busy&&place==='virtual') return
  if(shooting) return showPattern()
  const live=at==='video'&&input&&!who&&!layered // 메뉴를 열면 영상 위에 메뉴를 함께 그린다
  const source=live?input:view
  const aspect=live?filled():16/9
  let use=map
  if(live) use=crop(map||grid('5'),fit(placeRect(),aspect)) // 아직 맞추지 못했어도 비율은 지킨다
  else if(map&&thin>1&&map.cols>200) use=crop(map,[0,0,1,1],thin)
  if(use&&!tint) use={...use,gain:undefined}
  target={source,map:use}
  if(place==='virtual'){if(use&&gpu) gpu.setMap(use)}
  else if(connected()){win.beam.held=steady();win.beam.send(use||grid('5'),source)}
}
video.addEventListener('resize',()=>aim())

const dark=page(16,9);dark.getContext('2d').fillRect(0,0,16,9)
let last=0
function tick(now){
  requestAnimationFrame(tick)
  if(now-last<15) return
  last=now
  remoteTick(now/1000)
  // The projector has its own animation loop. Avoid redrawing identical preview frames.
  if(gameSession&&input&&target?.source===input&&!who){
    if(!gameSession.dirty||place==='real'&&now-gameSession.previewAt<200)return
    gameSession.dirty=false
    gameSession.previewAt=now
  }
  paint(now/1000)
  if(place==='virtual'&&showRoom){
    if(busy) return
    const ready=target?.map&&(target.source!==video||video.readyState>1)
    if(ready) gpu.draw(target.source)
    showRoom(ready?light:dark)
  }else if(place==='real'){
    const c=photo.getContext('2d'),[x,y,w,h]=own(),{width:W,height:H}=photo
    c.fillStyle='#24201f';c.fillRect(0,0,W,H)
    if(wall?.photo){c.globalAlpha=.55;c.drawImage(wall.photo,0,0,W,H);c.globalAlpha=1}
    if(shooting) return
    const live=target?.source===input&&input,[a,b,p,q]=live?fit(placeRect(),filled()):[0,0,1,1]
    c.globalCompositeOperation=wall?.photo&&!live?'lighter':'source-over'
    if(!live||live!==video||video.readyState>1) c.drawImage(live||view,(x+a*w)*W,(y+b*h)*H,p*w*W,q*h*H)
    c.globalCompositeOperation='source-over'
  }
}
function paint(t){
  if(at==='video'&&input&&!who&&!layered) return
  pen.globalAlpha=1;pen.fillStyle='#000';pen.fillRect(0,0,1920,1080)
  scene(t);if(at==='video'&&input&&layered) palPaint(t);menuOnWall(t)
}
function scene(t){
  if(at==='video'&&input){const [x,y,w,h]=fit(placeRect(),filled());if(input!==video||video.readyState>1) pen.drawImage(input,x*1920,y*1080,w*1920,h*1080);return}
  if(at==='measure'){
    if(wall){
      checker();if(fine&&!who&&remote.pad().connected) inLight(()=>sign('X 다음 점, 동그라미 되돌리기, OPTIONS 완료',1,300))
    }
    return
  }
  if(at==='fix'&&focusing) return focusChart()
  if(at==='play'&&game) game.step(t)
  const fitting=at==='decor'&&!draft&&act==='fit'&&holding()
  draw(pen,decor.items,t,{photos,media:clip,hide:fitting?.id,mood:at==='play'&&game?game.mood:undefined})
  if(at==='play') game?.paint(t)
  const mark=at==='decor'&&!who&&aimed();if(mark) for(const l of mark.pts.length?edges(mark.kind,mark.pts,false,mark.faces):[ring(wall?.big)]){stroke(l,18,'#1b1512');stroke(l,10,'#fff3cf')}
  if(fitting) gridOn(fitting);else if(at==='decor'&&place==='real'&&draft) guides()
}
/* 벽의 메뉴. 노트북에 판이 떠 있으면 벽에도 같은 것을 크게 비춘다. 물건이나 바둑판을 봐야 하는 화면에서는 아래에 띠만 둔다. */
const sheet=page(1920,1080),board=createBoard(()=>{fresh=false})
let stir=0,drawn=0
// 꾸민 벽을 오래 보고 있으면 처음 화면의 메뉴는 물러난다. 아무 단추나 누르면 다시 나온다.
const asleep=()=>at==='home'&&!who&&decor.items.length>0&&performance.now()-stir>30000
const boardOn=()=>!el('panel').hidden&&!el('panel').classList.contains('wear')&&!shooting&&!asleep()
const stripOn=()=>!boardOn()&&!who&&(document.body.classList.contains('padnav')||remote.pad().connected)&&!shooting&&!busy&&(at==='measure'?!fine:at==='decor')
const hint=()=>{
  const pad=remote.pad().connected,back=who||at!=='home'?pad?'. 동그라미는 뒤로':'. Esc는 뒤로':''
  // 놓인 모양대로 말한다: 한 줄로 늘어선 것은 좌우, 여러 줄은 십자키, 목록은 위아래
  const [a,...b]=el('panel').querySelectorAll('.thing'),way=!a?['위아래로','↑ ↓']:b.some(e=>e.offsetTop!==a.offsetTop)?['십자키로','방향키']:['왼쪽, 오른쪽으로','← →']
  if(who==='help') return (pad?'단추를 누르면 그림에서 밝아져요':'키를 누르면 그림에서 밝아져요')+back
  return (document.activeElement?.names?pad?'왼쪽, 오른쪽으로 바꿔요':'← →로 바꿔요':pad?way[0]+' 고르고 X로 들어가요':way[1]+'로 고르고 Enter로 들어가요')+back
}
function menuOnWall(t){
  const whole=boardOn();if(!whole&&!stripOn()) return
  if(!fresh||t-drawn>.5){
    fresh=true;drawn=t
    const c=sheet.getContext('2d'),[x,y,w,h]=wall?.big||[0,0,1,1],box=[x*1920+w*40,y*1080+h*20,w*1840,h*1040],now=document.activeElement,focus=padList().includes(now)?now:whole?chief():null
    // 꾸미는 동안에는 만지는 자리를 가리지 않게 띠를 반대쪽에 둔다
    const item=at==='decor'&&holding(),fitting=at==='decor'&&!!(draft||item&&act==='fit'),top=stripTop(box,draft?[draft.at]:at==='decor'&&(item||aimed())?.pts||[],fitting&&item?.pts[tip??0])
    c.clearRect(0,0,1920,1080);board[whole?'draw':'low'](c,box,{fitting,top,panel:el('panel'),floor:el('floor'),focus,note:said,hint:hint(),corner:power.level===null?'':charge()?.text})
  }
  pen.drawImage(sheet,0,0)
}
for(const e of ['focusin','focusout','input','change']) addEventListener(e,()=>{fresh=false})
// 맞추는 동안 벽에 비추는 것. 어두운 방에서도 진짜 물건이 보이게 옅은 빛을 깔고 큰 십자를 놓는다.
function guides(){
  {
    pen.fillStyle='#4b4741';pen.fillRect(0,0,1920,1080)
    for(const l of edges(draft.kind,[...draft.pts,draft.at],true)){stroke(l,11,'#1b1512');stroke(l,5,'#ffd98c')}
    cross(draft.at)
  }
}
// 벽에서 밝게 두를 물건: 조이스틱이 가리키는 것이나 지울지 묻는 것
let doomed=null
// 띠는 물건의 위아래 가운데 넓게 빈 쪽에 둔다. 둘 다 좁으면 지금 만지는 점의 반대쪽이다.
const stripTop=([,Y,,H],pts,point)=>{
  if(!pts.length) return false
  const ys=pts.map(p=>p[1]*1080),above=Math.min(...ys)-Y,below=Y+H-Math.max(...ys)
  return point&&Math.max(above,below)<H*.25?point[1]*1080>Y+H/2:above>below
}
const aimed=()=>{const i=holding();return i?doomed===i.id&&i:decor.items.find(i=>'item-'+i.id===document.activeElement?.dataset?.id)}
const ring=([x,y,w,h]=[0,0,1,1])=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]
const holding=()=>decor.items.find(i=>i.id===picked)
const scaled=pts=>pts.map(([x,y])=>[x*1920,y*1080])
// 물건에 비추는 모눈. 꼭짓점을 끌면 바로 따라온다.
function gridOn(i){
  if(i.kind==='group') drawGrid(pen,'group',facesOf(i).map(f=>({role:f.role,pts:scaled(f.pts)})),tip===null?-1:scaled([i.pts[tip]])[0])
  else drawGrid(pen,i.kind==='mask'?'free':i.kind,scaled(i.pts),tip??-1)
}
function cross([x,y]){
  const X=x*1920,Y=y*1080
  for(const [w,c] of [[10,'#1b1512'],[4,'#fff']]){
    pen.strokeStyle=c;pen.lineWidth=w;pen.beginPath()
    for(const [a,b,d,e] of [[0,Y,X-34,Y],[X+34,Y,1920,Y],[X,0,X,Y-34],[X,Y+34,X,1080]]){pen.moveTo(a,b);pen.lineTo(d,e)}
    pen.moveTo(X+34,Y);pen.arc(X,Y,34,0,7);pen.stroke()
  }
  pen.lineWidth=2;pen.beginPath();pen.moveTo(X-16,Y);pen.lineTo(X+16,Y);pen.moveTo(X,Y-16);pen.lineTo(X,Y+16);pen.stroke()
}
// 물건을 이루는 선들. drawing이면 아직 찍는 중이라 닫지 않는다.
function edges(kind,p,drawing,faces){
  if(kind==='corner'||kind==='group') return facesOf({kind,pts:p,faces}).map(f=>[...f.pts,f.pts[0]])
  if(kind==='mask') kind='free'
  const loop=q=>q.length>2?[...q,q[0]]:q
  if(kind==='round') return p.length===4?[loop(oval(p))]:[p]
  if(kind==='box') return p.length<4?[p]:[loop(p.slice(0,4)),p.length>4?[p[1],...p.slice(4),...(p.length===6?[p[2]]:[])]:[]]
  if(kind==='window') return p.length<4?[p]:[loop(p.slice(0,4)),p.length===8?loop(p.slice(4)):p.slice(4)]
  return [kind==='shelf'||(drawing&&(kind==='free'||p.length<4))?p:loop(p)]
}
function stroke(pts,w,color){
  pen.strokeStyle=color;pen.lineWidth=w||1;pen.beginPath();pts.forEach(([x,y])=>pen.lineTo(x*1920,y*1080));pen.stroke()
}
function checker(){
  pen.fillStyle='#f6ddb0';pen.globalAlpha=.3
  for(let j=0;j<9;j++) for(let i=j%2;i<16;i+=2) pen.fillRect(i*120,j*120,120,120)
  pen.globalAlpha=.85;pen.strokeStyle='#f6ddb0';pen.lineWidth=5;pen.beginPath()
  for(let i=1;i<16;i++){pen.moveTo(i*120,0);pen.lineTo(i*120,1080)}
  for(let j=1;j<9;j++){pen.moveTo(0,j*120);pen.lineTo(1920,j*120)}
  pen.stroke();pen.globalAlpha=1;pen.lineWidth=12;pen.strokeRect(6,6,1908,1068)
}

/* 벽 맞추기 */
// 가상 방의 연습용 벽. 가상 카메라로 바로 잰다.
async function practice(){
  if(busy||wall) return
  busy=true;problem='';say('가상 벽에 맞추는 중이에요');render()
  try{
    let white
    const c=pattern.getContext('2d'),here=()=>{if(place!=='virtual') throw Object.assign(Error(),{name:'AbortError'})}
    const [a,b]=tee(async p=>{here();display(c,p);showRoom(pattern);await new Promise(requestAnimationFrame);const f=await sim.capture(p);if(p.level===255) white=f;return f},2)
    const [cover,avoid]=await Promise.all([measure(sim.projector,a,'cover'),measure(sim.projector,b,'avoid').catch(()=>null)])
    here();wall=wallFrom(cover,avoid,{w:white.width,h:white.height});emptied={};await keepWall();say('')
  }finally{
    busy=false;rebuild();showPhoto();render()
    if(at==='play'&&wall&&!game) enter()
    if(wall&&wanted&&at==='measure') safely(wallDone)()
  }
}
/* 사진 한 장으로 맞추기. shooting은 'wait'(시범 화면을 띄우고 사진을 기다림), 'read'(사진을 읽는 중), 빈 값이다. */
let reading=null
// shown: 무늬를 띄운 창의 크기. moved: 띄워 둔 채로 크기가 바뀐 때
let shown='',moved=0
const seal=()=>[win.innerWidth,win.innerHeight,...Object.values(beamSize())].join()
function showPattern(){
  if(!connected()) return
  win.beam.held=steady()
  const {width,height}=beamSize(),now=seal()
  if(shown&&shown!==now) moved=Date.now()
  shown=now
  if(sample?.width!==width||sample.height!==height){sample=page(width,height);phone.drawPattern(sample.getContext('2d'),width,height)}
  target=null;win.beam.send(grid('5'),qrOn()?qrCard(width,height):sample)
}
let sample=null
/* 휴대폰 잇기. QR을 찍으면 휴대폰에 쪽이 열리고, 거기서 찍은 사진이 바로 넘어온다. 서버는 phone.cjs다.
   link.state는 'start'(여는 중), 'ready'(QR을 보임), 'open'(휴대폰이 열림), 'fail'(못 엶), 'hand'(사진을 직접 넣음)이다. */
let link=null,news=null
const tell=(path,body)=>fetch('/api/'+path,{method:'POST',body:body&&JSON.stringify(body)}).then(r=>r.json())
const qrOn=()=>link?.state==='start'||link?.state==='ready'
const report=(state,message='')=>{if(link?.state==='open') tell('phone/status',{state,message}).catch(()=>{})}
function qr(size){const c=page(size,size),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,size,size);if(link?.url) drawQR(x,link.url,0,0,size);return c}
function qrCard(w,h){
  const c=page(w,h),x=c.getContext('2d'),s=Math.round(h*.56);x.fillStyle='#000';x.fillRect(0,0,w,h);x.textAlign='center';x.fillStyle='#f6ddb0'
  x.font=h*.062+'px Orbit';x.fillText(link.url?'휴대폰 카메라로 찍어 주세요':'QR을 준비하고 있어요',w/2,h*.14)
  if(link.url){x.drawImage(qr(s),(w-s)/2,h*.2);x.fillStyle='#b9a27c';x.font=h*.036+'px Orbit';x.fillText('사진 한 장이면 벽이 평평해져요',w/2,h*.87)}
  return c
}
const OFF='프로그램이 꺼졌어요. ‘열기.cmd’를 다시 열고, 새로 뜬 창에서 이어 하세요'
const alive=()=>fetch('/index.html',{method:'HEAD'}).then(()=>true,()=>false)
// again이면 새로고침하기 전에 이어 둔 휴대폰을 다시 잡는다.
async function join(again){
  const mine=link={state:'start'},on=(type,fn)=>news.addEventListener(type,e=>link===mine&&fn(e))
  news?.close();render()
  if(!again){await tell('phone/stop').catch(()=>{});if(link!==mine) return} // 한 번 쓴 QR은 다시 쓰지 못한다
  news=new EventSource('/api/phone/events')
  const show=()=>{if(shooting) aim();render()}
  const off=()=>{problem=OFF;news?.close();Object.assign(mine,{state:'fail',message:''});show()}
  news.onerror=async()=>{await wait(1000);if(link===mine&&mine.state!=='fail'&&news.readyState!==1&&!await alive()&&link===mine) off()}
  on('opened',()=>{mine.state='open';sessionStorage.setItem('phone','1');show()})
  on('photo',safely(async()=>{
    const got=await fetch('/api/phone/photo');if(!got.ok) return
    if(shooting==='wait') await takePhoto(await got.blob())
    else report('retry','노트북에서 ‘벽 맞추기’를 다시 연 뒤 찍어 주세요')
  }))
  on('answer',safely(e=>{if(shooting) return;return JSON.parse(e.data).answer==='ok'?wallDone():shoot()}))
  on('blocked',e=>{Object.assign(mine,{state:'fail',message:JSON.parse(e.data).message});if(shooting) show()})
  on('closed',()=>{link=null;if(shooting==='wait') join()}) // 시간이 지나 닫히면 새 QR을 띄운다
  if(again){
    for(let i=0;i<15&&mine.state==='start'&&link===mine;i++) await wait(100)
    if(link!==mine) return
    return mine.state==='open'?!shooting&&report('wait','노트북에서 ‘벽에 화면 띄우기’를 누르면 이어져요'):part()
  }
  let got;try{got=await tell('phone/start')}catch{got={}}
  if(link!==mine) return
  if(!got.url&&!got.message&&!await alive()) return off()
  if(got.url){mine.url=got.url;if(mine.state==='start') mine.state='ready'}else Object.assign(mine,{state:'fail',message:got.message||'휴대폰을 잇지 못했어요. 사진을 직접 넣어 주세요'})
  show()
}
function part(){if(!link) return;sessionStorage.removeItem('phone');link=null;news?.close();news=null;tell('phone/stop').catch(()=>{})}
function shoot(){
  if(!connected()) return openWall().then(()=>connected()&&shoot())
  if(astray()) return go('home')
  if(input===video&&!video.srcObject) video.pause()
  problem='';fine=raw=false;shooting='wait';say('')
  shown='';moved=0;if(loose()) fill()
  if(link?.state==='open') report('wait');else join()
  if(at!=='measure') go('measure');else{aim();render()}
}
// 크롬은 갤럭시의 고효율 사진(HEIC)을 못 연다. 서버가 JPG로 바꿔 준다. 이런 파일은 종류가 비어 있을 때가 많아 속을 본다.
async function readable(blob){
  if(blob&&/^ftyp(hei|hev|mif1|msf1)/.test(await blob.slice(4,12).text())){
    const r=await fetch('/api/photo/open',{method:'POST',body:blob});if(r.ok) return r.blob()
    throw Error((await r.json()).message)
  }
  if(!blob?.type?.startsWith('image/')) throw Error('사진 파일을 넣어 주세요')
  return blob
}
function endShoot(){part();reading?.abort();reading=null;if(shooting){shooting='';aim()}problem=''}
// 새 사진을 다 읽기 전에는 앞에 맞춘 벽을 지우지 않는다. 사진은 저장하지 않는다.
async function takePhoto(blob){
  if(shooting!=='wait') return
  // 무늬를 띄운 뒤 창 크기가 바뀌었으면 찍힌 무늬가 지금 것과 다를 수 있다
  if(loose()||shown!==seal()||Date.now()-moved<4000){
    const ok=await fill();if(shooting!=='wait') return
    moved=0;aim();problem=ok?'찍는 사이에 벽 화면 크기가 바뀌었어요. 지금 화면을 다시 찍어 주세요':'벽 화면이 가득 차지 않았어요. 노트북에서 ‘벽에 가득 채우기’를 누른 뒤 다시 찍어 주세요'
    report('retry',problem);return render()
  }
  const mine=reading=new AbortController();problem='';shooting='read';report('working','벽을 맞추고 있어요');render()
  try{
    await wait(30) // ‘읽는 중’을 먼저 보인다
    const size=beamSize(),got=await phone.fitPhoto(await readable(blob),{...size,signal:mine.signal});if(mine.signal.aborted) return
    const {white}=got,seen={w:white.width,h:white.height},fresh=wallFrom(got.cover,got.avoid,seen),next=upright(fresh)
    next.seen=seen;next.photo=await createImageBitmap(new ImageData(new Uint8ClampedArray(white.data),white.width,white.height))
    if(next!==fresh) next.photo=await turned(next.photo)
    if(mine.signal.aborted) return
    wall=next;sure=true;shooting='';emptied={};rebuild();showPhoto();await keepWall()
    const cut=got.quality==='part'
    report('ok',cut?'화면을 평평하게 폈어요. 가장자리는 어림했어요. 벽의 바둑판이 반듯한가요?':'화면을 평평하게 폈어요. 벽의 바둑판이 반듯한가요?')
    say(cut?'읽지 못한 가장자리는 어림해서 폈어요. 어긋나면 ‘다시 찍기’를 누르세요':wall.big[2]*wall.big[3]<.6?'반듯하게 펴느라 화면이 조금 작아졌어요':'')
  }catch(e){
    if(mine.signal.aborted) return
    shooting='wait';if(link?.state==='open') aim();problem=/[가-힣]/.test(e.message)?e.message:'사진을 읽지 못했어요. 한 번 더 찍어 주세요'
    if(!/[가-힣]/.test(e.message)) console.warn(e)
    report('retry',problem)
  }finally{if(reading===mine) reading=null}
  render()
}
const turned=img=>{const c=page(img.width,img.height).getContext('2d');c.translate(img.width,img.height);c.rotate(Math.PI);c.drawImage(img,0,0);return createImageBitmap(c.canvas)}
async function flipWall(){
  const seen=wall.photo;wall=halfTurn(wall);emptied={}
  if(seen) wall.photo=await turned(seen)
  rebuild();render();await keepWall()
}
const picking=()=>{const i=Object.assign(document.createElement('input'),{type:'file',accept:'image/*,.heic,.heif'});i.onchange=()=>takePhoto(i.files[0]);i.click()}
const target4=e=>at==='decor'&&!draft?holding()||decor.at(...toView(e)):null
addEventListener('dragover',e=>{if(shooting||at==='decor'){e.preventDefault();document.body.classList.add('dropping')}})
addEventListener('dragleave',e=>{if(!e.relatedTarget) document.body.classList.remove('dropping')})
addEventListener('drop',e=>{document.body.classList.remove('dropping');if(shooting){e.preventDefault();takePhoto(e.dataTransfer.files[0])}else if(at==='decor'){
  e.preventDefault();const to=target4(e);if(!to) return say('먼저 물건을 고른 다음 끌어 놓으세요')
  if(picked!==to.id) hold(to.id);safely(()=>giveClip(e.dataTransfer.files[0]))()
}})
addEventListener('paste',e=>{if(shooting){const f=e.clipboardData.files[0];if(f){e.preventDefault();takePhoto(f)}else{problem='복사한 것이 사진이 아니에요. 사진을 열고 복사한 다음 다시 붙여넣으세요';render()}}})
function byHand(){
  if(!wall) wall=flatWall(place==='real'&&connected()?win.beam.size():{w:1920,h:1080})
  if(wall.flat&&place==='virtual'){wall.axes=slope();wall.start=true}
  endShoot();rebuild();showPhoto();say('');render()
}
// 가상 방에서 재지 않고 손으로만 맞출 때: 프로젝터 점이 사진 어디에 닿는지 찾는다.
function hits(px,py){
  let best=1e9,k=0
  for(let i=0;i<sim.u.length;i+=3){const d=(sim.u[i]/1920-px)**2+(sim.v[i]/1080-py)**2;if(d<best){best=d;k=i}}
  return [k%1280/1280,Math.floor(k/1280)/720]
}
function slope(){
  const [x0,y0]=hits(.35,.5),[x1]=hits(.65,.5),[,y2]=hits(.5,.3),[,y3]=hits(.5,.7)
  return [.3/(x1-x0),0,0,.4/(y3-y2)]
}
async function keepWall(){const {photo,...keep}=wall;await save('wall-'+place,keep)}
async function wallDone(){
  const next=wanted;wanted='';fine=false;say('')
  if(next==='play'||next==='decor') return go(next)
  if(!next){ // 처음 맞췄으면 다음에 할 일을 골라 둔다
    go('home');if(!localStorage.getItem('fitted')) lead('home-video')
    return localStorage.setItem('fitted','1')
  }
  go('video')
  if(next==='youtube') return youtubeStart()
  if(navigator.userActivation.isActive) return next==='share'?share():openFile()
  render();say(next==='share'?'벽에 맞췄어요. ‘다른 창 보기’를 한 번 더 누르세요':'벽에 맞췄어요. ‘내 영상 파일 열기’를 한 번 더 누르세요')
}
const DOTS={2:['왼쪽 위','오른쪽 위','왼쪽 아래','오른쪽 아래']}
const dotName=i=>DOTS[type]?.[i]||(type==='fold'?['왼쪽','꺾인 곳','오른쪽'][i%3]+(i<3?' 위':' 아래'):`${Math.floor(i/type)+1}줄 ${i%type+1}번째`)
function wallDots(){
  const g=grid(type)
  return g.ok.map((_,i)=>{
    const p=[g.pos[2*i],g.pos[2*i+1]],[x,y]=landing(wall.edits,p),home=wall.start&&place==='virtual'?hits(...p):p
    const place=[home[0]+x-p[0],home[1]+y-p[1]]
    return dot(dotName(i)+' 점',place,(dx,dy,end)=>{bent=i;bend(i,dx,dy,end)})
  })
}
let bent=0
function bend(i,dx,dy,end){
  const first=!from
  if(first) from=map
  const e={type,i,dx,dy},crossed=folds([...wall.edits,e])
  if(!crossed) map=applyEdit(from,wall.axes,e)
  say(crossed?'점이 서로 넘어가요. 조금 덜 옮기세요':'')
  if(end){if(!crossed){wall.edits.push(e);keepWall()}from=null;rebuild();render()}
  else{aim(4);if(first) screens.measure()}
}
/* 끌거나 방향키로 옮기는 점. change(dx,dy,end)는 처음부터 옮긴 거리(view)를 준다. */
let keyed=false // 방향키로 옮기는 중에는 옆 꼭짓점에 붙이지 않는다. 한 칸씩 떼어 놓을 수 있어야 한다.
function dot(label,spot,change){
  const b=document.createElement('button'),set=([x,y])=>{const [a,c]=toStage([x,y]);b.style.left=a*100+'%';b.style.top=c*100+'%'}
  b.className='dot';b.setAttribute('aria-label',label+'. 방향키로 옮기기');b.dataset.id=label;set(spot)
  let start,queued
  const step=e=>{const [x,y]=toView(e);return [x-start[0],y-start[1]]}
  b.onpointerdown=e=>{start=toView(e);b.setPointerCapture(e.pointerId);b.classList.add('now')}
  b.onpointermove=e=>{
    if(!start) return
    const d=step(e);set([spot[0]+d[0],spot[1]+d[1]])
    if(!queued) requestAnimationFrame(()=>{queued=false;if(start) change(...d)})
    queued=true
  }
  b.onpointerup=e=>{if(!start) return;const d=step(e);start=null;b.classList.remove('now');if(Math.hypot(...d)>.0005) change(...d,true)}
  b.onpointercancel=()=>{start=null;from=null;rebuild();lineUp()}
  b.onkeydown=e=>{
    const k={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(!k) return
    e.preventDefault();e.stopPropagation();keyed=true
    const s=(e.shiftKey?24:1)*(at==='decor'?cell():.001);change(k[0]*s,k[1]*s*(at==='decor'?viewRatio():16/9),true);keyed=false
  }
  return b
}

/* 영상 */
// 검은 화면이 이어지면 방을 다시 밝히고 알린다. 나머지 안내는 화면이 스스로 한다.
const player=media(video,t=>{
  const black=/검은 화면/.test(t);if(black===dim) return
  dim=black;say('');wake();render()
},value=>{
  input=value;dim=false
  if(!value){palGone();palTried=null}
  if(!value&&tube){const t=tube;tube=null;tubeAt={view:'offline'};closingTube=t.stop()}
  if(!value&&at==='video') who=null
  if(!value) document.body.classList.remove('quiet')
  aim();render()
})
const types=[{description:'영상과 사진',accept:{'video/*':['.mp4','.webm','.mkv','.mov','.m4v'],'image/*':['.png','.jpg','.jpeg','.webp']}}]
async function need(what){
  if(place==='real'){
    if(!connected()) await openWall()
    if(astray()){go('home');return false}
    // 창을 여느라 한 번 누른 것을 써 버렸으면 크롬이 고르는 창을 막는다.
    if(what!=='youtube'&&!navigator.userActivation.isActive){if(at!=='video') go('video');say('벽에 띄웠어요. 한 번 더 누르면 고를 수 있어요');return false}
    return true
  }
  if(wall) return !(wanted='')
  go('measure');wanted=what;practice()
  return false
}
async function openFile(){
  if(!await need('file')) return
  const [handle]=await showOpenFilePicker({types})
  await startFile(handle,0)
}
async function startFile(handle,time){
  const file=await handle.getFile()
  youtube=false;go('video');say(file.name)
  if(file.type&&!/^(video|image)\//.test(file.type)) throw Error('영상이나 사진 파일을 고르세요.')
  try{await player.start(file)}catch{throw Error('이 파일은 크롬이 열지 못해요. mp4나 webm 영상, 사진으로 골라 보세요.')}
  if(input===video){
    if(time&&time<video.duration-5) video.currentTime=time
    recent={handle,name:file.name,time:time||0};save('recent',recent)
  }
  say(file.name);render()
}
async function resume(){
  if(!await need('file')) return
  if(await recent.handle.requestPermission({mode:'read'})!=='granted') throw Error('파일을 다시 열려면 ‘허용’을 누르세요.')
  await startFile(recent.handle,recent.time)
}
async function share(){
  if(!await need('share')) return
  const tube=youtube
  if(at!=='video') go('video')
  youtube=tube
  await player.start(null,true,{video:{displaySurface:tube?'browser':'window',frameRate:{ideal:60}},selfBrowserSurface:'exclude',surfaceSwitching:'include'})
  if(tube) localStorage.setItem('tube','1')
  video.srcObject.getVideoTracks()[0].addEventListener('ended',()=>{say('비추던 창이 닫혔어요.');render()})
  say(tube?'유튜브 창에서 영상을 고르고 F를 누르면 영상만 벽에 가득 차요':'고른 창을 비추고 있어요. 그 창을 최소화하지는 마세요');render()
}
/* 유튜브를 조이스틱으로 보기. 전용 크롬의 유튜브 창을 tube.js가 조종하고, 여기서는 그 화면을 벽에 펴고 단추를 넘긴다.
   전용 크롬이 아니면 start()가 false라서 아래의 옛 방식(창 공유)으로 간다. */
let closingTube=null,tube=null,tubeAt={view:'offline'},tubeTry=null
const tubeTold=()=>said||tubeAt.message||tubeAt.title||'유튜브를 보고 있어요'
const openTV=()=>tubeTry??=(async()=>{
  const make=(await import('./tube.js').catch(()=>null))?.createTube;if(!make) return false
  say('유튜브를 여는 중이에요');let ended=false
  const mine=make({onState:s=>{
    tubeAt=s;if(s.view==='offline'){ended=true;if(tube===mine){player.stop();if(s.message) say(s.message)}return}
    // 메뉴를 열어 둔 사이에 다음 영상이 저절로 시작되면 그것도 멈춰 둔다
    if(tube===mine&&who&&s.view==='watch'&&s.playing&&!pausedFilm){pausedFilm=true;mine.input('pause')}
    tubeHint();if(at==='video') render()
  }})
  try{
    if(await mine.start()===false||ended) return false
    if(at!=='video'){mine.stop();return true} // 여는 사이에 다른 화면으로 갔다
    await player.start(null,false,{stream:mine.stream});tube=mine;tubeSeen='';say('');tubeHint();render();return true
  }catch(e){mine.stop();throw e}finally{if(!tube) say('')}
})().finally(()=>{tubeTry=null})
// 볼 때 쓰는 단추. 들어갈 때 벽 아래쪽에 5초쯤 비추고, 다음부터는 메뉴의 조작 보기에서 본다.
const TUBE={loading:['동그라미 뒤로','Esc 뒤로'],list:['X 보기, 세모 검색, 동그라미 뒤로','Enter 보기, / 검색, Esc 뒤로'],search:['십자키로 글자를 고르고 X, 세모 검색, 동그라미 뒤로','글자를 치고 Enter, Esc 뒤로'],
  watch:['X 멈춤, ← → 10초, 네모 자막, SHARE 캐릭터$, 동그라미 뒤로','Enter 멈춤, ← → 10초, P 캐릭터$, Esc 뒤로'],ask:['X로 골라요. 동그라미 뒤로','Enter로 골라요. Esc 뒤로'],lost:['연결을 기다리고 있어요. 동그라미 뒤로','연결을 기다리고 있어요. Esc 뒤로']}
const tubeKeys=()=>(/^X로 검색|X로 다시 찾기$/.test(tubeAt.message)?['X 검색, 동그라미 뒤로','Enter 검색, Esc 뒤로']:TUBE[tubeAt.view])?.[+!remote.pad().connected].replace('$',pal||localStorage.getItem('stay')==='1'?' 움직이기(길게 숨기기)':' 부르기')||''
let tubeSeen=''
function tubeHint(){
  if(!tube||at!=='video'||tubeAt.view===tubeSeen||!/list|search|watch/.test(tubeAt.view)) return
  tubeSeen=tubeAt.view;wake();if(guideOn()&&!pal?.on) palSay(tubeKeys(),5,930)
}
function padTube(p){
  const names=padButtons(),hit=n=>names.includes(n)&&!before.includes(n);if(p.options) return visit('pause')()
  const go=p.confirm?'ok':p.back?'back':['up','down','left','right'].find(k=>p[k])||(hit('triangle')?'search':hit('square')?'captions':hit('r1')&&performance.now()-palOff>700?'next':'')
  before=names;if(go) tubeSend(go,p.again&&!!p[go])
}
// 누르고 있어서 이어진 이동(again)은 목록과 자판에서만, 앞의 것이 끝난 다음에 보낸다. 밀려 쌓이면 손을 놓아도 계속 움직인다.
let sending=0,palOff=-1e9 // palOff: 조이스틱이 캐릭터에게서 영상으로 돌아온 때. 빛을 던지던 R1이 다음 영상으로 넘기지 않게 잠깐 막는다
function tubeSend(key,again){
  if(again&&(sending||!/list|search/.test(tubeAt.view))) return
  sending++;Promise.resolve(tube.input(key,again)).catch(()=>{}).finally(()=>{sending--})
}
async function youtubeStart(){
  if(!await need('youtube')) return
  if(at!=='video') go('video')
  if(setup&&!sessionStorage.getItem('tube-old')) return location.assign('setup.html')
  if(await openTV()||at!=='video') return
  go('video');youtube=true;opened=false;player.stop()
  // 해 본 사람은 안내를 다시 넘기지 않게 바로 연다. 안내는 유튜브 창 옆에 그대로 보인다.
  if(localStorage.getItem('tube')&&navigator.userActivation.isActive) openTube()
  render()
}
let opened=false
function openTube(){
  const w=Math.round(screen.availWidth*.5),h=screen.availHeight-60
  if(!window.open('https://www.youtube.com/','beamyoutube',`popup,width=${w},height=${h},left=${screen.availLeft+screen.availWidth-w},top=${screen.availTop}`)) throw Error('유튜브 창이 막혔어요. 주소창 오른쪽에서 팝업을 허용하세요.')
  opened=true;render()
}
video.ontimeupdate=()=>{
  if(!recent||input!==video||video.srcObject) return
  recent.time=video.currentTime
  if(Math.floor(video.currentTime)%5===0&&recent.kept!==Math.floor(video.currentTime)){recent.kept=Math.floor(video.currentTime);save('recent',recent)}
  const s=el('floor').querySelector('[data-id=seek]')
  if(s&&document.activeElement!==s) s.value=video.currentTime
  const c=el('floor').querySelector('[data-id=clock]');if(c) c.textContent=clock(video.currentTime)+' / '+clock(video.duration)
}
video.onplay=video.onpause=video.onended=()=>at==='video'&&render()

/* 비추기 창 */
let opening=null,bye=false // bye: 끝내는 중
const openWall=()=>{if(!opening){opening=raising();if(at==='home') render()}return opening}
const raising=async()=>{
  try{
    if(!connected()){win=await openBeam();win.addEventListener('resize',resized)}
    if(place!=='real') await usePlace('real')
    if(screen.isExtended) localStorage.setItem('raised','1')
    aim();showPhoto()
    if(at==='play'&&!game) enter()
    say('')
    render()
  }catch(e){opening=null;if(at==='home') render();throw e}finally{opening=null}
}
// 프로젝터가 잡혀 있으면 묻지 않고 창을 띄운다. 크롬이 막으면 다음에 아무 데나 누를 때 띄운다.
async function relay(){win?.close();win=null;here=false;await raise()}
const reach=()=>{if(!bye&&place==='real'&&screen.isExtended&&!connected()) raise().catch(()=>{})}
async function raise(){await openWall();if(strayed=astray()) return at==='fix'?render():go('home');if(connected()&&(at==='home'||at==='measure')&&screen.isExtended&&(link?.state==='open'||(!wall&&!localStorage.getItem('plain')))) shoot()}
/* 프로젝터 찾기. 꽂혔는데 복제나 PC 전용이면 한 번 스스로 확장으로 바꾼다. */
// 유튜브 리모컨(extension 폴더의 확장)이 있으면 프로젝터 창도 그것이 옮겨 주므로 크롬의 허락을 말하지 않는다.
let ours=false,setup=false // setup: 전용 크롬인데 리모컨이 아직 없다
handsReady.then(async r=>{ours=r;if(!ours) setup=!!(await fetch('/api/browser/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()).catch(()=>({}))).ok;if(at) render()})
let plugged=false,widened=false,down=false
async function seek(force){
  if(screen.isExtended||document.hidden) return
  const was=plugged+'|'+down;down=false
  const got=await fetch('/api/display').catch(()=>{down=true}).then(r=>r?.json()).catch(()=>null)||{}
  if(force&&down) throw Error(OFF)
  plugged=got.connected>1;if(!plugged) widened=false
  if((force||(plugged&&!widened))&&!got.extended){widened=true;const done=await tell('display/extend').catch(()=>({}));if(force&&!done.ok) throw Error(done.message||'화면을 나누지 못했어요. Windows 키와 P를 함께 누르고 ‘확장’을 고르세요')}
  if(was!==plugged+'|'+down&&(at==='home'||at==='fix')) render()
}
// 윈도우에 묻는 일이 가볍지 않아서 첫 화면에서만 자주 본다.
const seeking=async()=>{await seek().catch(()=>{});setTimeout(seeking,at==='home'||at==='fix'?5000:20000)}
addEventListener('click',e=>{if(!e.target.closest?.('[data-id=virtual],[data-id=wall],[data-id=youtube],[data-id=share],[data-id=file],[data-id=resume],[data-id=fix-wall],[data-id=relay],[data-id=focus]')) reach()})
// 비추기 창을 새로 고치면 그 창이 준비되자마자 부른다.
window.beamReady=()=>{aim();win?.addEventListener?.('resize',resized)}
// 창 안의 단추를 따로 누르지 않아도, 조종 창에서 다음에 누르는 순간 벽에 가득 채운다.
addEventListener('click',()=>setTimeout(()=>{if(loose()) fill()}))
// 벽에 비출 곳이 없어지면 공유를 끝낸다.
function lost(text){
  if(video.srcObject) player.stop()
  else video.pause()
  endShoot();game?.quit()
  if(win&&!win.closed) win.close()
  win=null;here=youtube=false;go('home');say(text);render()
}
let extended=screen.isExtended,slid=false
setInterval(()=>{
  if(win?.closed) return lost('비추기 창이 닫혔어요. ‘벽에 화면 띄우기’를 누르면 다시 이어져요')
  const was=strayed,slack=slid;strayed=astray();slid=loose()
  if(slid&&!slack) fill();else if(slid!==slack) render()
  if(was===strayed) return
  if(strayed) endShoot() // 노트북에 뜬 무늬를 찍게 두지 않는다
  render();if(!strayed) safely(raise)()
},1000)
// 빠지고 꽂히는 일은 차례로 하나씩 처리한다. 알림을 놓쳐도 1초마다 다시 본다.
let turn=Promise.resolve()
const follow=()=>{turn=turn.then(settle).catch(console.warn)}
setInterval(follow,1000)
screen.addEventListener?.('change',follow)
async function settle(){
  await opening?.catch(()=>{}) // 창을 띄우는 도중에 빠져도 놓치지 않는다
  if(extended===screen.isExtended) return
  extended=screen.isExtended
  if(!extended&&place==='real'){
    lost('');await usePlace('virtual');say('프로젝터 선이 빠졌어요. 다시 꽂으면 저절로 찾아요');render()
    if(!wall) safely(practice)()
  }else if(extended){if(place==='virtual') await usePlace('real');say('');go('home');reach()}
}

/* 화면마다 */
// 놀이 도중에 다른 곳으로 가면 멈춰 두고, 방이 그대로면 돌아왔을 때 이어 한다.
const roomKey=()=>[place,JSON.stringify(decor.items),String(wall?.map.pos)].join('|')
function leave(){
  if(!game||mode.id==='free'||game.over) return game?.quit()
  game.pause(true);game.room=roomKey()
}
function go(next){
  if(next!=='video'){
    if(gameSession)leaveGame(gameSession)
    gamesOpen=false
  }
  const from=at;who=null;pausedFilm=false;if(next!==at) said='' // 앞 화면에서 한 말은 두고 간다
  if(at==='video'&&next!=='video') video.pause() // 공유는 이어 두되, 안 보이는 영상은 그리지 않는다
  if(next!=='video') document.body.classList.remove('quiet')
  if(next!==at){draft=picked=tip=face=null;tray='';adding=false;zoom=1;fine=false;if(at==='play') leave();if(next==='play'&&game&&game.room!==roomKey()) game.quit()}
  if(next!=='video'){palGone();youtube=false;if(tube) player.stop()}
  if(next!=='measure'&&next!=='video') wanted=''
  if(next!=='measure'){endShoot();raw=false}
  if(next!=='fix') focusing=false
  at=next;if(next==='video'&&video.srcObject) video.play().catch(()=>{})
  if(location.hash.slice(1)!==next) history.pushState(null,'','#'+next)
  aim();if(next==='play'&&ready()) game?game.pause(false):enter()
  if(from!==next&&next==='home') kept.home='home-'+from
  render();if(next!=='play'&&boardOn()) lead(kept[next])
}
let work=null
// 옆 벽이 물러나는 동안 바닥 선도 함께 다시 긋는다.
function glide(until){planes();if(performance.now()<until) requestAnimationFrame(()=>glide(until))}
function render(){
  fresh=false
  document.body.dataset.at=at
  const near=at==='measure'||at==='fix'||at==='decor'||at==='play'||(at==='video'&&(!!input||youtube))
  document.body.classList.toggle('work',near)
  document.body.classList.toggle('on',!!(place==='virtual'?map:connected()))
  if(work===near||work===null) planes();else glide(performance.now()+450)
  work=near
  const menu=el('menu')
  if(!menu.children.length){
    menu.append(html('<b>빔control</b>'),...SCREENS.map(([id,name])=>button('go-'+id,name,()=>{say('');go(id)},'')),button('go-options','옵션',visit('opts')))
    menu.querySelectorAll('button').forEach(b=>b.className='')
  }
  menu.querySelectorAll('button').forEach((b,i)=>SCREENS[i]?.[0]===at?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'))
  el('menu').inert=!!who;document.body.classList.toggle('menuing',!!who)
  el('status').textContent=said||factLine()
  stage.classList.toggle('aim',!!draft)
  const aside=at!=='video'&&!!video.srcObject;el('sharing').hidden=!aside;document.body.classList.toggle('sharing',aside)
  if(aside&&!el('sharing').children.length) el('sharing').append(html('<span>다른 창을 공유하고 있어요</span>'),button('unshare','공유 끄기',()=>{player.stop();youtube=false;render()}))
  if(who&&(at!=='play'||ready())) menus();else screens[at]()
  lineUp()
  if(remote.pad().connected&&byMenu()&&!padList().includes(document.activeElement)){document.body.classList.add('padnav');lead(kept[who||at])}
}
// 조이스틱이 단추를 고르는 화면인지. 놀이, 영상, 점 옮기기에서는 다른 일을 한다.
const byMenu=()=>!!who||!(at==='play'&&game||at==='video'&&input||at==='measure'&&fine&&wall&&!busy&&!shooting||at==='decor'&&ready()&&(draft||holding()&&act==='fit'&&doomed!==picked))
function lineUp(){
  const old=document.activeElement?.dataset?.id,had=el('points').contains(document.activeElement),box=[]
  const seg=(pts,cls='')=>pts.length>1?`<path class="${cls}" d="M${pts.map(p=>toStage(p).join(' ')).join('L')}"/>`:'',shape=({kind,pts,faces},cls)=>edges(kind,pts,false,faces).map(l=>seg(l,cls)).join('')
  let art=''
  if(at==='measure'&&wall&&!busy&&fine){
    const dots=wallDots();dots[bent]?.classList.add('now');const g=grid(type),xy=dots.map(d=>[d.style.left,d.style.top].map(v=>parseFloat(v)/100))
    xy.forEach((p,i)=>{for(const k of [i%g.cols<g.cols-1&&i+1,i+g.cols]) if(k&&xy[k]) art+=`<path d="M${p.join(' ')}L${xy[k].join(' ')}"/>`})
    box.push(...dots)
  }
  if(at==='video'&&input) box.push(...screenHandles())
  if(at==='decor'){
    if(!draft&&place==='virtual'&&!decor.items.length&&wall) art=demo(wall.rect).map(([kind,pts])=>shape({kind,pts},'soft')).join('')
    if(over&&!draft&&over!==picked){const i=decor.items.find(i=>i.id===over);if(i) art+=shape(i,'soft')}
    if(draft){
      art=edges(draft.kind,[...draft.pts,draft.at],true).map(l=>seg(l)).join('')
      box.push(...draft.pts.map(p=>{const d=html('<i class="dot now"></i>'),[x,y]=toStage(p);d.style.left=x*100+'%';d.style.top=y*100+'%';d.style.scale=.6;return d}))
      const c=html('<i class="cursor"></i>'),[x,y]=toStage(draft.at);c.style.left=x*100+'%';c.style.top=y*100+'%';box.push(c)
    }else{
      const item=holding()
      if(item&&act==='fit'){
        art+=shape(item)
        box.push(...item.pts.map((p,i)=>{
          let moved=false
          const d=dot(KINDS[item.kind].steps[i]||`${i+1}번째 꼭짓점`,p,(dx,dy,end)=>{
            decor.move(item.id,i,p[0]+dx,p[1]+dy,moved);moved=true
            if(end){if(!keyed&&decor.stick(item.id,i,.014/zoom,viewRatio())){tip=null;say('꼭짓점이 붙었어요. 이제 함께 움직여요')}saveDecor();render()}
          })
          d.addEventListener('focus',()=>{tip=i});d.classList.toggle('now',tip===i);return d
        }))
        if(adding) box.push(...rims(item,viewRatio()).map(e=>{
          const [a,b]=[e.p,e.q],b2=button('extend-'+e.id,'+',()=>extend(e.id),'plus',{ariaLabel:'이 변에 면 덧붙이기'}),[x,y]=toStage([(a[0]+b[0])/2,(a[1]+b[1])/2]);b2.style.left=x*100+'%';b2.style.top=y*100+'%';return b2
        }))
      }else if(item&&face!==null&&item.faces?.[face]) art+=seg([...facesOf(item)[face].pts,facesOf(item)[face].pts[0]],'soft')
      for(const i of (tray||item?[]:decor.items)){
        const b=button('item-'+i.id,`${KINDS[i.kind].name}${i.kind==='mask'?'':': '+wornName(i)}`,()=>hold(i.id))
        b.className='tag'
        const xs=i.pts.map(p=>p[0]),[x,y]=toStage(i.pts.length?[(Math.min(...xs)+Math.max(...xs))/2,Math.max(...i.pts.map(p=>p[1]))+(i.kind==='shelf'?.03:0)]:[.47,.86])
        b.style.left=x*100+'%';b.style.top=Math.min(.93,y)*100+'%';box.push(b)
      }
    }
  }
  lines.innerHTML=art
  el('points').replaceChildren(...box)
  if(had) [...box].find(b=>b.dataset.id===old)?.focus()
}
// 벽에 놓인 화면을 끌어 옮기고 모서리로 키운다. 비율은 그대로 둔다.
function screenHandles(){
  const now=fit(placeRect(),filled()),[x,y,w,h]=now,ratio=w/h
  const lay=(b,[a,c,d,e])=>{const [l,t]=toStage([a,c]),[R,B]=toStage([a+d,c+e]);Object.assign(b.style,{left:l*100+'%',top:t*100+'%',width:(R-l)*100+'%',height:(B-t)*100+'%'})}
  const apply=(rect,end)=>{lay(body,rect);if(end) return setSpot({mode:'own',rect});spot={mode:'own',rect};aim(2)}
  const body=dot('화면',[x,y],(dx,dy,end)=>apply([Math.max(0,Math.min(1-w,x+dx)),Math.max(0,Math.min(1-h,y+dy)),w,h],end))
  body.className='mover';body.title='끌어서 옮기기';lay(body,now)
  const corners=[[0,0,'왼쪽 위'],[1,0,'오른쪽 위'],[0,1,'왼쪽 아래'],[1,1,'오른쪽 아래']].map(([a,b,name])=>dot('화면 '+name+' 모서리',[x+a*w,y+b*h],(dx,dy,end)=>{
    const roomX=a?1-x:x+w,roomY=b?1-y:y+h
    const W=Math.max(.12,Math.min(roomX,roomY*ratio,w+(a?dx:-dx)/2+(b?dy:-dy)*ratio/2)),H=W/ratio
    apply([a?x:x+w-W,b?y:y+h-H,W,H],end)
  }))
  return [body,...corners]
}
function panel(cls,...nodes){el('panel').onscroll=null;nodes=nodes.filter(Boolean);const p=el('panel');p.hidden=!nodes.length;p.className=cls;put(p,...nodes)}

const watch=()=>gamesOpen?gameRows():[
  row('youtube','유튜브 보기','PC에 영상이 없어도 돼요',youtubeStart),
  recent&&row('resume',recent.name+' 이어 보기',clock(recent.time)+'부터',resume),
  row('share','다른 창 보기','열어 둔 프로그램',()=>{youtube=false;return share()}),
  row('file','내 영상 파일 열기','사진도 돼요',openFile),
  row('games','게임 하기','Steam · Epic',gameList)
]
// 처음 화면은 이어지기 전이나 뒤나 같은 차례다. 새 화면은 SCREENS에 더하면 여기와 벽에 함께 나온다.
const HOME={video:()=>'유튜브, 내 영상',decor:()=>'물건에 그림을 입혀요',play:()=>game?.paused?`하던 ${nameOf(mode.id)[0]} 이어 하기`:'캐릭터가 방을 돌아다녀요',measure:()=>place!=='real'?'':!wall?'아직 안 맞췄어요':odd()?'다시 맞추세요':'',fix:()=>''}
const homeRows=()=>rows(...SCREENS.slice(1).map(([id,name])=>row('home-'+id,name,HOME[id](),()=>{say('');go(id)})),row('home-options','옵션','소리, 진동, 캐릭터',visit('opts')),row('home-quit','끝내기','',()=>{
  doubt={title:'빔control을 끝낼까요?',keep:'계속 쓰기',label:'끝내기',from:null,fn(){bye=true;sessionStorage.setItem('bye','1');location.replace('bye.html')}};visit('sure')()
}))
const toVirtual=label=>button('virtual',label,async()=>{win?.close();win=null;await usePlace('virtual');say('');go('home')})
const screens={
  home(){
    const real=place==='real'
    if(astray()) return stray()
    if(!connected()&&(real||!screen.isExtended)) return waiting(real)
    panel('menu',html(`<h1>무엇을 할까요?</h1>`),homeRows())
    put(el('floor'),
      real&&(!wall||odd())&&button('photo-fit',wall?'사진으로 다시 맞추기':'사진 한 장으로 평평하게',shoot,'main'),
      real?toVirtual('가상 방에서 보기'):button('real','벽에 띄우기',raise),
      padView(true))
  },
  measure(){
    const f=el('floor'),real=place==='real',back=real&&!screen.isExtended&&toVirtual('가상 방으로 돌아가기');panel('')
    if(astray()) return stray()
    if(busy&&!real) return put(f,todo('가상 벽에 맞추는 중이에요'))
    if(real&&!connected()) return put(f,todo('벽에 화면을 먼저 띄우세요'),button('wall','벽에 화면 띄우기',raise,'main'),toVirtual('가상 방으로 돌아가기'))
    if(shooting) return steps(f)
    if(!wall) return put(f,real?button('photo-fit','사진 한 장으로 평평하게',shoot,'main'):button('run','벽에 맞추기',practice,'main'),button('hand','손으로 맞추기',byHand),back)
    const kinds=html(`<label>맞출 점<select data-id="type"><option value="2">네 귀퉁이</option><option value="3">9개</option><option value="5">25개</option><option value="fold">꺾인 모서리</option></select></label>`)
    kinds.lastElementChild.value=type;kinds.lastElementChild.onchange=e=>{type=e.target.value;lineUp()}
    const good=button('good','반듯해요',wallDone,'main'),rerun=real&&button('rerun','다시 찍기',shoot),compare=!wall.flat&&button('raw',raw?'맞춘 뒤 보기':'맞추기 전 보기',()=>{raw=!raw;aim();render()},'',{ariaPressed:raw})
    const undo=(wall.edits.length||from)&&button('undo','되돌리기',()=>{wall.edits.pop();rebuild();keepWall();render()})
    if(!fine) return put(f,todo(raw?'맞추기 전 모습이에요':'바둑판이 반듯한가요?'),good,compare,rerun,real&&!wall.flat&&button('turn','거꾸로면 돌리기',flipWall),back,button('fine','모양 다듬기',()=>{fine=true;raw=false;aim();bent=0;type='2';say('귀퉁이 점을 끌거나 방향키, 조이스틱으로 조금씩 옮기세요');render()},'end'))
    const check=(id,label,on,fn)=>{const l=html(`<label><input type="checkbox" data-id="${id}">${label}</label>`),c=l.firstElementChild;c.checked=on;c.onchange=safely(async()=>{localStorage.setItem(id,c.checked?'1':'0');await fn(c.checked)});return l}
    put(f,good,undo,rerun,kinds,
      !wall.flat&&check('tint','벽 색 맞추기',tint,on=>{
        tint=on;aim();say(!on?'벽 색 맞추기를 껐어요':wall.map.gain?'얼룩진 벽 색을 지워서 비춰요':'벽 색을 믿을 만큼 재지 못해 원래 색으로 비춰요')}))
  },
  video(){
    const f=el('floor')
    if(!input&&youtube){
      panel('guide',html('<h1>유튜브를 벽에 이어요</h1>'),html(`<ol><li${opened?'':' class="now"'}>‘유튜브 열기’를 누르면 옆에 유튜브 창이 떠요.</li><li${opened?' class="now"':''}>여기서 ‘유튜브 고르기’를 누르고 YouTube, ‘공유’를 차례로 눌러요.</li><li>유튜브 창에서 영상을 고르고 <b>F</b>를 누르면 영상만 벽에 나와요.</li></ol>`),html(`<svg viewBox="0 0 420 230" role="img" aria-label="탭 목록에서 유튜브를 누르고 공유를 누르는 그림"><rect width="420" height="230" rx="8" fill="#122020"/><g fill="#4b5a52"><rect x="20" y="24" width="70" height="11" rx="5"/><rect x="118" y="24" width="50" height="11" rx="5"/><rect x="196" y="24" width="86" height="11" rx="5"/><rect x="50" y="64" width="112" height="9" rx="4"/><rect x="50" y="132" width="128" height="9" rx="4"/><rect x="50" y="160" width="86" height="9" rx="4"/><rect x="20" y="60" width="17" height="17" rx="3"/><rect x="20" y="128" width="17" height="17" rx="3"/><rect x="20" y="156" width="17" height="17" rx="3"/><rect x="232" y="56" width="168" height="112" rx="4"/></g><rect x="20" y="41" width="70" height="3" fill="#f6ddb0"/><rect x="12" y="86" width="204" height="34" rx="4" fill="#f6ddb0"/><rect x="20" y="95" width="17" height="16" rx="3" fill="#c4664f"/><path d="M26 99l7 4-7 4Z" fill="#f6ddb0"/><text x="48" y="109" font-size="16" fill="#33230d">YouTube</text><rect x="308" y="186" width="92" height="30" rx="4" fill="#f6ddb0"/><text x="354" y="207" font-size="16" text-anchor="middle" fill="#33230d">공유</text></svg>`))
      return put(f,opened?button('take','유튜브 고르기',share,'main'):button('open','유튜브 열기',openTube,'main'),opened&&button('open','다시 열기',openTube),setup&&button('setup','조이스틱으로 보기 준비',()=>location.assign('setup.html')),button('back','다른 것 보기',()=>{youtube=false;render()}),null)
    }
    if(gameSession){panel('');return put(f,todo('SHARE + OPTIONS 1.5초로 돌아가기'),button('returnGame','돌아가기',()=>leaveGame(gameSession)))}
    if(!input){
      panel('menu',html(gamesOpen?'<h1>게임 하기</h1>':'<h1>뭘 볼까요?</h1>'),rows(...watch()))
      return put(f,place==='real'&&!connected()&&button('wall','벽에 화면 띄우기',openWall))
    }
    panel('')
    if(tube) return put(f,todo(''),button('menu','메뉴',visit('pause')),html(`<p class="hint">${tubeKeys()}</p>`)),f.querySelector('.todo').textContent=tubeTold()
    const film=input===video&&!video.srcObject,stop=button('other',film||input!==video?'다른 영상':'그만 비추기',()=>{player.stop();youtube=false;say('');render()})
    const both=wall?[pick('avoid','물건 피하기'),pick('full','벽 가득')]:[] // 맞추지 않은 벽은 어디에 물건이 있는지 모른다
    if(dim) return put(f,todo('검은 화면만 들어와요. 영상을 틀었는지 보세요'),input===video&&video.srcObject?button('switch','다른 창 고르기',share,'main'):null,stop,html('<p class="hint">넷플릭스처럼 막아 둔 영상은 못 비춰요</p>'))
    if(!film) return put(f,todo(input===video?(youtube?'유튜브가 벽에 나오고 있어요':'고른 창이 벽에 나오고 있어요'):'사진이 벽에 나오고 있어요'),stop,...both,input===video&&button('switch','다른 탭 고르기',share))
    const seek=html(`<label class="grow"><input type="range" data-id="seek" aria-label="볼 곳" min="0" max="${video.duration||0}" step="1"><span data-id="clock"></span></label>`)
    seek.firstElementChild.value=video.currentTime;seek.firstElementChild.oninput=e=>{video.currentTime=e.target.value}
    seek.lastElementChild.textContent=clock(video.currentTime)+' / '+clock(video.duration)
    const sound=html('<label>소리<input type="range" data-id="sound" min="0" max="5" step="1" style="width:6rem"></label>')
    sound.lastElementChild.value=volume();sound.lastElementChild.oninput=e=>setVolume(+e.target.value)
    put(f,button('play',video.ended?'처음부터 보기':video.paused?'이어 보기':'멈추기',()=>video.paused?video.play():video.pause(),'main'),seek,sound,...both,stop)
  },
  decor(){
    panel('');frameUp()
    const f=el('floor'),pad=remote.pad().connected,undo=button('undo','되돌리기',()=>{if(draft?.pts.length) draft.pts.pop();else if(draft) draft=null;else{decor.undo();if(!holding()) picked=null;tip=face=null;saveDecor()}render()},'',{disabled:!draft&&!decor.canUndo})
    if(!ready()) return put(f,...notYet('decor'))
    if(draft){
      const {kind,pts}=draft,steps=KINDS[kind].steps,n=pts.length,free=!!KINDS[kind].min
      return put(f,todo(free?`${kind==='mask'?'가릴 곳의 ':''}모서리를 차례로 누르세요 (${n}개)`:`벽에서 ${steps[n]}${/끝$/.test(steps[n])?'을':' 모서리를'} 누르세요 (${n+1}/${steps.length})`),
        free&&n>=3&&button('close','모양 닫기',finish,'main'),undo,button('pin','십자 자리에 찍기',pin),button('quit','그만두기',()=>{draft=null;render()}),
        html(`<p class="hint">${pad?'스틱으로 옮기고 X로 찍어요, 동그라미 되돌리기'+(free&&n>=3?', 네모로 끝내기':''):'방향키는 한 칸, Shift와 함께면 크게'}</p>`))
    }
    const item=holding(),gone=item&&button('delete','지우기',()=>{doomed=item.id;render()})
    if(item&&doomed===item.id) return put(f,todo(`이 ${KINDS[item.kind].name}, 지울까요?`),button('keep','그대로 두기',()=>{doomed=null;render()},'main'),button('delete-yes','지우기',()=>{decor.remove(item.id);doomed=picked=tip=face=null;saveDecor();render()}))
    if(item&&act==='fit') return put(f,todo('비친 모눈의 꼭짓점을 물건에 맞추세요'),
      button('next',item.kind==='mask'?'다 맞췄어요':'다음: 입히기',()=>{adding=false;tip=null;zoom=1;say('');if(item.kind==='mask') picked=null;else{act='wear';if(!item.skin&&!sceneOf(item)&&!item.faces?.some(f=>f.skin)){decor.look(item.id,{skin:'wrap'},{more:true});saveDecor()}}render()},'main'),undo,
      rims(item,viewRatio()).length>0&&button('extend',adding?'그만 붙이기':'면 덧붙이기',()=>{adding=!adding;render()},'',{ariaPressed:adding}),
      button('zoom',zoom>1?(zoom>2?'전체 보기':'더 크게 보기'):'크게 보기',()=>{zoom=zoom>=4?1:zoom*2;render()}),gone,
      html(`<p class="hint">${pad?`스틱으로 옮기고 X 다음 점, ${item.kind==='mask'?'네모 다 맞췄어요':'네모로 넘어가서 입히기'}, 세모 면 붙이기`:'방향키 한 칸, Shift 크게'}</p>`))
    if(item){
      wardrobe(item)
      const k=decor.items.indexOf(item)
      return put(f,button('done','다 됐어요',()=>{picked=tip=face=null;brief('저절로 저장했어요');render()},'main'),undo,!!item.pts.length&&button('refit','모양 맞추기',()=>{act='fit';tip=0;render()}),
        k<decor.items.length-1&&button('front','앞으로',()=>{decor.order(item.id,1);saveDecor();render()}),k>0&&button('rear','뒤로',()=>{decor.order(item.id,-1);saveDecor();render()}),gone,
        html(`<p class="hint">${pad?'L1 R1로 바꿔 입히고, 동그라미로 끝내요':'고르면 바로 입혀져요'}</p>`))
    }
    if(tray==='mood') return put(f,todo('어떤 방으로 바꿀까요?'),...MOODS.map(m=>button('mood-'+m.id,m.name,()=>{decor.dress(m.scenes,MOOD_SKIN[m.id]||'flow');saveDecor();render()})),undo,button('close','다 골랐어요',()=>{tray='';render()},'main'))
    const virtual=place==='virtual'&&!decor.items.length
    if(tray==='add'||(!decor.items.length&&!virtual)){
      shapes()
      return put(f,todo('물건을 닮은 모양을 고르세요'),decor.items.length||place==='virtual'?button('close','돌아가기',()=>{tray='';render()}):decor.canUndo&&undo)
    }
    if(virtual) return put(f,todo(pad?'예시로 채우거나 모양을 골라 보세요':'벽에서 물건을 눌러 보세요'),button('demo','예시로 채워 보기',()=>{fillDemo();render()},'main'),button('add','모양 고르기',()=>{tray='add';render();lead('add-frame')}),decor.canUndo&&undo)
    put(f,todo(pad?'십자키를 위로 올려 물건을 고르고 X로 고쳐요':'벽에서 물건을 눌러 고쳐요'),button('add','물건 더하기',()=>{tray='add';render();lead('add-frame')}),button('mood','방 분위기 바꾸기',()=>{tray='mood';render()}),undo,button('toplay','놀이로 가기',()=>go('play'),'main end'))
  },
  fix(){
    const lost=astray(),on=connected()&&!lost,pad=remote.pad(),f=el('floor')
    if(focusing) {panel('');return put(f,todo('프로젝터의 초점 고리를 돌려 글자가 또렷해지게 하세요'),button('focus-done','또렷해졌어요',()=>{focusing=false;aim();render()},'main'))}
    const line=(good,name,text,...fix)=>{const li=html(`<li class="${good?'good':''}"><b>${name}</b><p></p></li>`);li.querySelector('p').textContent=text;li.append(...fix.filter(Boolean));return li}
    const list=html('<ul class="checks"></ul>');list.append(
      line(on,'프로젝터',on?'벽에 나오고 있어요. 흐리면 초점을 맞추세요':lost?(ours?'노트북에 떠 있어요. 다시 띄우세요':barred?'노트북에 떠 있어요. 주소창 왼쪽 그림에서 ‘창 관리’를 켜고 다시 띄우세요':'노트북에 떠 있어요. 다시 띄우고 크롬이 물으면 ‘허용’을 누르세요'):place==='real'||screen.isExtended?'찾았어요. 아직 벽에 띄우지 않았어요':plugged?'꽂혔지만 노트북과 같은 화면만 나와요':'보이지 않아요. 선을 끝까지 꽂고 프로젝터를 켜세요',
        lost?button('relay','다시 띄우기',relay):on?button('focus','초점 맞추기',()=>{focusing=true;aim();render()}):place==='real'||screen.isExtended?button('fix-wall','벽에 띄우기',async()=>{await raise();if(at==='fix') render()}):button('fix-seek',plugged?'화면 나누기':'다시 찾기',async()=>{await seek(true);await wait(1500);if(!screen.isExtended) say(plugged?'화면을 나누라고 윈도우에 알렸어요. 잠깐 기다려 주세요':'아직 안 보여요. 선과 프로젝터의 전원을 보고, 프로젝터 입력을 HDMI로 바꾸세요')})),
      line(place!=='real'||(wall&&!wall.flat&&!odd()),'벽 맞춤',place!=='real'?'가상 방은 저절로 맞춰져요':!wall?'아직 맞추지 않았어요':odd()?'맞출 때와 화면 모양이 달라요. 다시 맞추세요':wall.flat?'손으로만 맞췄어요':sure?'맞췄어요. 프로젝터나 자리를 옮겼으면 다시 맞추세요':'지난번 맞춤을 쓰고 있어요. 프로젝터를 옮겼으면 다시 맞추세요',place==='real'&&button('fix-fit',wall?'다시 맞추기':'맞추기',shoot)),
      line(phoneOk===true,'휴대폰',phoneOk===null?'QR로 이어서 사진을 받아요':phoneOk==='wait'?'보고 있어요':phoneOk===true?'이을 수 있어요. 휴대폰도 같은 와이파이여야 해요':phoneOk,button('fix-phone','확인하기',async()=>{
        phoneOk='wait';render();const got=await tell('phone/start').catch(()=>({}));if(!link) tell('phone/stop').catch(()=>{})
        phoneOk=got.url?true:got.message||!await alive()&&OFF||'이을 수 없어요. 사진을 직접 넣어 맞추세요';if(at==='fix') render()},'',{disabled:phoneOk==='wait'})),
      line(pad.connected,'조이스틱',pad.connected?pad.name+' 연결됨. '+(charge().help||charge().text):'선을 꽂거나 블루투스로 잇고 아무 단추나 누르세요. 없으면 자판으로 해도 돼요',
        pad.connected&&button('fix-rumble','떨어 보기',()=>remote.rumble?.(.6,300)),charge()?.fix&&button(...charge().fix)),
      line(heard,'소리',heard?'소리가 났어요. 다른 데서 났으면 작업 표시줄의 소리 그림에서 나올 곳을 고르세요':'눌러서 어디서 소리가 나는지 들어 보세요',button('fix-sound','소리 내 보기',beep)))
    panel('half fix',html('<h1>무엇이 안 되나요?</h1>'),list)
    put(f,button('home','처음으로',()=>go('home'),'main'),padView(false))
  },
  play(){
    if(!ready()){panel('');return put(el('floor'),...notYet('play'))}
    panel('')
    put(el('floor'),
      ...(mode.id==='free'||!game?[]:game.over?[todo(plain(game.over.title+(game.over.line?'. '+game.over.line:''))),button('again','한 번 더',()=>playMode(mode.id,mode.options),'main')]:[html('<p class="todo" data-id="hud"></p>')]),
      button('menu','메뉴',visit('pause')),
      padView(mode.id==='free'))
    if(game&&!game.over) hud(game.hud()||{})
  }
}
let focusing=false,phoneOk=null,heard=false
function beep(){
  const c=new AudioContext(),g=c.createGain();g.connect(c.destination);g.gain.setValueAtTime(.0001,c.currentTime)
  ;[523,659,784].forEach((hz,i)=>{const o=c.createOscillator(),t=c.currentTime+i*.22;o.frequency.value=hz;o.connect(g);g.gain.setTargetAtTime(.2,t,.02);g.gain.setTargetAtTime(.0001,t+.14,.04);o.start(t);o.stop(t+.3)})
  setTimeout(()=>c.close(),1500);heard=true;render()
}
// 초점용 화면. 가는 줄과 작은 글자가 또렷해지면 맞은 것이다.
function focusChart(){
  pen.fillStyle='#fff';pen.textAlign='center'
  for(const [x,y] of [[960,540],[240,200],[1680,200],[240,880],[1680,880]]){const R=x===960?230:130;for(let i=0;i<36;i+=2){pen.beginPath();pen.moveTo(x,y);pen.arc(x,y,R,i*Math.PI/18,(i+1)*Math.PI/18);pen.fill()}}
  for(const [x,y] of [[620,540],[1300,540]]) for(let i=0;i<12;i++) pen.fillRect(x-60+i*10,y-60,i<6?5:2,120)
  pen.font='64px "Gowun Dodum"';pen.fillText('글자가 또렷해질 때까지 초점 고리를 돌리세요',960,190);pen.font='30px "Gowun Dodum"';pen.fillText('이 작은 글자도 읽히면 다 맞은 거예요',960,900)
}
const hud=({text='',time})=>{text=plain(text);const p=el('floor').querySelector('[data-id=hud]');if(p) p.textContent=text+(time===undefined||time===null||text.includes('초')?'':' '+(typeof time==='number'?time.toFixed(1)+'초':time))}
const notYet=to=>place==='real'?[todo('벽에 화면을 먼저 띄우세요'),button('wall','벽에 화면 띄우기',openWall,'main'),toVirtual('가상 방으로 돌아가기')]:[todo(to==='play'?'벽에 맞추면 놀 수 있어요':'벽에 맞추면 물건을 꾸밀 수 있어요'),first(to)]
const fillDemo=()=>{decor.replace(demo(wall.rect));saveDecor()}
const first=to=>button('measure','벽에 맞추기',()=>{go('measure');wanted=to;return practice()},'main')
// 프로젝터가 이어지기 전의 첫 화면. 할 일은 하나만 크게 두고, 기다리는 동안 해 볼 것을 함께 보인다.
function stray(){
  strayed=true
  panel('',html('<h1>화면이 아직 노트북에 있어요</h1>'),html(`<p>${ours?'‘다시 띄우기’를 누르면 프로젝터로 보내요.':barred?'크롬 허락이 막혀 있어요. 주소창 왼쪽 그림을 누르고 ‘창 관리’를 켠 다음 ‘다시 띄우기’를 누르세요.':'‘다시 띄우기’를 누르고, 크롬이 물으면 ‘허용’을 누르세요.'}</p>`),
    rows(row('relay','다시 띄우기','프로젝터로 보내요',relay,'big')),html('<p>안 되면 새로 뜬 검은 창을 누르고 Windows 키와 Shift를 누른 채 → 를 누르세요. 창이 프로젝터로 넘어가면 저절로 이어져요.</p>'))
  put(el('floor'),button('here','노트북에 띄운 채로 쓰기',()=>{here=true;render()}),toVirtual('가상 방에서 보기'),padView(true))
}
function waiting(found){
  if(found&&opening){panel('menu',html('<h1>벽에 띄우는 중이에요</h1>'));return put(el('floor'),padView(true))} // 곧 바뀔 단추를 보이면 그 사이 누른 X가 묻힌다
  panel('menu',html(`<h1>${found?'프로젝터를 찾았어요':'프로젝터 선을 꽂아 주세요'}</h1>`),
    found?rows(row('wall','벽에 화면 띄우기',ours||localStorage.getItem('raised')?'':'크롬이 물으면 ‘허용’을 누르세요',raise,'big')):html(`<p>${down?OFF:plugged?'선은 꽂혔어요. 화면을 나누고 있어요.':'꽂고 켜면 저절로 찾아요. 그동안 이 방에서 먼저 해 볼 수 있어요.'}</p>`),
    homeRows())
  put(el('floor'),!found&&button('go-fix-now','꽂았는데 안 돼요',()=>go('fix')),found&&toVirtual('가상 방에서 보기'),padView(true))
}
function pick(mode,name){
  const none=mode==='avoid'&&!emptySpot(),[x,y,w,h]=mode==='avoid'?emptySpot()||[0,0,0,0]:wall.big
  const things=(decor.items.length?decor.items:place==='virtual'?demo(own()).map(([kind,pts])=>({kind,pts})):[]).filter(i=>i.kind!=='wall').map(({kind,pts})=>{
    const X=pts.map(p=>p[0]*96),Y=pts.map(p=>p[1]*54),a=Math.min(...X),b=Math.min(...Y);return `<rect class="o" x="${a}" y="${b}" width="${Math.max(...X)-a}" height="${Math.max(kind==='shelf'?3:0,Math.max(...Y)-b)}"/>`}).join('')
  const b=button('rect-'+mode,`<svg viewBox="0 0 96 54" aria-hidden="true">${things}<rect class="v" x="${x*96}" y="${y*54}" width="${w*96}" height="${h*54}"/></svg>${none?'빈 벽이 없어요':name}`,()=>{
    if(none) return say('물건을 다 피할 만큼 빈 벽이 없어요. 화면을 끌어서 원하는 곳에 두세요')
    say('');setSpot({mode})
  },'')
  b.className='pick';b.setAttribute('aria-pressed',spot.mode===mode&&!none)
  return b
}
// 사진을 기다리는 동안: 할 일 세 가지와, 어떻게 찍는지 그린 그림
function steps(f){
  const read=shooting==='read',open=link?.state==='open',stop=button('stop','그만두기',()=>{endShoot();wall?render():go('home')})
  const skip=!read&&!wall&&button('plain','맞추지 않고 쓰기',()=>{localStorage.setItem('plain','1');go('home')})
  if(loose()&&!read){
    panel('half phone',html('<h1>벽 화면이 가득 차지 않았어요</h1>'),html('<p>제목줄이나 작업 표시줄이 보이면 벽을 제대로 맞출 수 없어요. 아래를 누르면 가득 차요.</p>'))
    return put(f,button('fill','벽에 가득 채우기',fill,'main'),stop,skip)
  }
  if(qrOn()&&!read){
    const box=html('<div class="qr"></div>');box.append(link.url?qr(560):html('<p>QR을 준비하고 있어요.<br>10초쯤 걸려요</p>'))
    panel('half phone',html('<h1>휴대폰 카메라로 QR을 찍으세요</h1>'),html('<div class="beside"><ol><li class="now">QR을 비추면 나오는 주소를 누르세요. 벽에도 같은 QR이 있어요.</li><li>휴대폰에서 ‘사진 찍기’를 누르고 벽을 찍으세요.</li><li>벽 화면이 저절로 평평해져요.</li></ol></div>'),
      html(`<p class="how">휴대폰에서 안 열리면 노트북과 같은 와이파이인지 보세요. 윈도우가 물으면 ‘허용’을 누르세요.</p>`))
    el('panel').querySelector('.beside').prepend(box)
    return put(f,button('hand-photo','사진을 직접 넣기',()=>{part();link={state:'hand'};aim();render()}),stop,skip)
  }
  if(open){
    panel('half phone',html(`<h1>${read?'사진을 읽고 있어요':problem?'다시 찍어 주세요':'휴대폰에서 벽을 찍으세요'}</h1>`),problem?html('<p class="trouble" role="alert"></p>'):html(`<p>${read?'곧 벽이 평평해져요.':'볼 자리에 앉아서, 벽에 비친 무늬의 네 귀퉁이가 다 나오게 찍으세요. 다음 일은 휴대폰이 알려 줘요.'}</p>`))
    if(problem) el('panel').querySelector('.trouble').textContent=problem
    return put(f,!read&&button('choose','사진을 직접 넣기',picking),!read&&button('phone','QR 새로 띄우기',()=>join()),stop,skip)
  }
  panel('half photo',html('<h1>사진 한 장으로 평평하게</h1>'),html(`<div class="beside"><svg viewBox="0 0 300 210" role="img" aria-label="휴대폰을 가로로 들고, 벽에 비친 무늬의 네 귀퉁이가 다 나오게 찍는 그림"><rect x="6" y="6" width="288" height="198" rx="20" fill="#101f1e" stroke="#a99873" stroke-width="4"/><circle cx="276" cy="105" r="8" fill="none" stroke="#a99873" stroke-width="3"/><path d="M26 18H258V192H26Z" fill="#3d3532"/><defs><pattern id="tile" width="24" height="24" patternUnits="userSpaceOnUse"><path fill="#f7f3ea" d="M0 0h24v24H0z"/><path fill="#1b1512" d="M0 0h12v12H0zM12 12h12v12H12z"/></pattern></defs><path d="M58 52L230 42L222 160L64 168Z" fill="url(#tile)"/><g fill="none" stroke="#ffd98c" stroke-width="5"><circle cx="58" cy="52" r="13"/><circle cx="230" cy="42" r="13"/><circle cx="222" cy="160" r="13"/><circle cx="64" cy="168" r="13"/></g></svg>
  <ol><li${read?'':' class="now"'}>앉아서 볼 자리에서 벽의 무늬를 휴대폰으로 찍어요. 네 귀퉁이가 다 나와야 해요.</li><li${read?' class="now"':''}>찍은 사진을 넣어요. 여기로 끌어 놓거나, 복사해서 Ctrl+V를 눌러도 돼요.</li><li>읽자마자 화면이 평평해져요.</li></ol></div>`),
    problem?html('<p class="trouble" role="alert"></p>'):html(`<p class="how">${link?.message?link.message+'<br>':''}사진은 ‘휴대폰과 연결’ 앱에서 복사하거나 USB 선으로 가져오면 돼요.</p>`))
  if(problem) el('panel').querySelector('.trouble').textContent=problem
  put(f,read?todo('사진을 읽는 중이에요'):button('choose','사진 고르기',picking,'main'),!read&&button('phone','휴대폰으로 찍기',()=>join()),stop,skip)
}
/* 꾸미기: 모양 고르기, 꼭짓점 맞추기, 입힐 것 고르기 */
const SHAPES={frame:'M18 18H102V72H18Z',corner:'M16 24L60 12L104 24V66L60 78L16 66ZM60 12V78',box:'M22 30H74V76H22ZM22 30L44 14H96L74 30M96 14V58L74 76',round:'M60 12A33 33 0 1 1 59.9 12Z',free:'M24 30L58 12L98 28L88 70L40 76Z',shelf:'M12 44H108V52H12Z',window:'M18 12H102V78H18ZM30 24H90V66H30Z',wall:'M6 8H114V82H6Z',mask:'M24 30L58 12L98 28L88 70L40 76Z'}
const SHAPE_NAME={corner:['두 면 모서리','벽 모퉁이, 기둥'],box:['상자','앞면과 옆면'],frame:['네모','액자, 문, 책'],round:['둥근 것','시계, 접시'],free:['자유 모양','점을 찍어 그려요'],shelf:['선반','윗선만 찍어요'],window:['창틀','바깥과 안쪽'],wall:['벽 전체','배경으로 깔아요'],mask:['가리기','빛이 닿지 않게 해요']}
function shapes(){
  const before=place==='real'&&!decor.items.length&&(localStorage.getItem('decor-virtual')||'[]')!=='[]'
  panel('half shapes',html('<div class="things"></div>'),before&&html('<p>연습용 방에서 꾸민 것은 그대로 있어요. ‘처음’의 ‘가상 방에서 보기’에서 볼 수 있어요.</p>'))
  el('panel').firstElementChild.append(...Object.keys(SHAPES).filter(k=>k!=='wall'||!decor.items.some(i=>i.kind==='wall')).map(k=>{
    const b=button('add-'+k,`<svg viewBox="0 0 120 90" aria-hidden="true"><path class="${k}" fill-rule="evenodd" d="${SHAPES[k]}"/></svg><b>${SHAPE_NAME[k][0]}</b><small>${SHAPE_NAME[k][1]}</small>`,()=>begin(k));b.className='thing';return b
  }))
}
const MOOD_SKIN={winter:'knit',forest:'leaves',ocean:'water',attic:'check'}
// 이 물건에 입힐 수 있는 것 모두. 입히기 다음에 장면이 온다.
const outfits=(item,one)=>[...SKINS.filter(s=>!s.kinds||(!one&&s.kinds.includes(item.kind))).sort((a,b)=>!!b.kinds-!!a.kinds).map(s=>({skin:s.id,name:s.name})),...(one?[]:SCENES[item.kind]||[]).map(s=>({scene:s.id,name:s.name}))]
const wornSkin=i=>(face!==null&&i.faces?.[face]?.skin)||i.skin
const wornName=i=>SKINS.find(s=>s.id===(i.skin||i.faces?.find(f=>f.skin)?.skin))?.name||sceneOf(i)?.name||'아직 안 입힘'
const wears=(i,o)=>o.skin?wornSkin(i)===o.skin:!wornSkin(i)&&sceneOf(i)?.id===o.scene
function wear(item,o){
  if(o.skin) decor.look(item.id,{skin:o.skin,color:undefined},{face});else decor.scene(item.id,o.scene)
  saveDecor();render()
}
function hold(id){say('');picked=id;act='wear';face=tip=null;adding=false;zoom=1;if(holding()?.kind==='mask'){act='fit';tip=0}render()}
function extend(edge){
  const n=decor.extend(picked,edge,viewRatio());if(n===null) return
  tip=n;adding=false;saveDecor();say('새 면이 붙었어요. 꼭짓점을 물건 모서리에 맞추세요');render()
}
/* 입힐 것의 작은 그림. 무늬를 처음 그릴 때 잠깐 걸리므로 한 번에 하나씩 만든다. */
const shots=new Map(),queue=[]
function shot(item,o){
  const key=[item.kind,o.skin||o.scene,o.skin==='media'?item.media||'':''].join()
  if(!shots.has(key)){
    const c=page(400,250),k=item.kind,wide=400/250
    c.getContext('2d').fillRect(0,0,400,250);shots.set(key,c)
    const pts={corner:[[.08,.2],[.5,.06],[.92,.2],[.92,.8],[.5,.94],[.08,.8]],box:[[.1,.26],[.66,.26],[.66,.94],[.1,.94],[.9,.08],[.9,.76]],round:[[.5,.05],[.5+.45/wide,.5],[.5,.95],[.5-.45/wide,.5]],free:[[.1,.3],[.45,.05],[.9,.25],[.8,.85],[.3,.95]],shelf:[[.04,.62],[.96,.62]],window:[[.12,.06],[.88,.06],[.88,.94],[.12,.94],[.22,.18],[.78,.18],[.78,.82],[.22,.82]],wall:[],group:[[.1,.36],[.9,.36],[.9,.95],[.1,.95],[.24,.05],[.76,.05]]}[k]||[[.05,.06],[.95,.06],[.95,.94],[.05,.94]]
    queue.push(()=>draw(c.getContext('2d'),[{id:-1,kind:k,pts,...o,media:item.media,...(k==='group'&&{faces:[{role:'wall',at:[0,1,2,3]},{role:'roof',at:[4,5,1,0]}]})}],6,{photos,media:clip}))
    if(queue.length===1) setTimeout(develop)
  }
  return shots.get(key)
}
function develop(){const job=queue[0];try{job?.()}catch(e){console.warn(e)}queue.shift();if(queue.length) setTimeout(develop,30)}
function wardrobe(item){
  const top=el('panel').className.startsWith('wear')?el('panel').scrollTop:0,one=face!==null&&!!item.faces?.[face],now=one?{...item,...item.faces[face]}:item,skin=SKINS.find(s=>s.id===wornSkin(item)),grid=html('<div class="pics"></div>')
  const set=(patch,more)=>{decor.look(item.id,patch,{face:one?face:null,more});saveDecor()},whole=(patch,more)=>{decor.look(item.id,patch,{more});saveDecor()}
  grid.append(...outfits(item,one).map(o=>{const b=button('wear-'+(o.skin||o.scene),`<b>${o.name}</b>`,()=>wear(item,o));b.className='pic';b.prepend(shot(item,o));b.setAttribute('aria-pressed',wears(item,o));return b}))
  const line=(name,...n)=>{const l=html(`<div class="line"><span>${name}</span></div>`);l.append(...n);return l}
  const slide=(id,min,max,step,value,fn)=>{const i=html(`<input type="range" data-id="${id}" aria-label="${{bright:'밝기',thick:'선 굵기'}[id]}" min="${min}" max="${max}" step="${step}">`);i.value=value;let more=false;i.oninput=()=>{fn(+i.value,more);more=true};return i}
  const inks=(id,list,on,fn)=>list.map((c,i)=>button(id+'-'+i,'',()=>{fn(i);render()},'ink2',{style:`--c:linear-gradient(135deg,${[c].flat().slice(0,3).map((v,k,a)=>`${v} ${k*100/a.length}% ${(k+1)*100/a.length}%`).join(',')})`,ariaLabel:`${i+1}번째 색`,ariaPressed:on===i}))
  const edge=item.edge,EDGE=['#ffd98c','#ff8f6b','#8fe3d0','#a9c8ff','#ffffff'],mode=html('<select data-id="edge" aria-label="테두리 빛"><option value="">없음</option><option value="still">켜 두기</option><option value="draw">차례로 그리기</option><option value="flow">빛이 돌기</option></select>')
  mode.value=edge?.mode||'';mode.onchange=()=>{whole({edge:mode.value?{width:edge?.width||8,color:edge?.color||EDGE[0],mode:mode.value}:undefined});render()}
  const words=skin?.id==='text'&&html('<input type="text" data-id="words" aria-label="벽에 쓸 글" maxlength="40" placeholder="어서 오세요">');if(words){words.value=now.text||'';let more=false;words.oninput=()=>{set({text:words.value},more);more=true}}
  panel('wear',item.faces&&line('입힐 곳',...[['전체',null],...item.faces.map((_,i)=>[i+1+'면',i])].map(([n,i])=>button('face-'+n,n,()=>{face=i;render()},'chip',{ariaPressed:face===i}))),
    words&&line('글',words),skin?.id==='media'&&line('',button('bring',now.media?'다른 사진이나 영상':'내 사진이나 영상 넣기',()=>el('clips').click(),'main')),
    item.kind==='frame'&&!item.skin&&sceneOf(item)===SCENES.frame[0]&&line('',button('photo','액자에 넣을 사진 고르기',()=>el('pictures').click())),
    skin?.colors.length>1&&line('색',...inks('color',skin.colors,now.color||0,i=>set({color:i}))),grid,
    !!item.pts.length&&line('밝기',slide('bright',.1,1,.05,item.bright||1,(v,more)=>whole({bright:v},more))),
    !!item.pts.length&&line('테두리 빛',mode),edge&&line('선 굵기',slide('thick',3,26,1,edge.width,(v,more)=>whole({edge:{...holding().edge,width:v}},more))),edge&&line('선 색',...inks('edge',EDGE,EDGE.indexOf(edge.color),i=>whole({edge:{...edge,color:EDGE[i]}}))))
  const box=el('panel'),more=html('<p class="more" aria-hidden="true">아래에 더 있어요</p>');box.append(more);box.onscroll=()=>{more.style.visibility=box.scrollTop+box.clientHeight<box.scrollHeight-24?'':'hidden'};box.scrollTop=top;box.onscroll()
}
/* 물건에 입힌 내 사진과 영상. 파일은 이 노트북의 브라우저에만 저장한다. */
const clips=new Map(),clip=key=>clips.get(key)||null
async function openClip(key,file){
  if(file.type.startsWith('video/')){
    const v=Object.assign(document.createElement('video'),{muted:true,loop:true,playsInline:true,src:URL.createObjectURL(file)})
    await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=()=>no(Error('이 영상은 크롬이 열지 못해요. mp4나 webm으로 골라 보세요'))});v.play().catch(()=>{});clips.set(key,v)
  }else{
    let b;try{b=await createImageBitmap(file)}catch{throw Error('이 사진은 열지 못했어요. JPG나 PNG로 골라 보세요')}
    const k=Math.min(1,1920/Math.max(b.width,b.height));clips.set(key,await createImageBitmap(b,{resizeWidth:Math.max(1,Math.round(b.width*k)),resizeHeight:Math.max(1,Math.round(b.height*k)),resizeQuality:'high'}))
  }
}
async function giveClip(file){
  const item=holding();if(!item||!file) return
  if(!/^(image|video)\//.test(file.type)) throw Error('사진이나 영상 파일을 넣어 주세요')
  if(item.kind==='mask') throw Error('가린 곳에는 넣을 수 없어요')
  const key='m'+Date.now(),where=face;await openClip(key,file);await save('media-'+key,file)
  decor.look(item.id,{skin:'media',media:key},{face:where});act='wear';saveDecor();say('');render()
}
// 저장한 꾸미기가 쓰는 것만 열고, 이제 아무 데서도 안 쓰는 파일은 지운다.
async function loadClips(){
  const used=new Set(['virtual','real'].flatMap(p=>[...(localStorage.getItem('decor-'+p)||'').matchAll(/"media":"(m\d+)"/g)].map(m=>m[1])))
  for(const name of await store('readonly',s=>s.getAllKeys()).catch(()=>[])) if(/^media-m/.test(name)){
    const key=name.slice(6);if(!used.has(key)) await store('readwrite',s=>s.delete(name)).catch(()=>{})
    else{const file=await load(name);if(file) await openClip(key,file).catch(()=>{})}
  }
}
el('clips').onchange=safely(async e=>{const [file]=e.target.files;e.target.value='';await giveClip(file)})
// 작은 물건은 벽을 크게 펼쳐 놓고 맞춘다. 고른 꼭짓점이 가운데 온다.
function frameUp(){
  const i=at==='decor'&&act==='fit'&&!draft&&holding(),k=i?zoom:1,p=i&&(i.pts[tip??0]);if(!i) zoom=1
  stage.style.setProperty('--zoom',k)
  if(k===1) return stage.style.transform=''
  const slip=v=>Math.max(1-k,Math.min(0,.5-k*v))*100,[x,y]=toStage(p);stage.style.transform=`translate(${slip(x)}%,${slip(y)}%) scale(${k})`
}
function begin(kind){
  picked=tip=null;tray=''
  if(kind==='wall'){picked=decor.add('wall',[]).id;act='wear';saveDecor();return render()}
  const pts=starter(kind,[.5,.5],viewRatio())
  if(pts){picked=decor.add(kind,pts).id;act='fit';tip=0;face=null;saveDecor();return render()}
  draft={kind,pts:[],at:[.5,.5]};render()
}
function finish(){
  const {kind,pts}=draft
  try{picked=decor.add(kind,pts).id;draft=null;act=kind==='mask'?'fit':'wear';face=null;saveDecor();say('')}
  catch(e){draft.pts.pop();render();throw e} // 앞서 찍은 점은 남긴다
  render()
}
function pin(){
  const {kind,pts,at}=draft,[a]=pts
  if(KINDS[kind].min&&pts.length>2&&Math.hypot(at[0]-a[0],(at[1]-a[1])*9/16)<.012) return finish() // 첫 점으로 돌아오면 닫는다
  if(pts.some(p=>Math.hypot(at[0]-p[0],(at[1]-p[1])*9/16)<.006)) return say('이미 찍은 자리예요. 십자를 옮기고 다시 찍으세요')
  say('');pts.push(at)
  if(pts.length===KINDS[kind].steps.length) return finish()
  render()
}
function turnScene(n){
  const item=holding();if(!item||item.kind==='mask') return
  const list=outfits(item,face!==null);wear(item,list[(Math.max(0,list.findIndex(o=>wears(item,o)))+n+list.length)%list.length])
}
// 십자나 고르는 점을 옮긴다. 거리는 프로젝터 화면의 칸 수다.
const cell=()=>1/(connected()?beamSize().width:1920)
let moving=0
function shiftPoint(dx,dy){
  const k=cell(),to=([x,y])=>[x+dx*k,y+dy*k*viewRatio()].map(v=>Math.max(0,Math.min(1,v)))
  if(draft) draft.at=to(draft.at)
  else{
    const item=decor.items.find(i=>i.id===picked);if(!item?.pts.length) return
    tip??=0;decor.move(picked,tip,...to(item.pts[tip]),performance.now()-moving<700);moving=performance.now();saveDecor();frameUp()
  }
  lineUp()
}
/* 꾸미기에서 조이스틱: 왼쪽 스틱은 크게, 십자키는 한 칸, X는 찍기나 다음 점, 네모는 다음 단계, 동그라미는 되돌리기 */
let padLast=0,heldAt=0,before=[]
function padDecor(p){
  const t=performance.now(),dt=Math.min(.05,(t-padLast)/1000),names=padButtons(),was=before,hit=n=>names.includes(n)&&!was.includes(n),L=hit('l1'),R=hit('r1')
  padLast=t;before=names
  const item=holding(),press=id=>el('floor').querySelector(`[data-id="${id}"]:not(:disabled)`)?.click()
  if(!draft&&(!item||act==='wear')){if(item&&doomed!==item.id&&(L||R)) return turnScene(R?1:-1);if(item&&p.back) return press(doomed===item.id?'keep':'done');return padMenu(p)}
  if(doomed!==null&&doomed===item?.id) return p.back?press('keep'):padMenu(p)
  const g=[...navigator.getGamepads?.()||[]].find(Boolean),curve=v=>Math.abs(v)<.18?0:Math.sign(v)*((Math.abs(v)-.18)/.82)**2,sx=curve(g?.axes[0]||0),sy=curve(g?.axes[1]||0)
  if(sx||sy) shiftPoint(sx*dt*.42/cell()/zoom,sy*dt*.42/cell()/zoom)
  const d=padDir(g);if(d.some(Boolean)){if(!heldAt||t-heldAt>380){if(!heldAt) heldAt=t;shiftPoint(...d)}}else heldAt=0
  if(p.confirm){if(draft) return safely(pin)();
    if(adding) return document.activeElement?.closest?.('.plus')?.click()
    if(tip!==null&&decor.stick(item.id,tip,.008,viewRatio())) saveDecor()
    tip=((tip??-1)+1)%holding().pts.length;return render()}
  if(hit('triangle')){const e=rims(item,viewRatio()),mine=e.filter(o=>tip!==null&&[o.p,o.q].some(q=>Math.hypot(q[0]-item.pts[tip][0],q[1]-item.pts[tip][1])<1e-6));const to=(mine[0]||e[0])?.id;if(to) extend(to);return}
  if(p.back) return press('undo')
  if(hit('square')) return draft?enough(draft.kind,draft.pts.length)&&safely(finish)():press('next')
  if(p.options) return visit('opts')()
  if(L||R){zoom=Math.max(1,Math.min(4,R?zoom*2:zoom/2));render()}
}
// 모양 다듬기: 스틱과 십자키로 고른 점을 옮기고 X로 다음 점, 동그라미는 되돌리기, Options로 끝낸다.
let pull=null
function pinPull(){if(!pull) return;const {x,y}=pull;pull=null;bend(bent,x,y,true)}
function padWall(p){
  const t=performance.now(),dt=Math.min(.05,(t-padLast)/1000),g=[...navigator.getGamepads?.()||[]].find(Boolean),curve=v=>Math.abs(v)<.18?0:Math.sign(v)*((Math.abs(v)-.18)/.82)**2
  padLast=t
  let x=curve(g?.axes[0]||0)*dt*.12,y=curve(g?.axes[1]||0)*dt*.12*16/9;const d=padDir(g)
  if(d.some(Boolean)){if(!heldAt||t-heldAt>380){if(!heldAt) heldAt=t;x+=d[0]*.001;y+=d[1]*.001*16/9}}else heldAt=0
  if(x||y){pull??={x:0,y:0};pull.x+=x;pull.y+=y;pull.t=t;bend(bent,pull.x,pull.y)}
  else if(pull&&t-pull.t>250) pinPull()
  if(p.confirm||p.back||p.options) pinPull() // 옮기던 것은 단추를 누른 순간 정해진다
  if(p.confirm){bent=(bent+1)%grid(type).ok.length;lineUp()}
  if(p.back) el('floor').querySelector('[data-id=undo]')?.click()
  if(p.options) safely(wallDone)()
}
function padDir(g){
  if(!g) return [0,0]
  if(g.mapping==='standard'){const b=i=>+!!g.buttons[i]?.pressed;return [b(15)-b(14),b(13)-b(12)]}
  const h=g.axes[9];if(typeof h!=='number'||h>1.05||h===0) return [0,0]
  return [[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]][Math.round((h+1)*3.5)]||[0,0]
}
let over=null
// 가상 방의 물건은 찍지 않아도 눌러서 바로 꾸민다.
function under(e){
  const p=toView(e),mine=decor.at(...p);if(mine) return mine
  if(place!=='virtual'||!wall) return
  const probe=createDecor();for(const [k,pts] of demo(wall.rect)) if(k!=='wall') probe.add(k,pts)
  const hit=probe.at(...p);return hit&&!decor.items.some(i=>i.kind===hit.kind)?{kind:hit.kind,pts:hit.pts}:undefined
}
stage.addEventListener('pointermove',e=>{
  if(draft){draft.at=toView(e);return lineUp()}
  if(at!=='decor'||e.buttons) return
  const hit=under(e),id=hit?.id??null;stage.style.cursor=hit?'pointer':''
  if(id!==over){over=id;lineUp()}
})
stage.addEventListener('pointerdown',e=>{
  if(e.button!==0) return
  if(draft){draft.at=toView(e);return safely(pin)()}
  if(at!=='decor'||e.target.closest('button')) return
  const hit=under(e);
  const item=holding()
  if(item&&act==='fit') return // 맞추는 동안 빈 곳을 눌러도 고른 물건을 놓치지 않는다
  if(item?.faces&&hit?.id===item.id){const k=facesOf(item).findLastIndex(f=>within(f.pts,...toView(e)));face=k<0||k===face?null:k;return render()}
  if(hit&&hit.id==null){const id=decor.add(hit.kind,hit.pts).id;saveDecor();hold(id)}else if(hit) hold(hit.id);else{picked=null;render()}
})
el('pictures').onchange=safely(async e=>{
  const files=[...e.target.files].slice(0,40);e.target.value=''
  if(files.length){await setPhotos(files);await save('photos',files)}
  if(who==='pieces') render()
})
async function setPhotos(files){
  const made=[]
  // 큰 사진 여러 장을 한꺼번에 풀면 메모리가 모자란다. 한 장씩 줄여서 담는다.
  for(const f of Array.isArray(files)?files:[]){
    try{
      const b=await createImageBitmap(f),k=Math.min(1,1280/Math.max(b.width,b.height))
      made.push(await createImageBitmap(b,{resizeWidth:Math.max(1,Math.round(b.width*k)),resizeHeight:Math.max(1,Math.round(b.height*k)),resizeQuality:'high'}));b.close()
    }catch{}
  }
  photos=made
  if(files?.length>made.length) say(`사진 ${files.length-made.length}장은 열지 못했어요. 다른 사진을 골라 보세요`)
}

/* 놀이. 움직임은 game.js, 단추는 input.js, 방의 반응은 decor.js가 맡는다. 여기서는 캐릭터를 꾸민 벽 위에 세운다. */
const heroOf=async name=>{const m=await figures,data=extra.find(e=>e.data.name===name)?.data;return data?m.loadCharacter(data):m.defaultCharacter}
let entering=0
// 고르는 판 없이 마지막에 쓰던 캐릭터가 바로 나타난다.
async function enter(){
  const turn=++entering
  who=null;game?.quit()
  // 연습용 방이 비어 있으면 보이는 물건을 밟을 수 있게 한다. 저장은 하지 않는다.
  if(place==='virtual'&&!decor.items.length) decor.replace(demo(wall.rect))
  if(chosen!=='모리'&&!extra.length) await refresh()
  const hero=await heroOf(chosen)
  if(turn!==entering||at!=='play'||!ready()) return
  roam(hero);render()
}
// 창마다 따로 읽은 단추를 하나로 합친다.
function merge(list){
  const o={}
  for(const i of list) for(const [k,v] of Object.entries(i)) o[k]=typeof v==='number'?Math.abs(v)>Math.abs(o[k]||0)?v:o[k]||0:o[k]||v
  return o
}
function roam(hero){
  // 놀이는 자리 안에서 0~1로 논다. 벽의 물건도 그 자리로 옮겨 주고, 자리 밖의 것은 뺀다.
  const [ax,ay,aw,ah]=playArea(wall,map),H=1080*ah/aw,into=([x,y])=>[(x-ax)/aw,(y-ay)/ah]
  // 꾸민 물건이 하나도 없는 벽에는 종이 선반을 놓는다. 저장하지 않고, 물건을 하나라도 꾸미면 나오지 않는다.
  const bare=!decor.items.length,room=bare?createDecor():decor;if(bare) for(const line of SHELVES) room.add('shelf',line.map(([x,y])=>[ax+x*aw,ay+y*ah]))
  const things=room.platforms().flatMap(p=>{
    const [a,b]=into([p.x1,p.y1]),[c,d]=into([p.x2,p.y2]),[x1,x2]=[a,c].map(x=>Math.max(0,Math.min(1,x))),y=x=>b+(d-b)*(x-a)/(c-a)
    return x1===x2||Math.max(b,d)<0||Math.min(b,d)>1/.985?[]:[{...p,x1,x2,y1:y(x1),y2:y(x2)}]
  }),mood=createMood(),thing=i=>decor.items.find(d=>d.id===things[i]?.id)
  const play=createGame({character:hero,aspect:viewRatio()*aw/ah,platforms:things}),{state}=play
  const fx=createFx({aspect:state.aspect,platforms:play.platforms,sound:paperSound,rumble:(...a)=>rumbleOn()&&remote.rumble?.(...a)})
  let inputs=[],last,running=0,played=0,note='',noteEnd=0,noteAt=0,after='',snap=false,lights=new Map(),moved=false,quiet=0,noRope=0,walking=false
  let said='',told=new Map(),overAt=0,overTop=96,count,letUp=false,locked=false // 벽에 띄운 말, 끝난 때, 메뉴에서 누른 단추를 뗄 때까지 기다리는 중인지, 계속 달리기
  const did=new Set() // 스스로 해 본 동작. 안내를 건너뛴다
  const keys=e=>{if(e.target===win?.document?.body||e.view===win) roamKey(e)}
  // 고르거나 이름을 쓰는 동안에는 자판을 놓아 준다.
  const listen=on=>{
    inputs.forEach(i=>i.dispose());inputs=on?[window,connected()&&win].filter(Boolean).map(w=>createInput(w)):[]
    if(connected()){win.removeEventListener('keydown',keys);if(on) win.addEventListener('keydown',keys)}
  }
  const now=()=>performance.now()/1000
  const lessons=lesson(),lessonDone=()=>{lessons.shift();if(!lessons.length) localStorage.setItem('taught','1')}
  // 할 일이 바뀌면 벽에도 짧게 띄운다. 같은 말은 한 판에 두 번까지만 하고, 오래 못 하고 있을 때(stuck)만 15초마다 다시 한다. 틀렸다는 말(now)은 바로 띄운다.
  const wallSay=({say='',now:urgent,stuck})=>{
    const t=told.get(say)||{n:0,at:-99},again=stuck&&now()-t.at>=15
    if(say===said&&!again||game.over||(!urgent&&(noteEnd>now()||!guideOn()))) return
    said=say;if(!say||!urgent&&!again&&(t.n>1||now()-t.at<20)) return
    told.set(say,{n:t.n+1,at:now()});game.tell(say,2.8)
  }
  let run=null,shown=''
  // 끝난 화면의 두 줄은 캐릭터와 전등을 가장 덜 가리는 높이에 둔다
  const clearTop=()=>{
    const dots=[[state.x,state.y-.06],...(run?.state?.lights||[]).map(l=>[l.x,l.y])].map(([x,y])=>[x*1920,y*H]),hidden=top=>dots.filter(([x,y])=>Math.abs(x-960)<520&&y>top-60&&y<top+264).length
    return [96,H*.3,H*.48,H*.66].reduce((a,b)=>hidden(b)<hidden(a)?b:a)
  }
  const safe=(fn,...a)=>{
    try{return run?.[fn]?.(...a)}catch(e){
      console.warn(e);const bad=mode.id;run=null;mode={id:'free',options:{}}
      if(bad!=='free'){game.begin('free',{});game.tell(`‘${nameOf(bad)[0]}’에 문제가 생겨 자유롭게 돌아다니기로 돌아왔어요`,5)}
      render()
    }
  }
  game={state,mood,paused:false,hero,name:chosen,over:null,get played(){return played},
    quit(){safe('dispose');run=null;listen(false);game=null},
    begin(id,options){
      safe('dispose');run=null;game.over=null;played=0;shown=said='';told.clear();count=undefined;letUp=true;lights.clear()
      const objects=room.items.filter(i=>i.pts.length).map(i=>({...i,pts:i.pts.map(into)})).filter(({kind,pts})=>{
        const n=pts.length,mid=[0,1].map(k=>pts.reduce((s,p)=>s+p[k]/n,0));return aw===1||(kind==='frame'?pts:[mid]).every(p=>p.every(v=>v>-.01&&v<1.01))})
      try{run=modules[id]?.create({game:play,objects,photo:photos[0]||null,seed:Math.floor(Math.random()*1e9),options:{...options,best:+localStorage.getItem(bestOf(id))||0}})||null}catch(e){
        console.warn(e);if(id==='free') return
        mode={id:'free',options:{}};game.begin('free',{});return game.tell(`‘${nameOf(id)[0]}’를 열지 못해 자유롭게 돌아다녀요`,5)
      }
      noteEnd=0;if(id!=='free'&&guideOn()&&!localStorage.getItem('seen-'+id)){localStorage.setItem('seen-'+id,'1');game.tell(nameOf(id)[1],6)}
    },
    hud:()=>safe('hud'),
    tell(text,sec=4,next=''){note=plain(text);noteAt=now();noteEnd=noteAt+sec;after=next;if(next) did.add('walk')},
    // 끝난 화면에서 고를 때. 끝나는 순간 누르고 있던 단추로 넘어가지 않게 잠깐 기다린다.
    choose(again){if(!game.over||now()-overAt<OVER_WAIT) return false;safely(()=>again?playMode(mode.id,mode.options):playMode('free'))();return true},
    pause(on){if(on===game.paused) return;game.paused=on;play.pause?.(on);listen(!on);last=undefined;letUp=true},
    wear(next,name){hero=game.hero=next;game.name=name;play.setCharacter?.(next)},
    snap(){snap=true},
    step(t){
      const dt=last===undefined?0:Math.min(.1,t-last);last=t
      if(game.paused) return
      const keys=merge(inputs.map(i=>i.read()))
      if(game.over) letUp=true // 끝난 화면의 X와 동그라미는 고르는 단추다
      else if(!keys.jump&&!keys.crouch) letUp=false
      if(letUp) keys.jump=keys.crouch=false
      play.update(dt,keys);fx.step(dt,state);played+=dt
      safe('update',dt,keys)
      const h=safe('hud')||{},text=[h.text,h.time].join('|');if(text!==shown){shown=text;hud(h)}
      if(state.runLock!==locked){locked=state.runLock;game.tell(locked?'계속 달리기를 켰어요':'계속 달리기를 껐어요',1.6)}
      if(noteEnd<now()&&after) game.tell(after,5)
      wallSay(h)
      if(count!==undefined&&h.count!==undefined&&h.count!==count&&rumbleOn()) remote.rumble?.(.35,50) // 잡거나 켜거나 끼웠다
      count=h.count
      const end=game?.over||!run?null:safe('done');if(end){game.over=end;overAt=now();overTop=clearTop();noteEnd=0;const k=bestOf(mode.id),best=+localStorage.getItem(k)||Infinity;if(end.seconds<best) localStorage.setItem(k,end.seconds);render()}
      if(!moved&&(keys.left||keys.right||keys.jump||keys.hop)){moved=true;if(walking) noteEnd=Math.min(noteEnd,now()+1.6)}
      if(noteEnd<now()) quiet+=dt
      if(state.rope) did.add('rope')
      if(state.gliding) did.add('wing')
      if(state.runLock) did.add('run')
      if(moved&&mode.id==='free') noRope+=dt
      while(did.has(lessons[0]?.id)) lessonDone()
      if(mode.id==='free'&&guideOn()&&lessons.length&&(lessons[0].first?quiet>.6:lessons[0].id==='rope'?noRope>9&&quiet>1:moved&&quiet>7)){const more=lessons[0].first&&!localStorage.getItem('told-modes');if(more) localStorage.setItem('told-modes','1')
        game.tell(lessons[0].text(remote.pad().connected),lessons[0].first?7:5,more?(remote.pad().connected?'OPTIONS':'Esc')+'를 누르면 다른 놀이도 있어요':'');walking=!!lessons[0].first;lessonDone();quiet=0}
      running=Math.max(0,running-dt)
      const fast=running>0||state.pose==='dash'||(keys.dash&&(keys.left||keys.right))
      mood.step(dt,decor.items,{x:ax+state.x*aw,y:ay+state.y*ah,id:state.onGround?thing(state.support)?.id??null:null,run:!!fast})
    },
    paint(){
      pen.save();pen.translate(ax*1920,ay*1080);pen.scale(aw,aw)
      pen.globalAlpha=.4;stroke([[0,ah/aw],[1,ah/aw]],4,'#c9a56a');pen.globalAlpha=1
      if(bare) drawShelves(pen,play.platforms,1920,H)
      safe('draw',pen,1920,H,'back')
      sparks(state.sparks||[],lights,H);fx.draw(pen,1920,H)
      // 밝은 장식 앞에서도 캐릭터가 묻히지 않게 둘레를 살짝 어둡게 한다.
      pen.save();pen.shadowColor='rgb(24 14 12/.85)';pen.shadowBlur=16;hero.draw(pen,1920,H,state);pen.restore()
      safe('draw',pen,1920,H,'front')
      if(snap){snap=false;savePicture()}
      const n=now(),past=n-overAt
      if(game.over){
        if(past<6) sign(plain(game.over.title+(game.over.line?'. '+game.over.line:'')),Math.min(1,past/.25,(6-past)/.4),overTop)
        if(past>OVER_WAIT) sign(plain('X(스페이스)로 한 번 더, 동그라미(S)로 돌아다니기'),Math.min(1,(past-OVER_WAIT)/.25),overTop+112)
      }else if(n<noteEnd) sign(note,Math.min(1,(n-noteAt)/.25,(noteEnd-n)/.4))
      pen.restore()
    }}
  play.onEvent?.(e=>{
    safe('onEvent',e);fx.on(e,state)
    if(e.type==='run') running=.4
    if(e.type==='burst'||e.type==='kick') did.add('burst')
    if(e.type==='spring') did.add('spring')
    if(e.type==='land') mood.land(thing(e.support),ax+(e.x??state.x)*aw,e.power)
    if(e.type==='slam') mood.land(thing(e.support),ax+e.x*aw,1)
  })
  listen(true);document.activeElement?.blur();say('')
  loadModes.then(()=>{if(game?.state===state){game.begin(mode.id,mode.options);render()}})
}
/* 영상 위의 캐릭터. SHARE(P)로 부르면 영상이 놓인 자리를 방으로 삼아 놀이와 같은 몸으로 논다. 바닥은 영상의 아랫변, 줄은 윗변에 걸린다.
   다시 누르면 조이스틱은 영상으로 돌아가고, 캐릭터는 오른쪽 아래 구석에 작게 앉아 함께 본다. 길게 누르면 숨고 다시 길게 누르면 나온다.
   함께 보는지 숨었는지는 stay에 남아 다음 영상에서도 같다. */
let pal=null,palTried=null,layered=false,palWord='',palTop,palEnd=0,calling=false
const stay=on=>localStorage.setItem('stay',+on)
// 영상이 나오는지, 멈췄는지, 끝났는지. 끝을 알 수 없는 창이나 사진은 늘 나오는 것으로 본다
const showing=()=>{
  if(tube) return tubeAt.view!=='watch'?'on':tubeAt.ended?'end':tubeAt.playing?'on':'off'
  return input!==video||video.srcObject?'on':video.ended?'end':video.paused?'off':'on'
}
// 함께 보는 동안의 큰 몸짓과 그 길이(초). 20초에서 40초에 한 번만 한다
const FIDGET={tilt:3,shift:1.2,'watch-snack':4}
const layer=()=>{const on=!!pal||palEnd>performance.now();if(on!==layered){layered=on;aim()}}
const palSay=(text,sec=1,top)=>{palWord=text;palTop=top;palEnd=performance.now()+sec*1000;layer()}
function palGone(){if(pal?.on) palOff=performance.now();pal?.listen(false);pal=null;palEnd=0;layered=false}
async function palToggle(){
  if(pal){pal.turn(!pal.on);return}
  await palCall(pal=>pal.turn(true))
}
async function palShow(on){
  if(!on){if(pal){palGone();aim()}stay(false);palSay('캐릭터 숨기기',1.2);if(!who) render();return}
  stay(true);if(!pal) await palCall(pal=>{pal.sit();palSay('함께 보기',1.2)},true)
}
async function palCall(then,menu){
  if(calling) return
  calling=true
  try{
    if(chosen!=='모리'&&!extra.length) await refresh()
    const hero=await heroOf(chosen);if(at!=='video'||!input||who&&!menu||pal) return
    pal=createPal(hero);then(pal);layer();if(!who) render()
  }finally{calling=false}
}
function createPal(hero){
  const lights=new Map(),place=fit(placeRect(),filled()),aspect=place[2]*1920/(place[3]*1080),play=createGame({character:hero,aspect,platforms:[]}),{state}=play
  const fx=createFx({aspect,platforms:play.platforms,sound:paperSound,rumble:(...a)=>rumbleOn()&&remote.rumble?.(...a)})
  let inputs=[],last,age=0,home=0,small=1,letUp=false,was='on',act='watch',since=0,rest=20+Math.random()*20
  state.x=.06;play.onEvent?.(e=>fx.on(e,state))
  return {state,place,on:false,seated:false,
    listen(on){inputs.forEach(i=>i.dispose());inputs=on?[window,connected()&&win].filter(Boolean).map(w=>createInput(w)):[];letUp=on;last=undefined},
    wear(next){hero=next;play.setCharacter?.(next)},
    sit(){this.seated=true;age=1;small=0;state.x=.95;state.y=1;act='watch';since=0},
    get act(){return act},set rest(n){rest=n;since=0},
    // 틀면 화면으로, 멈추면 이쪽으로, 끝나면 손뼉
    watch(dt){
      const now=showing();since+=dt
      if(now!==was){was=now;since=0;act={on:'watch',off:'watch-look',end:'watch-clap'}[now]}
      else if(act==='watch-clap'&&since>4){act='watch-look';since=0}
      else if(act==='watch'&&now==='on'&&since>rest){act=Object.keys(FIDGET)[Math.floor(Math.random()*3)];since=0}
      else if(since>FIDGET[act]){act='watch';since=0;rest=20+Math.random()*20}
    },
    turn(on){
      this.on=on;this.seated=false;if(!on){stay(true);palOff=performance.now()}home=0;this.listen(on);document.activeElement?.blur();palSay(on?chosen+' 움직이기':'영상 조종');render()
    },
    step(t){
      const dt=last===undefined?0:Math.min(.1,t-last);last=t;if(this.seated) this.watch(dt);if(who) return
      age+=dt;let keys=merge(inputs.map(i=>i.read()))
      if(!keys.jump&&!keys.crouch) letUp=false
      if(letUp) keys.jump=keys.crouch=false
      if(age<.55) keys={right:true,jump:age>.1&&age<.4} // 뛰어 들어온다
      else if(!this.on&&!this.seated){ // 구석으로 걸어간다. 줄에 매달려 있으면 놓고, 길이 막히면 그냥 앉힌다
        home+=dt;keys={right:!state.rope&&state.x<.95,crouch:!!state.rope,dash:false}
        if((state.onGround&&state.x>=.94)||home>5){this.seated=true;state.x=Math.max(state.x,.94);state.y=1;was='on';act='watch';since=0}
      }
      if(!this.seated) play.update(dt,keys)
      fx.step(dt,state);small+=((this.seated?.62:1)-small)*Math.min(1,dt*6)
    },
    paint(){
      const [x,y,w,h]=place,W=w*1920,H=h*1080
      pen.save();pen.beginPath();pen.rect(x*1920,y*1080,W,H);pen.clip();pen.translate(x*1920-Math.max(0,.45-age)*.4*W,y*1080)
      sparks(state.sparks||[],lights,H,W);fx.draw(pen,W,H)
      pen.shadowColor='rgb(24 14 12/.85)';pen.shadowBlur=12
      const k=act in FIDGET?Math.sin(Math.PI*Math.min(1,since/FIDGET[act])):0,turn=Math.sin(Math.PI*Math.min(1,since/.3)) // 자세를 바꿀 때 살짝 눌렸다 편다
      hero.draw(pen,W,H,this.seated?{...state,pose:FIDGET[act]&&act!=='watch-snack'?'watch':act,facing:-1,rope:null,shot:null,aim:null,tilt:0,lean:act==='tilt'?.16*k:act==='shift'?.07*Math.sin(since*10)*k:0,stretch:1-.09*turn+(act==='shift'?.08*k:0),age:since,size:state.size*small,time:performance.now()/1000}:state);pen.restore()
    }}
}
function palPaint(t){
  // 자리나 비율이 바뀌면 새 자리에 다시 세운다
  if(pal){const now=fit(placeRect(),filled());if(now.some((v,i)=>Math.abs(v-pal.place[i])>.002)){const on=pal.on,sat=pal.seated;pal.listen(false);safely(async()=>{const hero=await heroOf(chosen);if(!pal||at!=='video') return;pal=createPal(hero);pal.on=on;if(sat) pal.sit();pal.listen(on&&!who)})();pal.place=now}}
  pal?.step(t);pal?.paint()
  const left=(palEnd-performance.now())/1000;if(left>0) inLight(()=>sign(palWord,Math.min(1,left/.25),palTop));else if(palEnd){palEnd=0;layer()}
}
/* 놀이 네 가지. 파일마다 info와 create가 있다. 하나가 고장 나도 자유롭게 돌아다니기로 돌아온다. */
const MODES=['free','moth','puzzle','lights']
const modules={},loadModes=Promise.all(MODES.map(id=>import(`./modes/${id}.js`).then(m=>{modules[id]=m},e=>console.warn('놀이를 열지 못함',id,e))))
const NAMES={free:['자유롭게 돌아다니기','방을 마음대로 다녀요'],moth:['나방 잡기','불빛을 갉아먹는 종이 나방을 잡아요'],puzzle:['흩어진 사진 맞추기','조각을 주워 액자에 끼워요'],lights:['방에 불 켜기','꺼진 전등을 모두 켜요']}
// 놀이의 말에 "세모(F)", "R1 / R"처럼 적힌 두 이름 가운데 지금 쓰는 것만 남긴다.
const plain=text=>String(text||'').replace(/(세모|네모|동그라미|[LR][123]|X)(?:\((\S+?)\)| ?\/ ?([A-Z](?![A-Za-z0-9])|스페이스|Shift))/g,(_,pad,a,b)=>remote.pad().connected?pad:a||b)
const nameOf=id=>[modules[id]?.info?.name||NAMES[id][0],modules[id]?.info?.line||NAMES[id][1]]
let mode={id:'free',options:{}}
async function playMode(id,options={}){
  await loadModes
  mode={id,options};if(!game) return enter()
  game.begin(id,options);visit(null)()
}
const rumbleOn=()=>localStorage.getItem('rumble')!=='0',guideOn=()=>localStorage.getItem('guide')!=='0'
// 소리는 끔부터 5까지. 놀이 소리와 이 화면에서 트는 영상이 함께 따른다. 앞 판에서 꺼 두었으면 꺼진 채로 둔다.
const volume=()=>+(localStorage.getItem('volume')??(localStorage.getItem('sound')==='0'?0:5))
const setVolume=n=>{localStorage.setItem('volume',n);video.volume=n/5}
video.volume=volume()/5
// 종이 소리. 영상이나 함께 비추는 창에서 소리가 나는 동안에는 작게 낸다.
const playing=v=>!!v&&!v.paused&&!v.muted&&v.volume>0,voice=createSound({on:()=>volume()>0,quiet:()=>playing(video)||!!video.srcObject||[...clips.values()].some(playing)}),paperSound={play:(name,power=1)=>voice.play(name,power*volume()/5)}
// 처음에는 걷기와 뛰기만 알려 준다. 나머지는 스스로 해 보지 않은 것만 놀다가 하나씩, 한 번만 알려 준다.
const walkHint=pad=>pad?'왼쪽 스틱으로 걷고 X로 뛰어요':'← → 로 걷고 스페이스로 뛰어요'
function lesson(){
  const walk={id:'walk',first:true,text:walkHint}
  return localStorage.getItem('taught')?[walk]:[walk,
    {id:'rope',text:pad=>pad?'R2로 줄을 쏘고, 흔들다가 X로 뛰어 보세요':'E로 줄을 쏘고, 흔들다가 스페이스로 뛰어 보세요'},
    {id:'wing',text:pad=>`뛰어오른 뒤 ${pad?'X':'스페이스'}를 한 번 더 누르고 있으면 날개가 펴져요`},
    {id:'burst',text:pad=>`${pad?'네모':'Shift'}를 누르면 앞으로 튀어 나가요`},
    {id:'run',text:pad=>pad?'L3(왼쪽 스틱 누르기)로 계속 달려요. 한 번 더 누르면 걸어요':'Shift를 두 번 누르면 계속 달려요. 또 두 번 누르면 걸어요'},
    {id:'spring',text:pad=>pad?'동그라미로 웅크렸다가 X를 누르면 높이 뛰어요':'S로 웅크렸다가 스페이스를 누르면 높이 뛰어요'}]
}
const OVER_WAIT=1.2 // 놀이가 끝나고 이만큼(초) 지나야 한 번 더나 돌아다니기를 고른다
// 꼭 알아야 할 말만 벽 위쪽에 잠깐 비춘다.
const inLight=fn=>{const [x,y,w]=wall?.big||[0,0,1];pen.save();pen.translate(x*1920,y*1080);pen.scale(w,w);fn();pen.restore()}
function sign(text,alpha=1,top=96){
  if(boardOn()) return
  pen.globalAlpha=Math.max(0,alpha);pen.font='46px "Gowun Dodum"';pen.textAlign='center'
  const size=46*Math.min(1,1780/pen.measureText(text).width);pen.font=size+'px "Gowun Dodum"'
  const w=pen.measureText(text).width+90;pen.fillStyle='#122020';pen.fillRect(960-w/2,top,w,92);pen.fillStyle='#f6ddb0';pen.fillText(text,960,top+62);pen.globalAlpha=1
}
// 던져 붙인 빛. 놀이에서 빠진 빛은 여기서 천천히 스러진다.
let glowing
function sparks(list,lights,H,W=1920){
  if(!glowing){
    glowing=page(512,512);const c=glowing.getContext('2d'),g=c.createRadialGradient(256,256,4,256,256,256)
    g.addColorStop(0,'rgb(255 236 190/.95)');g.addColorStop(.07,'rgb(255 214 140/.6)');g.addColorStop(.35,'rgb(240 170 100/.24)');g.addColorStop(1,'rgb(200 110 60/0)');c.fillStyle=g;c.fillRect(0,0,512,512)
  }
  const seen=new Set()
  for(const s of list){lights.set(s,Math.min(1,(lights.get(s)||0)+.08));seen.add(s)}
  pen.globalCompositeOperation='lighter'
  for(const [s,k] of lights){
    if(!seen.has(s)){if(k<=.02){lights.delete(s);continue}lights.set(s,k-.02)}
    const r=W/1920*(s.stuck===false?130:300)*(s.glow??1)*(.96+.04*Math.sin(performance.now()/900+s.x*9));pen.globalAlpha=k;pen.drawImage(glowing,s.x*W-r,s.y*H-r,2*r,2*r)
  }
  pen.globalAlpha=1;pen.globalCompositeOperation='source-over'
}
function savePicture(){
  const name='벽 그림 '+new Date().toLocaleString('sv').replaceAll(':','-')+'.png'
  view.toBlob(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000);game?.tell('벽 그림을 ‘다운로드’ 폴더에 저장했어요',3.5)},'image/png')
}
async function nextCharacter(){
  if(!extra.length) await refresh()
  const names=['모리',...extra.map(e=>e.data.name)]
  if(names.length<2) return (pal?{tell:palSay}:game)?.tell('다른 캐릭터가 아직 없어요. ‘옵션’의 ‘캐릭터 바꾸기’에서 만들어요')
  const name=names[(names.indexOf(chosen)+1)%names.length],hero=await heroOf(name)
  choose(name);game?.wear(hero,name);pal?.wear(hero);pal?palSay(name,1.6):game?.tell(name,1.6)
}
/* 멈춤, 조작 보기, 조이스틱 빠짐 */
const HELP=[ // 이름, 조이스틱 단추, 조이스틱 이름, 자판, 자판 이름
  ['걷기(살짝 밀면 천천히), 위로 밀면 뛰기',['ls','dpad'],'왼쪽 스틱',['ArrowLeft','ArrowRight','KeyA','KeyD'],'← →'],
  ['뛰기, 줄에서 날아가기. 공중에서 다시 꾹 누르면 날개',['cross'],'X',['Space'],'스페이스'],
  ['앞으로 힘주기, 달리기',['square'],'네모',['ShiftLeft','ShiftRight'],'Shift'],
  ['인사',['triangle'],'세모',['KeyF'],'F'],
  ['모으기, 내려찍기, 줄 놓기',['circle'],'동그라미',['KeyS'],'S'],
  ['줄 쏘기, 꾹 누르면 오르기',['r2'],'R2',['KeyE'],'E'],
  ['줄 겨누기',['l2'],'L2',['KeyQ'],'Q'],
  ['줄 방향',['rs'],'오른쪽 스틱',[],''],
  ['빛 던지기',['r1'],'R1',['KeyR'],'R'],
  ['구르기',['l1'],'L1',['KeyC'],'C'],
  ['계속 달리기 켜고 끄기',['l3'],'L3',[],'Shift 두 번'],
  ['크기 바꾸기',['r3'],'R3',['KeyZ'],'Z'],
  ['캐릭터 바꾸기',['touch'],'터치패드',['KeyV'],'V'],
  ['사진 찍기. 영상에서는 캐릭터, 길게 숨기기',['share'],'SHARE',['KeyP'],'P'],
  ['메뉴',['options'],'OPTIONS',['Escape'],'Esc'],
  ['줄에서 오르기, 줄 늘이기',['ls','dpad'],'위, 아래',[],'']
]
// 유튜브를 볼 때의 단추: 그림의 자리, 조이스틱 이름, 자판 [열쇠, 이름], 하는 일
const TUBE_HELP=[
  ['ls dpad','십자키',['ArrowUp','방향키'],'목록에서 고르기. 영상에서는 좌우 10초, 위아래 소리'],
  ['share','SHARE',['KeyP','P']],
  ['r1','R1',null,'다음 영상'],
  ['triangle','세모',['Slash','/'],'검색'],
  ['circle','동그라미',['Escape','Esc'],'뒤로'],
  ['cross','X',['Enter','Enter'],'보기, 멈춤, 이어 보기'],
  ['square','네모',null,'자막'],
  ['options','OPTIONS',null,'메뉴']
]
// 영상 파일, 꾸미기, 벽 다듬기도 같은 꼴이다. 숫자는 그림 왼쪽에 적을 줄 수다.
const FILM_HELP=[2,['ls dpad','십자키',['ArrowLeft','← →'],'10초 뒤로, 앞으로'],['share','SHARE',['KeyP','P']],['cross','X',['Space','스페이스'],'멈춤, 이어 보기'],['circle options','동그라미, OPTIONS',null,'메뉴']]
const SHOW_HELP=[1,['share','SHARE',['KeyP','P']],['cross circle options','X, 동그라미, OPTIONS',null,'메뉴']]
const FIT_HELP=[4,['ls','왼쪽 스틱',null,'점 옮기기'],['dpad','십자키',['ArrowUp','방향키'],'한 칸씩 옮기기'],['l1','L1',null,'작게 보기'],['r1','R1',null,'크게 보기'],
  ['triangle','세모',null,'면 덧붙이기'],['circle','동그라미',null,'되돌리기'],['cross','X',['Space','스페이스'],'점 찍기, 다음 점'],['square','네모',null,'다 맞췄으면 입히기'],['options','OPTIONS',null,'메뉴']]
const WEAR_HELP=[3,['ls dpad','십자키',null,'고르기'],['l1','L1',null,'앞 그림 입히기'],['r1','R1',null,'다음 그림 입히기'],['circle','동그라미',['Escape','Esc'],'물건을 다 꾸몄으면 완료, 아니면 뒤로'],['cross','X',['Enter','Enter'],'들어가기'],['options','OPTIONS',null,'메뉴']]
const WALL_HELP=[2,['ls','왼쪽 스틱',null,'점 옮기기'],['dpad','십자키',['ArrowUp','방향키'],'한 칸씩 옮기기'],['circle','동그라미',null,'되돌리기'],['cross','X',null,'다음 점'],['options','OPTIONS',['Escape','Esc'],'완료']]
// SHARE로 지금 할 수 있는 일
const shareUse=()=>pal?.on?'영상 조종으로 돌아가기, 길게 누르면 캐릭터 숨기기':pal?'캐릭터 움직이기, 길게 누르면 숨기기':'캐릭터 부르기, 길게 누르면 앉혀서 부르기'
// 놀이나 영상 위 캐릭터를 움직이고 있으면 null이고, 그때는 HELP를 쓴다
const helpNow=()=>at==='video'&&input&&!pal?.on?tube?['유튜브',[3,...TUBE_HELP]]:['영상',input===video&&!video.srcObject?FILM_HELP:SHOW_HELP]
  :at==='decor'&&ready()?draft||holding()&&act==='fit'?['꾸미기, 모양 맞추기',FIT_HELP]:['꾸미기',WEAR_HELP]:at==='measure'&&wall?['벽 모양 다듬기',WALL_HELP]:null
const PAD=`<svg viewBox="0 0 320 214" aria-hidden="true"><g class="k"><path data-b="l2" d="M70 36V20q0-14 16-14h12q16 0 16 14v16z"/><path data-b="r2" d="M206 36V20q0-14 16-14h12q16 0 16 14v16z"/><rect data-b="l1" x="62" y="38" width="58" height="20" rx="7"/><rect data-b="r1" x="200" y="38" width="58" height="20" rx="7"/></g>
<path class="body" d="M36 112C36 62 58 48 90 48H230C262 48 284 62 284 112L304 172C310 198 282 208 264 190L232 152C224 143 216 140 206 140H114C104 140 96 143 88 152L56 190C38 208 10 198 16 172Z"/>
<g class="k"><rect data-b="touch" x="118" y="54" width="84" height="42" rx="6"/><rect data-b="share" x="103" y="54" width="8" height="18" rx="4"/><rect data-b="options" x="209" y="54" width="8" height="18" rx="4"/>
<path data-b="dpad" d="M66 70h14v14h14v14h-14v14h-14v-14h-14v-14h14z"/><g data-b="ls"><circle data-b="l3" cx="117" cy="124" r="19"/></g><g data-b="rs"><circle data-b="r3" cx="203" cy="124" r="19"/></g>
<circle data-b="triangle" cx="247" cy="70" r="11"/><circle data-b="circle" cx="269" cy="91" r="11"/><circle data-b="cross" cx="247" cy="112" r="11"/><circle data-b="square" cx="225" cy="91" r="11"/></g>
<g class="mark"><path d="M247 64l6 10h-12zM242 107l10 10M252 107l-10 10M220 86h10v10h-10z"/><circle cx="269" cy="91" r="5"/><circle cx="117" cy="124" r="11"/><circle cx="203" cy="124" r="11"/></g></svg>`
const KEYS=[[['Escape','Esc','메뉴'],['KeyQ','Q','누른 채 ← →로 줄 겨누기'],['KeyE','E','줄 쏘기, 꾹 누르면 오르기'],['KeyR','R','빛 던지기'],['KeyP','P','사진 찍기. 영상에서는 캐릭터, 길게 숨기기']],
  [['KeyA','A','왼쪽'],['KeyS','S','모으기, 내려찍기, 줄 놓기'],['KeyD','D','오른쪽'],['KeyF','F','인사'],['ArrowUp','↑','뛰기, 줄에서 오르기']],
  [['ShiftLeft','Shift','앞으로 힘주기, 달리기'],['KeyZ','Z','크기 바꾸기'],['KeyC','C','구르기'],['KeyV','V','캐릭터 바꾸기'],['ArrowDown','↓','내려가기, 줄 늘이기']],
  [['Space','스페이스','뛰기, 줄에서 날아가기. 공중에서 한 번 더 누르면 날개','wide'],['ArrowLeft','←','왼쪽'],['ArrowRight','→','오른쪽']]]
// 지금 놀이에서 뜻이 달라지는 단추. info.keys의 열쇠는 input.js의 움직임 이름(roll)이나 조이스틱 이름(l1), 자판 이름(KeyC)이다.
const ACTS={cross:'jump',square:'dash',triangle:'greet',circle:'crouch',r2:'rope',l2:'aim',r1:'throw',l1:'roll',r3:'size'}
const meaning=([name,pads,,keys])=>{if(pads[0]==='share') return at==='play'?'사진 찍기':pal?.on?shareUse():name;const own=!pal?.on&&modules[mode.id]?.info?.keys||{},k=[ACTS[pads[0]],...pads,...keys].find(k=>own[k]);return k?own[k]:name}
let pressing=''
function shine(names,box=el('panel')){
  const k=names.join();if(k===pressing) return
  pressing=k;fresh=false;box.querySelectorAll('[data-b]').forEach(e=>e.classList.toggle('lit',e.dataset.b.split(' ').some(b=>names.includes(b))))
}
/* 멈춤 메뉴와 옵션. 어디서 열어도 같은 판이고, 동그라미를 누르면 PARENT에 적힌 판으로 돌아간다. */
const PARENT={opts:()=>at==='play'||(at==='video'&&input)?'pause':null,stop:()=>'pause',help:()=>'opts',pick:()=>'opts',modes:()=>'stop',pieces:()=>'modes',make:()=>'pick',draw:()=>'make',foot:()=>editing?'pick':'make',hand:()=>'foot',name:()=>'hand',sure:()=>doubt.from}
const parent=()=>PARENT[who]?.()??null
const kept={} // 판마다 마지막에 고른 줄. 뒤로 돌아오면 그 줄부터 고른다
let doubt=null,pausedFilm=false
// 하던 것이 사라질 때만 되묻는다. shortcut: 10초를 넘겼으면 잃을 것이 있다고 본다. 놀이가 진행을 알려 주게 되면 그것을 쓴다.
const careful=(label,fn)=>()=>{
  if(!game||mode.id==='free'||game.over||game.played<10) return fn()
  doubt={label,fn,from:who};visit('sure')()
}
function menus(){
  const f=el('floor'),film=at==='video',menu=(title,...n)=>panel('half menu',html(`<h1>${title}</h1>`),...n),leave=()=>button('close','뒤로',visit(parent()))
  pressing=''
  if(who==='lost'){menu('조이스틱이 빠졌어요',html('<p>다시 꽂으면 이어서 해요.</p>'),rows(row('keys','자판으로 이어 하기','',()=>{padGone=false;visit(null)()}),row('quit','처음 화면으로','',()=>go('home'))));return put(f,padView())}
  if(who==='pause'){
    const places=[film&&wall&&emptySpot()&&'avoid','full'].filter(Boolean),now=spot.mode==='avoid'&&places.length<2?'full':spot.mode // 바꿀 자리가 없으면 줄을 두지 않는다
    menu(film?'영상 메뉴':'잠깐 멈췄어요',rows(row('resume',film?'이어 보기':'이어 하기','',visit(null)),
      film&&wall&&places.some(m=>m!==now)&&dial('spot','화면 자리',places.map(m=>m==='full'?'벽 가득':'물건 피하기'),places.indexOf(now),n=>setSpot({mode:places[n]}),'직접 둔 곳'),
      film&&dial('pal','캐릭터',['숨기기','함께 보기'],+!!pal,n=>safely(palShow)(!!n)),
      film&&tube&&(tubeAt.signed?row('login','로그인됨','유튜브',()=>say('유튜브에 로그인되어 있어요. 꺼도 남아요')):row('login','유튜브 로그인','노트북에서',()=>{pausedFilm=false;visit(null)();say('노트북에 뜬 창에서 로그인하세요. 벽에는 나오지 않아요');return tube.login()})),
      row('opts','옵션','',visit('opts')),row('stop',film?'그만 보기':'그만하기','',visit('stop'))))
    return put(f,padView(true))
  }
  if(who==='opts'){
    menu('옵션',rows(row('help','조작 보기','',visit('help')),
      dial('sound','소리',['끔','1','2','3','4','5'],volume(),n=>{setVolume(n);paperSound.play('tap')}),
      dial('rumble','진동',['끔','켬'],+rumbleOn(),n=>{localStorage.setItem('rumble',n);if(n) remote.rumble?.(.5,160)}),
      row('who','캐릭터 바꾸기',chosen,visit('pick')),
      dial('guide','벽에 나오는 안내',['끔','켬'],+guideOn(),n=>localStorage.setItem('guide',n)),
      charge()?.fix&&row(charge().fix[0],charge().fix[1],'',charge().fix[2])),charge()?.help&&html(`<p>${charge().help}</p>`))
    return put(f,leave(),padView(true))
  }
  if(who==='stop'){
    menu(film?'그만 보기':'그만하기',rows(
      film?input===video&&!video.srcObject&&row('again','처음부터 보기','',()=>{video.currentTime=0;pausedFilm=true;visit(null)()}):mode.id!=='free'&&row('again','이 놀이 처음부터',nameOf(mode.id)[0],careful('처음부터 하기',()=>playMode(mode.id,mode.options))),
      film?row('other','다른 영상 고르기','',()=>{if(tube){pausedFilm=false;if(tubeAt.view==='watch') tube.input('back');return visit(null)()}player.stop();youtube=false;say('');render();lead()}):row('modes','다른 놀이 고르기','지금은 '+nameOf(mode.id)[0],visit('modes')),
      row('quit','처음 화면으로',!film&&mode.id!=='free'&&!game?.over?'돌아오면 이어 해요':'',()=>go('home'))))
    return put(f,leave(),padView(true))
  }
  if(who==='sure'){
    menu(doubt.title||'지금까지 한 것이 사라져요',rows(row('resume',doubt.keep||'계속 하기','',visit(null)),row('sure',doubt.label,'',()=>doubt.fn())))
    return put(f,leave(),padView(true))
  }
  if(who==='help'){
    const special=helpNow();if(special){
      const pad=remote.pad().connected,li=([keys,b,key,use])=>pad?`<li data-b="${keys}"><b>${b}</b>${use||shareUse()}</li>`:key?`<p data-b="${key[0]}"><b>${key[1]}</b>${use||shareUse()}</p>`:''
      const [title,[n,...all]]=special,L=all.slice(0,n),R=all.slice(n)
      panel('half help',html(`<h1>조작 보기: ${title}</h1>`),pad?html(`<div class="board"><ul>${L.map(li).join('')}</ul>${PAD}<ul>${R.map(li).join('')}</ul></div>`):html(`<div class="keyboard"><div>${L.map(li).join('')}</div><div>${R.map(li).join('')}</div></div>`))
      return put(f,leave(),html(`<p class="hint">${hint()}</p>`),padView(true))
    }
    const on=remote.pad().connected,line=h=>`<li data-b="${h[1].join(' ')}"><b>${h[2]}</b>${meaning(h)}</li>`,word=(c,n)=>{const h=HELP.find(h=>h[3].includes(c)),m=h&&meaning(h);return h&&m!==h[0]?m:n}
    const L=[0,15,6,9,10,13,12,7],R=[5,8,3,4,1,2,11,14]
    panel('half help',html(`<h1>조작 보기${pal?.on?': 영상 위 캐릭터':at!=='play'||mode.id==='free'?'':': '+nameOf(mode.id)[0]}</h1>`),on?
      html(`<div class="board"><ul>${L.map(i=>line(HELP[i])).join('')}</ul>${PAD}<ul>${R.map(i=>line(HELP[i])).join('')}</ul></div>`):
      html(`<div class="keyboard">${KEYS.map(r=>`<div>${r.map(([c,k,n,w])=>`<p data-b="${c}" class="${w||''}"><b>${k}</b>${word(c,n)}</p>`).join('')}</div>`).join('')}</div>`))
    return put(f,leave(),html(`<p class="hint">${hint()}</p>`),padView(true))
  }
  if(who==='modes'){
    panel('half room',html('<h1>무엇을 하고 놀까요?</h1>'),html('<div class="things"></div>'))
    el('panel').lastElementChild.append(...MODES.map(id=>{
      const [name,line]=nameOf(id),b=button('mode-'+id,`${THINGS[id]}<b>${name}</b><small>${modules[id]?line:'아직 열 수 없어요'}</small>`,id==='puzzle'?visit('pieces'):careful(name+' 하기',()=>playMode(id)))
      b.className='thing '+id;b.disabled=!modules[id];b.setAttribute('aria-pressed',id===mode.id);return b
    }))
    return put(f,leave(),padView(true))
  }
  if(who==='pieces'){
    const cut=n=>{const c=n===4?2:3,r=n/c;let d='';for(let i=1;i<c;i++) d+=`M${8+i*104/c} 8q-5 ${32/r} 0 ${64/r}t0 ${64/r}${r>2?`t0 ${64/r}`:''}`;for(let i=1;i<r;i++) d+=`M8 ${8+i*64/r}q${52/c} -5 ${104/c} 0t${104/c} 0${c>2?`t${104/c} 0`:''}`;return `<svg viewBox="0 0 120 80" aria-hidden="true"><path fill="#2b2320" d="M0 0h120v80H0z"/><path fill="#ee8c5c" d="M8 8h104v64H8z"/><circle cx="82" cy="30" r="10" fill="#fff0c4"/><path fill="#5b5478" d="M8 50l28-20 22 14 24-16 30 20v24H8z"/><path d="${d}" fill="none" stroke="#2b2320" stroke-width="2.6"/></svg>`}
    panel('half',html('<h1>몇 조각으로 할까요?</h1>'),html('<div class="cuts"></div>'),html(`<p>${photos.length?'액자에 넣은 사진으로 맞춰요.':'액자에 사진이 없어서 노을 그림으로 맞춰요.'}</p>`))
    el('panel').querySelector('.cuts').append(...[4,6,9].map(n=>{const b=button('cut-'+n,`${cut(n)}<b>${n}조각</b>`,careful(n+'조각 맞추기',()=>playMode('puzzle',{pieces:n})));b.className='thing';return b}))
    return put(f,leave(),!photos.length&&button('photo','내 사진으로 하기',()=>el('pictures').click()),padView(true))
  }
  character()
}
// 방에 놓인 물건 네 가지. 신발은 바닥에, 스탠드는 탁자에, 액자는 벽에, 전구는 천장에 있다.
const THINGS={
  free:'<svg viewBox="0 0 200 210" aria-hidden="true"><g fill="none" stroke="#a99873" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round"><path d="M10 120C50 60 90 150 128 92S176 40 190 52"/></g><path d="M26 192c0-22 8-40 12-48h30c2 12 12 20 30 24 14 3 18 12 18 24z" fill="#ffc9a1"/><path d="M26 192h90v9H26z" fill="#e58f66"/><path d="M98 192c0-20 6-36 10-44h28c2 11 10 18 26 22 13 3 17 11 17 22z" fill="#ffc9a1"/><path d="M98 192h81v9H98z" fill="#e58f66"/><path d="M52 150l16-4M54 160l18-5M122 153l14-4M124 162l16-4" stroke="#33230d" stroke-width="3"/></svg>',
  moth:'<svg viewBox="0 0 200 210" aria-hidden="true"><path d="M58 40h62l22 58H36z" fill="#f6ddb0"/><path d="M36 98h106l30 90H6z" fill="#f6ddb0" opacity=".16"/><path d="M86 98h6v72h-6z" fill="#a99873"/><path d="M60 170h58v10H60z" fill="#a99873"/><path d="M14 180h150v9H14zM28 189h8v20h-8zM142 189h8v20h-8z" fill="#8b5e34"/><g transform="translate(150 62) rotate(18)"><path d="M0 0L-34 -24L-28 12Z" fill="#e9dcc2"/><path d="M0 0L34 -24L28 12Z" fill="#cfc3a3"/><path d="M0 2L-20 26L-4 14Z" fill="#cfc3a3"/><path d="M0 2L20 26L4 14Z" fill="#e9dcc2"/><path d="M0 -8L4 18L0 24L-4 18Z" fill="#6e5a3a"/><path d="M-26 -12l14 8M-22 -2l12 4M26 -12l-14 8" stroke="#6e5a3a" stroke-width="1.6"/></g></svg>',
  puzzle:'<svg viewBox="0 0 200 210" aria-hidden="true"><path d="M100 8L58 40M100 8l42 32" stroke="#a99873" stroke-width="3"/><path d="M26 38h148v112H26z" fill="#8b5e34"/><path d="M38 50h124v88H38z" fill="#33230d"/><path d="M38 50h60l4 22-6 22H38z" fill="#ee8c5c"/><path d="M104 96l-5 20 4 22h59V94z" fill="#96566a"/><path d="M38 96h56l5 20-3 22H38z" fill="#5b5478"/><g transform="translate(142 178) rotate(17)"><path d="M-30-22h58l3 22-5 22h-56l4-20z" fill="#fac48c"/><circle cx="4" cy="0" r="11" fill="#fff0c4"/></g></svg>',
  lights:'<svg viewBox="0 0 200 210" aria-hidden="true"><g stroke="#a99873" stroke-width="3" fill="none"><path d="M100 0v64M44 0v26M158 0v96"/></g><circle cx="100" cy="98" r="58" fill="#ffd98c" opacity=".22"/><path d="M90 62h20v14H90zM38 24h13v9H38zM151 94h14v10h-14z" fill="#a99873"/><path d="M100 76c22 0 32 16 32 30s-10 28-32 28-32-14-32-28 10-30 32-30z" fill="#ffeec6"/><path d="M44 33c12 0 18 9 18 17s-6 17-18 17-18-9-18-17 6-17 18-17zM158 104c13 0 20 10 20 19s-7 18-20 18-20-9-20-18 7-19 20-19z" fill="#6e6043" stroke="#a99873" stroke-width="2.4"/></svg>'
}
/* 캐릭터 고르기. 고른 이름은 localStorage의 character에 남긴다. */
const figures=import('./character.js')
// 캐릭터를 작은 종이에 그린다. walk면 화면에 있는 동안 걷는다.
function figure(data,w,h,walk){
  const c=page(w,h),x=c.getContext('2d')
  figures.then(async m=>{
    const who=data?await m.loadCharacter(data):m.defaultCharacter,H=.84*h/who.height,still=matchMedia('(prefers-reduced-motion: reduce)').matches
    const show=t=>{
      x.clearRect(0,0,w,h)
      const go=walk&&!still,p=go?Math.abs((t/2600)%2-1):.5,face=(t/2600)%2>1?-1:1
      who.draw(x,w,H,{x:.18+.64*p,y:.94*h/H,pose:go?'walk':'stand',phase:t/420,time:t/1000,facing:go?-face:1})
      if(go&&(c.isConnected||t===0)) requestAnimationFrame(show)
    }
    show(0)
  }).catch(e=>say(e.message))
  return c
}
async function refresh(){
  const m=await figures
  maker??=await import('./maker.js')
  const kept=await m.listSavedCharacters().catch(()=>[]),pack=await maker.packs().catch(()=>({characters:[],errors:[]}))
  extra=[...kept.map(data=>({data,own:true})),...pack.characters.map(data=>({data}))]
  if(pack.errors.length) say(`캐릭터 묶음 ${pack.errors[0].id}: ${pack.errors[0].reason}`)
  if(chosen!=='모리'&&!extra.some(e=>e.data.name===chosen)) choose('모리')
}
let editing=null // 이미 있는 캐릭터를 고치는 중이면 그 이름
function choose(name){chosen=name;localStorage.setItem('character',name)}
// 화면 위에 여는 판. null이면 모두 닫고 하던 화면으로 돌아간다.
const visit=next=>()=>{
  const back=!!who&&next===parent(),old=who
  kept[who||at]=document.activeElement?.dataset?.id;who=next;if(next!==old) said=''
  if(at==='play') game?.pause(!!next)
  if(at==='video'){
    pal?.listen(!next&&pal.on)
    if(next&&!old&&input===video&&!video.srcObject&&!video.paused){pausedFilm=true;video.pause()}
    if(next&&!old&&tube&&tubeAt.view==='watch'&&tubeAt.playing){pausedFilm=true;tube.input('pause')}
    if(!next&&pausedFilm){pausedFilm=false;tube?tube.input('pause'):video.play().catch(()=>{})}
    aim()
  }
  if(!next){document.activeElement?.blur();if(!game&&at==='play'&&ready()) enter()}
  render()
  if(boardOn()) lead(!next||back?kept[next||at]:'')
  if(next==='pick') refresh().then(()=>{if(who==='pick') render()}).catch(()=>{})
}
function character(){
  const f=el('floor'),back=to=>button('prev','이전',visit(to))
  const step=(title,body,...buttons)=>{panel(who==='pick'||who==='make'?'half menu':'half',html(`<h1>${title}</h1>`),body,who==='pick'&&!remote.pad().connected&&html('<p>조이스틱을 꽂았다면 아무 단추나 한 번 눌러 주세요.</p>'));put(f,...buttons)}
  const views={
    pick(){
      const card=(name,data)=>{
        const li=row('who-'+name,name,chosen===name?'지금 캐릭터':'',async()=>{const hero=await heroOf(name);choose(name);erased=null;game?.wear(hero,name);pal?.wear(hero);visit('opts')()}),b=li.firstElementChild
        b.classList.add('who');b.prepend(figure(data,136,168));b.setAttribute('aria-pressed',chosen===name)
        return li
      }
      const own=extra.find(e=>e.own&&e.data.name===chosen)
      step('누가 돌아다닐까요?',rows(card('모리'),...extra.map(e=>card(e.data.name,e.data)),row('new','새 캐릭터 만들기','',visit('make'))),
        button('close','뒤로',visit('opts')),
        own&&button('fix','발과 손 다시 맞추기',()=>{mine=structuredClone(own.data);editing=mine.name;visit('foot')()}),
        own&&button('erase',`${chosen} 지우기`,async()=>{erased=own.data;await (await figures).deleteSavedCharacter(chosen);choose('모리');game?.wear(await heroOf('모리'),'모리');await refresh();render()}),
        erased&&button('undo','지운 캐릭터 되돌리기',async()=>{await (await figures).saveCharacter(erased);const {name}=erased;erased=null;await refresh();choose(name);game?.wear(await heroOf(name),name);render()}))
    },
    make(){
      step('어떻게 만들까요?',rows(row('load','그림 불러오기','배경은 저절로 지워요',()=>el('sprite').click()),row('draw','직접 그리기','',visit('draw'))),back('pick'))
    },
    draw(){
      const COLORS=[['살구','#ffb38a'],['노랑','#ffd166'],['연두','#9fd98b'],['하늘','#8cc8f0'],['분홍','#f0a3c0'],['흰색','#fff6e4'],['진갈색','#4a2f28']]
      const c=page(480,480),x=c.getContext('2d',{willReadFrequently:true}),body=html(`<div class="beside"><div class="paper big"></div><div class="step">
        <fieldset class="line"><legend>색</legend>${COLORS.map(([n,v],i)=>`<label class="ink" style="--c:${v}"><input type="radio" name="ink" value="${v}" aria-label="${n}"${i?'':' checked'}></label>`).join('')}<label class="ink erase"><input type="radio" name="ink" value="" aria-label="지우개"><span>지우개</span></label></fieldset>
        <label class="line">굵기<input type="range" min="6" max="80" value="34"></label></div></div>`)
      let pen,inked=false;const past=[]
      c.setAttribute('aria-label','그림 그리는 종이');body.firstElementChild.append(c)
      x.lineCap=x.lineJoin='round'
      const at=e=>{const r=c.getBoundingClientRect();return [(e.clientX-r.left)*480/r.width,(e.clientY-r.top)*480/r.height]}
      c.onpointerdown=e=>{past.push(x.getImageData(0,0,480,480));if(past.length>20) past.shift();c.setPointerCapture(e.pointerId);pen=at(e);c.onpointermove(e)}
      c.onpointermove=e=>{
        if(!pen) return
        const p=at(e),ink=body.querySelector('[name=ink]:checked').value
        x.globalCompositeOperation=ink?'source-over':'destination-out';x.strokeStyle=ink||'#000';x.lineWidth=+body.querySelector('[type=range]').value
        x.beginPath();x.moveTo(...pen);x.lineTo(...p);x.stroke();pen=p;if(ink) inked=true
      }
      c.onpointerup=()=>{pen=null}
      step('종이에 그려 보세요',body,button('next','다 그렸어요',async()=>{
        if(!inked) throw Error('종이에 먼저 그려 주세요.')
        await receive(await new Promise(r=>c.toBlob(r)),false)},'main'),button('undo','되돌리기',()=>{const p=past.pop();if(p) x.putImageData(p,0,0)}),button('clear','다 지우기',()=>{past.push(x.getImageData(0,0,480,480));x.clearRect(0,0,480,480)}),back('make'))
    },
    foot(){
      const body=html('<div class="beside"><div class="paper"><hr></div><div class="step"><label class="line">위아래<input type="range" min="0" max="1" step=".01"></label><label class="line">좌우<input type="range" min="0" max="1" step=".01"></label></div></div>'),box=body.firstElementChild,[up,side]=body.querySelectorAll('input')
      up.value=mine.foot[1];side.value=mine.foot[0]
      const show=()=>{mine.foot=[+side.value,+up.value];box.querySelector('canvas')?.remove();box.prepend(figure(mine,320,320))}
      up.oninput=side.oninput=show;show()
      step('발을 선에 맞추세요',body,button('next','다음',visit('hand'),'main'),back(editing?'pick':'make'))
    },
    hand(){
      const body=html('<div class="beside"><div class="paper"></div><div class="step"><p>줄이 나오는 손이에요. 그림에서 손을 누르세요.</p><label class="line">위아래<input type="range" min="0" max="1" step=".01"></label><label class="line">좌우<input type="range" min="0" max="1" step=".01"></label></div></div>'),box=body.firstElementChild,[up,side]=body.querySelectorAll('input')
      const img=new Image(),mark=html('<i class="spot"></i>'),frame=html('<div class="fig"></div>');img.src=mine.poses.stand;img.alt='';img.draggable=false;frame.append(img,mark);box.append(frame)
      const show=()=>{mark.hidden=!mine.hand;const [x,y]=mine.hand||[.8,.55];mark.style.left=x*100+'%';mark.style.top=y*100+'%';up.value=y;side.value=x;next.textContent='다음'}
      const next=button('next','다음',visit('name'),'main')
      up.oninput=side.oninput=()=>{mine.hand=[+side.value,+up.value];show()}
      frame.onpointerdown=e=>{const r=img.getBoundingClientRect();mine.hand=[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height].map(v=>Math.round(100*Math.max(0,Math.min(1,v)))/100);show()}
      show()
      step('손은 어디인가요?',body,next,button('skip','건너뛰기',()=>{delete mine.hand;visit('name')()}),back('foot'))
    },
    name(){
      const body=html('<div class="beside"><div class="paper"><hr></div><input type="text" aria-label="캐릭터 이름" maxlength="12" placeholder="12자까지"></div>'),name=body.lastElementChild
      body.firstElementChild.prepend(figure(mine,320,320));name.value=mine.name==='내 캐릭터'?'':mine.name
      const done=safely(async()=>{
        const n=name.value.trim()
        if(!n){name.focus();throw Error('이름을 한 글자라도 쓰세요.')}
        if(n==='모리'||(n!==editing&&extra.some(e=>e.data.name===n))) throw Error('같은 이름이 있어요. 다른 이름을 쓰세요.')
        mine.name=n;const m=await figures;await m.saveCharacter(mine);if(editing&&editing!==n) await m.deleteSavedCharacter(editing)
        choose(n);await refresh();say('');mine=editing=null;game?.wear(await heroOf(n),n);visit(null)()
      })
      name.onkeydown=e=>{if(e.key==='Enter') done()}
      step('이름을 지어 주세요',body,button('next',at==='play'?'저장하고 놀기':'저장하기',done,'main'),back('hand'))
    }
  }
  if(!mine&&['foot','hand','name'].includes(who)) who='pick'
  views[who]()
}
async function receive(file,remove=true){
  maker??=await import('./maker.js')
  editing=null
  try{mine=await maker.importImage(file,{remove})}catch(e){throw /[가-힣]/.test(e.message)?e:Error('이 그림은 열지 못했어요. png나 jpg 그림으로 골라 보세요.')}
  say('');visit('foot')()
}
el('sprite').onchange=safely(async e=>{const [file]=e.target.files;e.target.value='';if(file) await receive(file)})

/* 조이스틱. 자판은 놀이 때만 input.js가 듣고, 메뉴에서는 조이스틱만 본다. */
const remote=createInput({navigator,addEventListener:(t,f)=>/^key/.test(t)||addEventListener(t,f),removeEventListener:(t,f)=>removeEventListener(t,f)})
let warned=false,held=false
remote.onPad(({connected:on,name})=>{
  const first=on&&!held;padGone=!on&&held;held||=on
  if(!on) warned=false
  if(game&&padGone&&!who) visit('lost')()
  else if(game&&on){if(who==='lost') visit(null)();game.tell(name+' 연결됨',2,first&&!game.over&&guideOn()?walkHint(true):'')}
  if(at) render()
})
let nativePower,webPower,webStarted=false
function showPower(v){
  if(!v||Object.keys(v).every(k=>power[k]===v[k])) return
  power=v
  const low=v.level!==null&&v.level<=20&&!v.charging
  if(low&&!warned){warned=true;game?.tell('조이스틱 배터리가 적어요. 충전해 주세요')}
  if(v.charging) warned=false
  if(at) render()
}
battery.onChange(v=>{webPower=v;showPower(nativePower||v)})
async function checkPower(){
  nativePower=await fetch('/api/battery',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    .then(r=>r.ok?r.json():null).catch(()=>null)
  showPower(nativePower||webPower)
  if(!nativePower&&!webStarted){webStarted=true;battery.resume().catch(()=>{})}
  setTimeout(checkPower,nativePower?60000:5000)
}
checkPower()
async function askBattery(){
  if(await battery.connect()) say('');else say('아직 고르지 않았어요. 창에서 Wireless Controller를 누른 뒤 ‘연결’을 누르세요')
}
// 조이스틱의 남은 배터리를 말로. 못 읽으면 help에 까닭을, fix에 누를 단추를 준다.
function charge(){
  const {connected:on,name}=remote.pad(),{level,charging,full,why}=power
  if(!on) return null
  if(level!==null) return {text:charging?`충전 중, 배터리 ${level}%`:full?'배터리 가득':`배터리 ${level}%${level<=20?', 충전해 주세요':''}`}
  if(name==='게임패드') return {text:'배터리는 알 수 없어요',help:'이 조이스틱은 남은 배터리를 알려 주지 않아요'}
  if(!battery.supported()) return {text:'배터리는 알 수 없어요',help:'이 브라우저는 배터리를 읽지 못해요. 크롬으로 여세요'}
  if(why==='choose') return {text:'배터리 보기를 한 번 켜 주세요',help:'배터리를 보려면 마우스로 ‘배터리 보기’를 누르고, 뜨는 창에서 Wireless Controller를 고른 뒤 ‘연결’을 누르세요. 처음 한 번만 하면 돼요',fix:['battery','배터리 보기',askBattery]}
  if(why==='mute') return {text:'배터리를 못 읽었어요',help:'배터리를 못 읽었어요. 조이스틱을 껐다 켜거나 다시 읽어 보세요',fix:['battery-again','배터리 다시 읽기',()=>battery.retry()]}
  return {text:'배터리 읽는 중',help:'배터리를 읽는 중이에요'}
}
// 바닥에 놓인 조이스틱. 앞쪽 빛 막대 길이가 남은 배터리다.
function padView(words){
  const {connected:on,name}=remote.pad();if(!on&&!padGone) return null
  const {level,charging}=power,low=on&&level!==null&&level<=20&&!charging
  const text=!on?'조이스틱이 빠졌어요':level===null?'':charge().text
  const bar=!on?'':level===null?'<g fill="#f7ead0"><circle cx="56" cy="22" r="2"/><circle cx="64" cy="22" r="2"/><circle cx="72" cy="22" r="2"/></g>':`<rect class="${charging?'breathe':''}" x="49" y="19" width="${Math.max(3,30*level/100)}" height="6" rx="3" fill="${low?'#ff9a66':'#ffe9bd'}"/>`
  return html(`<div class="pad" role="img" aria-label="${on?name+' 연결됨':'조이스틱 빠짐'}${text&&on?'. '+text:''}"><svg viewBox="10 0 108 74">${charging?'<path d="M64 16C64 3 92 2 112 8" fill="none" stroke="#f6ddb0" stroke-width="3"/>':''}<ellipse cx="64" cy="64" rx="46" ry="8" fill="#3b2912" opacity=".52"/><g${on?'':' opacity=".45"'}><path d="M22 46C22 28 32 22 44 22H84C96 22 106 28 106 46L112 61C114 68 105 71 99 66L88 53C85 50 82 49 78 49H50C46 49 43 50 40 53L29 66C23 71 14 68 16 61Z" fill="#e3d8bd"/><path d="M35 30v12M29 36h12" stroke="#a3946d" stroke-width="4"/><g fill="#a3946d"><circle cx="93" cy="30" r="3"/><circle cx="99" cy="36" r="3"/><circle cx="93" cy="42" r="3"/><circle cx="87" cy="36" r="3"/><circle cx="51" cy="46" r="6"/><circle cx="77" cy="46" r="6"/></g><rect x="47" y="17" width="34" height="10" rx="5" fill="#3b2912"/></g>${bar}${on?'':'<path d="M48 44l12-10M68 27l12-10" stroke="#f7ead0" stroke-width="4"/>'}</svg>${words||low||!on?`<span>${on&&words?name+' 연결됨':''}${text?`<small>${text}</small>`:''}</span>`:''}</div>`)
}
// 어느 화면이든 조이스틱만으로 고른다. 십자키는 그쪽에 있는 가장 가까운 단추로 옮기고, X는 누르고, 동그라미는 뒤로 간다.
// 옆 벽의 목록은 벽에 비추지 않으므로 넣지 않는다. 동그라미로 처음 화면에 가면 같은 것이 다 있다.
const padList=()=>[...el('panel').querySelectorAll('button,input,select'),...(at==='decor'?el('points').querySelectorAll('.tag'):[]),...el('floor').querySelectorAll('button,input,select'),...el('sharing').querySelectorAll('button')].filter(b=>!b.disabled&&b.offsetParent)
function padNext(list,now,dx,dy){
  const box=e=>(e.type==='checkbox'||e.type==='radio'?e.closest('label')||e:e).getBoundingClientRect(),r=box(now);let best=null,least=Infinity
  for(const b of list){
    if(b===now) continue
    const q=box(b),far=dx?(dx>0?q.left-r.right:r.left-q.right):dy>0?q.top-r.bottom:r.top-q.bottom
    const ahead=dx?dx*(q.left+q.right-r.left-r.right)/2:dy*(q.top+q.bottom-r.top-r.bottom)/2
    if(far<-4&&ahead<Math.max(8,(dx?Math.min(q.width,r.width):Math.min(q.height,r.height))*.6)) continue
    // 옆으로 비켜난 만큼은 멀게 친다. 겹쳐 보이는 것이 먼저다.
    const off=dx?Math.max(0,q.top-r.bottom,r.top-q.bottom):Math.max(0,q.left-r.right,r.left-q.right),mid=dx?Math.abs(q.top+q.bottom-r.top-r.bottom)/2:Math.abs(q.left+q.right-r.left-r.right)/2
    const score=Math.max(0,far)+3*off+.2*mid;if(ahead>0&&score<least){least=score;best=b}
  }
  return best
}
// 크롬은 조이스틱 단추로는 새 창, 파일 고르기, 화면 공유를 열어 주지 않는다.
const HAND_ONLY=b=>/^(open|take|share|switch|file|load|photo|choose|battery)$/.test(b.dataset.id)||(at!=='play'&&b.dataset.id==='resume')
// 처음에 골라 둘 단추
const chief=()=>el('panel').querySelector('.big,[aria-pressed=true],.thing:not(:disabled),.row')||el('floor').querySelector('.main:not(:disabled)')||padList()[0]
const lead=id=>(id&&padList().find(b=>b.dataset.id===id)||chief())?.focus()
function padMenu(p){
  const list=padList(),here=boardOn()||list.includes(document.activeElement),main=chief(),now=list.includes(document.activeElement)?document.activeElement:main
  const focus=b=>{document.body.classList.add('padnav');fresh=false;b?.focus()},dx=(p.right?1:0)-(p.left?1:0),dy=(p.down?1:0)-(p.up?1:0)
  if(dx||dy){
    if(!here) return focus(main)
    if(dx&&now.turn){document.body.classList.add('padnav');return now.turn(dx)}
    if(dx&&now.type==='range'){now[dx<0?'stepDown':'stepUp'](4);return now.dispatchEvent(new Event('input'))}
    if(dx&&now.tagName==='SELECT'){const i=now.selectedIndex+dx;if(now.options[i]){now.selectedIndex=i;now.dispatchEvent(new Event('change'))}return}
    return focus(padNext(list,now,dx,dy))
  }
  if(p.confirm){
    if(!here) return focus(main) // 무엇이 눌릴지 먼저 보인다
    const b=now;if(!b) return
    document.body.classList.add('padnav')
    if(HAND_ONLY(b)&&!navigator.userActivation?.isActive) return say('크롬이 조이스틱으로는 열어 주지 않아요. 이 단추만 마우스로 눌러 주세요')
    remote.used();b.click()
  }else if(p.back) padBack()
  // OPTIONS는 열린 메뉴를 한 번에 닫고, 닫혀 있으면 옵션을 연다. 만들던 캐릭터는 한 단계씩만 돌아간다.
  else if(p.options){if(who?/^(make|draw|foot|hand|name)$/.test(who):shooting||focusing||(youtube&&!input)) padBack();else visit(who?null:'opts')()}
}
// 영상이 나오는 동안: X는 멈추고 잇기, 왼쪽 오른쪽은 10초씩, 동그라미와 OPTIONS는 메뉴
function padFilm(p){
  const film=input===video&&!video.srcObject
  if(p.back||p.options||(p.confirm&&!film)) return visit('pause')()
  if(p.confirm) return video.paused?video.play().catch(()=>{}):video.pause()
  if(film&&(p.left||p.right)) video.currentTime+=p.right?10:-10
}
function padBack(){
  if(at==='video'&&gamesOpen&&!gameSession&&!who){gamesOpen=false;render();lead('games');return}
  if(who==='lost') padGone=false
  if(who) return visit(parent())()
  const id=at==='decor'?tray&&'close':at==='video'?youtube&&!input&&'back':at==='fix'?focusing&&'focus-done':at==='measure'&&shooting&&'stop',b=id&&el('floor').querySelector(`[data-id="${id}"]`)
  if(b) return b.click()
  if(at!=='home') go('home')
}
// 옛 input.js에 buttons()가 없을 때도 표준 배치 조이스틱은 밝힌다.
const RAW=['cross','circle','square','triangle','l1','r1','l2','r2','share','options','l3','r3','dpad','dpad','dpad','dpad',null,'touch']
const padButtons=()=>remote.buttons?.()||[...navigator.getGamepads?.()||[]].filter(Boolean).flatMap(p=>[...p.buttons.map((b,i)=>b.pressed&&RAW[i]),Math.hypot(p.axes[0],p.axes[1])>.4&&'ls',Math.hypot(p.axes[2],p.axes[3])>.4&&'rs']).filter(Boolean)
// Keep sampling short taps between slow video frames. pressed() shares edge state.
setInterval(()=>{shareTick();if(tube&&at==='video'&&!who&&!pal?.on) remoteTick()},32)
// 영상에서의 SHARE와 P. 짧은 것은 뗄 때, 긴 것은 0.6초가 되는 순간 정한다. 다른 화면에서 누르고 온 것은 세지 않는다.
let shareAt=0,shareWas=false,shareKey=false
function shareTick(){
  if(gameSession)return
  const down=shareKey||padButtons().includes('share'),now=performance.now(),live=at==='video'&&input&&!who
  if(!live) shareAt=0
  else if(down&&!shareWas) shareAt=now
  else if(shareAt&&(!down||now-shareAt>=600)){const long=now-shareAt>=600;shareAt=0;safely(()=>long?palShow(!pal):palToggle())()}
  shareWas=down
  // 지난번에 함께 보던 사람에게는 영상이 나오면 알아서 앉아 있는다
  if(!gameSession&&live&&!pal&&palTried!==input&&localStorage.getItem('stay')==='1'&&(!tube||tubeAt.view==='watch')){palTried=input;safely(()=>palCall(pal=>pal.sit()))()}
}
function remoteTick(){
  if(gameSession)return
  if(performance.now()<cooldown){remote.pressed();return}
  // 고르는 화면에서는 방향을 누르고 있으면 이어서 움직인다
  const p=remote.pressed(byMenu()?200:tube&&at==='video'?tubeAt.view==='search'?120:200:0);if(document.hidden) return
  if(Object.values(p).some(Boolean)){const slept=asleep();wake();if(slept){fresh=false;document.body.classList.add('padnav');return}}
  if(who==='help'){if(remote.pad().connected) shine(padButtons());if(p.back||p.options) p.back?padBack():visit(null)();return}
  if(who) return padMenu(p)
  if(at==='video'&&input){
    if(p.share) return
    if(pal?.on) return p.options?visit('pause')():p.touch&&safely(nextCharacter)() // 조이스틱은 캐릭터에게만 간다
    return tube?padTube(p):padFilm(p)
  }
  if(at==='decor'&&ready()) return padDecor(p)
  if(at==='measure'&&fine&&wall&&!busy&&!shooting) return padWall(p)
  if(at!=='play'||!game) return padMenu(p)
  if(game.over&&(p.confirm||p.back)) game.choose(p.confirm)
  else if(p.options) visit('pause')()
  else if(p.share) game.snap()
  else if(p.touch) safely(nextCharacter)()
}
// 돌아다니는 동안의 자판. 움직이는 키는 input.js가 읽는다.
function roamKey(e){
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey) return
  if(e.key==='Escape') visit('pause')()
  else if(game.over&&(e.code==='KeyS'||e.code==='Space'&&!e.target.closest?.('button'))) game.choose(e.code==='Space')
  else if(e.code==='KeyP') game.snap()
  else if(e.code==='KeyV') safely(nextCharacter)()
}
const downKeys=new Set()
addEventListener('keyup',e=>{downKeys.delete(e.code==='ShiftRight'?'ShiftLeft':e.code);if(who==='help'&&!remote.pad().connected) shine([...downKeys])})
addEventListener('keyup',e=>{if(e.code==='KeyP'&&shareKey){shareKey=false;shareTick()}})
addEventListener('blur',()=>{downKeys.clear();shareKey=false})

/* 자판 */
addEventListener('keydown',e=>{
  wake()
  document.body.classList.remove('padnav')
  if(at==='video'&&input&&!who&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.target.closest?.('input,select')){
    if(e.code==='KeyP'&&tubeAt.view!=='search'){e.preventDefault();shareKey=true;return shareTick()}
    if(pal?.on){if(e.key==='Escape') visit('pause')();if(e.key!=='Tab'&&!e.target.closest?.('button')) e.preventDefault();return}
  }
  if(tube&&at==='video'&&!who){ // 검색하는 동안의 자판은 tube.js가 받는다
    const to={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',Enter:'ok',' ':'ok',Escape:'back','/':'search'}[e.key]
    if(tubeAt.view!=='search'&&to&&!e.target.closest?.('button')){e.preventDefault();if(!e.repeat||/^Arrow/.test(e.key)) tubeSend(to,e.repeat)}
    if(tubeAt.view==='search'||to) return
  }
  if(who==='help'){
    if(e.key==='Escape') return padBack()
    downKeys.add(e.code==='ShiftRight'?'ShiftLeft':e.code)
    if(!remote.pad().connected) shine([...downKeys])
    if(/^(Space|Arrow|Key)/.test(e.code)&&!e.ctrlKey){e.preventDefault();return}
  }else if(at==='play'&&game&&!who){roamKey(e);if(!/^Digit|^Tab|^Enter/.test(e.code)&&e.code!=='Space') return;if(e.code==='Space'&&!e.target.closest('button')) return}
  else if(who||at==='home'){
    if(e.key==='Escape'&&who) return padBack()
    const way={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'}[e.key]
    if(way&&!e.target.closest?.('input,select')){e.preventDefault();return padMenu({[way]:true})}
  }
  const typing=e.target.closest?.('input,select,textarea')
  if(e.ctrlKey&&e.code==='KeyZ'&&!typing){el('floor').querySelector('[data-id=undo]')?.click();return e.preventDefault()}
  if(e.ctrlKey||e.altKey||e.metaKey||(typing&&e.target.type!=='range')) return
  const n=['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7'].indexOf(e.code)
  if(n>=0) return el('menu').querySelectorAll('button')[n].click()
  if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();return (el('floor').querySelector('[data-id=pin],.main:not(:disabled)')||el('panel').querySelector('.big,.row'))?.click()}
  if(e.key==='Escape'){
    if(shooting) el('floor').querySelector('[data-id=stop]')?.click()
    else if(at==='measure'&&fine){fine=false;say('');render()}
    else if(adding){adding=false;render()}else if(draft||picked){draft=picked=tip=face=null;render()}else if(tray){tray='';render()}
    return
  }
  if(at==='decor'&&picked&&act==='fit'&&/^Arrow/.test(e.key)&&!typing){e.preventDefault();const k={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],n=e.shiftKey?24:1;return shiftPoint(k[0]*n,k[1]*n)}
  if(e.key==='Delete'&&picked) return el('floor').querySelector('[data-id=delete]')?.click()
  const k={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
  if(!k||typing) return
  if(at==='measure'&&fine&&wall&&!busy){e.preventDefault();const n=e.shiftKey?.024:.001;return bend(bent,k[0]*n,k[1]*n*16/9,true)}
  if(draft){
    e.preventDefault();const n=e.shiftKey?24:1;shiftPoint(k[0]*n,k[1]*n)
  }else if(at==='video'&&input===video&&!video.srcObject&&k[0]){e.preventDefault();video.currentTime+=10*k[0]}
})
let idle
function wake(){
  stir=performance.now()
  document.body.classList.remove('quiet');clearTimeout(idle)
  idle=setTimeout(()=>{if(at==='video'&&input===video&&!video.paused&&!dim&&!el('points').contains(document.activeElement)) document.body.classList.add('quiet')},3500)
}
for(const e of ['pointermove','pointerdown']) addEventListener(e,wake)
video.addEventListener('play',wake)
addEventListener('resize',planes)
addEventListener('popstate',()=>go(SCREENS.some(s=>s[0]===location.hash.slice(1))?location.hash.slice(1):'home'))
addEventListener('pagehide',()=>{if(gameSession)leaveGame(gameSession);player.stop();win?.close()})

let gameSession=null,gamesOpen=false,again='',cooldown=0
const gameAPI=(op,data={})=>fetch('/api/browser/game/'+op,{method:'POST',headers:{'Content-Type':'application/json'},keepalive:op==='back',body:JSON.stringify(data)}).then(r=>r.json())
let library={},gamePage=0
async function gameList(){
 library=await gameAPI('list')
 if(!library.items?.length)return say(library.message||'설치된 게임이 없어요.')
 gamesOpen=true;gamePage=0;render();say(library.message||'');lead()
}
function gameRows(){
 const size=3,count=Math.ceil(library.items.length/size)
 const turn=d=>()=>{gamePage=(gamePage+d+count)%count;render();lead(d<0?'prevGames':'nextGames')}
 const rows=library.items.slice(gamePage*size,(gamePage+1)*size).map(({id,name,store})=>
  row('game'+id,name,store+(again===id?' · 이어 하기':''),()=>startInstalledGame(id)))
 if(count>1)rows.push(row('prevGames','이전 쪽',gamePage+1+' / '+count,turn(-1)),row('nextGames','다음 쪽','',turn(1)))
 rows.push(row('gameBack','뒤로','',()=>{gamesOpen=false;render();lead()}))
 return rows
}
function leaveGame(r,msg=''){
 if(!r||gameSession!==r)return
 r.track?.stop()
 hands('gameBack')
 gameAPI('back',{id:r.id}).catch(()=>{}).finally(()=>{
  if(gameSession)return
  document.title='빔control'
  if(win&&!win.closed)win.document.title='빔control 비추기'
 })
 cooldown=performance.now()+700
 gamesOpen=true
 gameSession=null
 clearInterval(r.timer)
 clearInterval(r.guard)
 input=null
 aim();say(msg);render()
}
function holdReturn(r,down,t){
 if(!down)r.down=0
 else if(!r.down)r.down=t
 else if(t-r.down>=1500)leaveGame(r)
}
async function startInstalledGame(key){
 if(gameSession||!await need('youtube')||gameSession)return
 if(!await handsReady)return location.assign('setup.html')
 await closingTube
 const r=gameSession={id:key,frames:0}
 document.title=library.tag+'-Menu'
 if(win&&!win.closed)win.document.title=library.tag+'-Wall'
 render();say(again===key?'게임으로 돌아가는 중이에요.':'노트북에 뜬 창에서 시작을 눌러 주세요.')
 r.timer=setInterval(()=>{
  const b=padButtons()
  holdReturn(r,b.includes('share')&&b.includes('options'),performance.now())
 },40)
 try{
  if(!(await gameAPI('start',{id:key,resume:again===key})).ok)throw Error()
  while(gameSession===r){
   const {phase,rect,hwnd,error}=await gameAPI('next',{id:key})
   if(error)throw Error(error)
   if(!phase||gameSession!==r)throw Error()
   if(phase==='resize'){r.resize?.(rect);continue}
   if(phase==='manual')say('공유 창에서 게임 창을 직접 선택해 주세요.')
   const ask=setTimeout(()=>{if(gameSession===r)say('공유 창이 보이면 게임 창을 골라 주세요.')},2500)
   const token=(await hands('game'))?.stream
   clearTimeout(ask)
   if(!token||gameSession!==r)throw Error()
   const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{mandatory:{chromeMediaSource:'desktop',chromeMediaSourceId:token,maxWidth:1920,maxHeight:1080,maxFrameRate:60}}})
   if(s.getVideoTracks()[0].label.split(':').slice(0,2).join(':')!=='window:'+hwnd){s.getTracks().forEach(t=>t.stop());throw Error()}
   if(!await receiveGame(rect,s,r))throw Error()
   await gameAPI('focus',{id:key})
   again=key
  }
 }catch(e){
  if(gameSession!==r)return
  again=''
  leaveGame(r,r.closed?'게임 창이 닫혔어요.':'게임 창을 찾지 못했어요. 노트북에서 실행 상태와 창 모드를 확인하세요.')
 }
}
async function receiveGame([x,y,w,h,W,H],s,r){
 const track=s.getVideoTracks()[0]
 if(gameSession!==r||track.getSettings().displaySurface&&track.getSettings().displaySurface!=='window'){track.stop();return false}
 clearInterval(r.guard)
 r.track?.stop()
 r.track=track;r.frames=0;r.black=0;r.closed=r.warning=r.cleared=false
 track.onended=()=>{
  if(r.track!==track||r!==gameSession)return
  clearInterval(r.guard);r.closed=true;r.resize=null
  input=null;aim();say('게임 창을 기다려요.');render()
 }
 const v=document.createElement('video');v.muted=true;v.srcObject=s;await v.play()
 if(gameSession!==r)return false
 const c=document.createElement('canvas'),ctx=c.getContext('2d',{alpha:false})
 c.width=w;c.height=h
 r.resize=rect=>{[x,y,w,h,W,H]=rect;c.width=w;c.height=h;copyFrame();aim()}
 const until=performance.now()+5000
 function copyFrame(){
  r.dirty=c.fresh=true
  const a=v.videoWidth/W,b=v.videoHeight/H
  ctx.drawImage(v,x*a,y*b,w*a,h*b,0,0,w,h)
  if(performance.now()<until){
   ctx.fillStyle='#101620e6';ctx.fillRect(0,h*.8,w,h*.2)
   ctx.fillStyle='white';ctx.font=w/27+'px sans-serif';ctx.textAlign='center'
   ctx.fillText('돌아가기   SHARE + OPTIONS   1.5초',w/2,h*.92,w*.94)
  }
 }
 function draw(){
  if(gameSession!==r||r.track!==track)return
  if(!r.warning)copyFrame()
  r.frames++
  v.requestVideoFrameCallback(draw)
 }
 draw();input=c;aim();say('노트북에 시작 버튼이 보이면 눌러 주세요.');render()
 r.guard=setInterval(()=>{
  if(!r.warning&&performance.now()>=until&&!r.cleared){r.cleared=true;copyFrame()}
  const sample=r.sample??=Object.assign(document.createElement('canvas'),{width:12,height:8}).getContext('2d',{willReadFrequently:true})
  const a=v.videoWidth/W,b=v.videoHeight/H
  sample.drawImage(v,(x+w*.03)*a,(y+h*.03)*b,w*.94*a,h*.94*b,0,0,12,8)
  const pixels=sample.getImageData(0,0,12,8).data
  let bright=0
  for(let i=0;i<pixels.length;i+=4)if(Math.max(pixels[i],pixels[i+1],pixels[i+2])>18)bright++
  const black=bright<=3
  if(!black){
   if(r.warning){r.warning=false;copyFrame();say('')}
   r.black=0;return
  }
  r.black||=performance.now()
  if(r.warning||performance.now()-r.black<3000)return
  r.dirty=c.fresh=r.warning=true
  const lines=['검은 화면이 계속되나요?', 'Alt + Enter로 창 모드로 바꿔 주세요.', '안 되면 실행기에서 Fullscreen을 끄고 다시 켜세요.']
  say(lines.join(' '))
  ctx.fillStyle='#16202c';ctx.fillRect(0,0,w,h)
  ctx.fillStyle='white';ctx.font=(w/32)+'px sans-serif';ctx.textAlign='center'
  lines.forEach((line,i)=>ctx.fillText(line,w/2,h*(.37+.14*i),w*.92))
 },200)
 return true
}

recent=await load('recent')
if(!recent?.handle?.getFile||typeof recent.name!=='string') recent=null
setPhotos(await load('photos')||[]);loadClips()
await usePlace(screen.isExtended?'real':'virtual')
go(SCREENS.some(s=>s[0]===location.hash.slice(1))?location.hash.slice(1):'home')
requestAnimationFrame(tick)
seeking()
if(sessionStorage.getItem('phone')) join(true)
if(place==='real') reach()
else if(!wall) safely(practice)() // 가상 방도 켜자마자 맞춰 둔다
