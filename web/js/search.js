import {drawQR} from './qr.js'
const L='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ',V='ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ',T=' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'
const join={'ㅗㅏ':'ㅘ','ㅗㅐ':'ㅙ','ㅗㅣ':'ㅚ','ㅜㅓ':'ㅝ','ㅜㅔ':'ㅞ','ㅜㅣ':'ㅟ','ㅡㅣ':'ㅢ','ㄱㅅ':'ㄳ','ㄴㅈ':'ㄵ','ㄴㅎ':'ㄶ','ㄹㄱ':'ㄺ','ㄹㅁ':'ㄻ','ㄹㅂ':'ㄼ','ㄹㅅ':'ㄽ','ㄹㅌ':'ㄾ','ㄹㅍ':'ㄿ','ㄹㅎ':'ㅀ','ㅂㅅ':'ㅄ'}
export function compose(raw){
 let out='',a='',b='',c=''
 const flush=()=>{out+=a&&b?String.fromCharCode(44032+(L.indexOf(a)*21+V.indexOf(b))*28+T.indexOf(c||' ')):a+b;a=b=c=''}
 for(const k of raw){
  if(V.includes(k)){
   if(c){
    const pair=Object.keys(join).find(p=>join[p]===c)||c
    c=pair.length===2?pair[0]:'';flush();a=pair.at(-1)
   }
   if(b&&join[b+k])b=join[b+k]
   else{if(b)flush();b=k}
  }else if(L.includes(k)){
   if(a&&b&&!c&&T.includes(k))c=k
   else if(c&&join[c+k])c=join[c+k]
   else{flush();a=k}
  }else{flush();out+=k}
 }
 flush();return out
}
export function keyboard(){
 let raw='',i=4,j=2,col=4,asked=false,shift=false,latin=false
 const CLEAR='검색 기록 지우기'
 const recent=()=>JSON.parse(localStorage.getItem('tube-recent')||'[]')
 const rows=()=>[[...'1234567890'],...(latin?['qwertyuiop','asdfghjkl','zxcvbnm']:shift?['ㅃㅉㄸㄲㅆㅛㅕㅑㅒㅖ','ㅁㄴㅇㄹㅎㅗㅓㅏㅣ','ㅋㅌㅊㅍㅠㅜㅡ']:['ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ','ㅁㄴㅇㄹㅎㅗㅓㅏㅣ','ㅋㅌㅊㅍㅠㅜㅡ']).map(r=>[...r]),['쌍자음','한/영','띄기','⌫','검색'],...recent().map(s=>[s]),...(recent().length?[[asked?'한 번 더 누르면 지워요':CLEAR]]:[])]
 function draw(){
  query.textContent=compose(raw)||'검색어를 입력하세요'
  board.replaceChildren()
  rows().forEach((row,y)=>{
   const line=document.createElement('div')
   row.forEach((k,x)=>{
    const b=document.createElement('button')
    b.textContent=k;b.className=x===i&&y===j?'on':''
    b.onclick=()=>{if(j!==y)asked=false;i=col=x;j=y;pick('ok')}
    line.append(b)
   })
   board.append(line)
  })
 }
 const wall=new BroadcastChannel('beam-search') // 벽에 비추는 화면(tube.js)과 말한다
 const find=q=>{if(q)wall.postMessage({query:q})}
 wall.onmessage=({data})=>{phone();if(data.text!==undefined){raw=data.text;draw()}else if(data.key)pick(data.key,data.again)}
 const pick=(key,again)=>{
  const list=rows(),clear=j>4&&j===list.length-1
  // 한 번 누르면 반대편으로 돌고, 누르고 있어서 이어진 것(again)은 끝에서 멈춘다
  const go=(n,d,len)=>again?Math.max(0,Math.min(len-1,n+d)):(n+d+len)%len
  if(key!=='ok')asked=false
  if(key==='up'||key==='down'){
   j=go(j,key==='up'?-1:1,list.length)
   if(key==='up'&&!again&&j>4&&j===list.length-1)j-- // 위로 넘어가서 기록 지우기에 닿지는 않는다
  }
  i=Math.min(col,list[j].length-1)
  if((key==='left'||key==='right')&&list[j].length>1)i=col=go(i,key==='left'?-1:1,list[j].length)
  if(key==='search')find(compose(raw).trim())
  if(key==='ok'){
   const k=list[j][i]
   if(clear){if(asked){localStorage.removeItem('tube-recent');i=col=4;j=2}asked=!asked}
   else if(j>=5)find(k)
   else if(k==='검색')find(compose(raw).trim())
   else if(k==='⌫')raw=raw.slice(0,-1)
   else if(k==='한/영')latin=!latin
   else if(k==='쌍자음'){shift=!shift;latin=false}
   else if(raw.length<100){raw+=k==='띄기'?' ':k;shift=false}
  }
  draw()
 }
 draw();wall.postMessage({ready:true})
 let events
 const phone=()=>{ // 앱이 답한 다음에야 휴대폰을 기다린다
 if(events)return
 events=new EventSource('/api/phone/events')
 events.addEventListener('query',e=>{find(JSON.parse(e.data).text)})
 fetch('/api/phone/search',{method:'POST'}).then(r=>r.json()).then(info=>{
  if(info.url)drawQR(qr.getContext('2d'),info.url,0,0,300)
  else hint.textContent=info.message
 }).catch(()=>{hint.textContent='휴대폰 연결을 열지 못했어요.'})
 }
 onpagehide=()=>{events?.close();navigator.sendBeacon('/api/phone/search-stop')}
}


