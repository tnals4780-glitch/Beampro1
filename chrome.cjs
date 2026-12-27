const {spawn}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto')
const profile=path.join(__dirname,'data','chrome')
const chrome=[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean)
 .map(p=>path.join(p,'Google','Chrome','Application','chrome.exe')).find(p=>fs.existsSync(p))
// 전용 크롬을 평범하게 켠다. 조종 연결은 없다. 유튜브의 단추는 extension 폴더의 확장이 대신 누른다.
module.exports=function browser(){
 let child,origin,transfer,game
 const tag='Wall'+randomUUID().slice(0,8)
 const run=url=>spawn(chrome,['--force-dark-mode','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-sync','--disable-background-mode','--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion','--autoplay-policy=no-user-gesture-required','--auto-select-tab-capture-source-by-title=beamcontrol-youtube','--auto-select-window-capture-source-by-title='+tag+'-Capture',url],{stdio:'ignore'})
 // 창 닫기를 부탁하는 것이라(/F 없음) 크롬이 스스로 깨끗이 끝난다. 한 번에 창 하나씩 닫힌다. 다 닫히면 서버도 끝난다.
 const shut=()=>spawn('taskkill',['/PID',String(child.pid)],{stdio:'ignore',windowsHide:true})
 const close=()=>{shut();setInterval(shut,400)}
 async function open(url){
  if(!chrome)return false
  origin=new URL(url).origin
  fs.mkdirSync(profile,{recursive:true})
  if(fs.existsSync(path.join(profile,'lockfile'))){ // 크롬이 켜져 있는 동안만 있는 파일
   console.log('\n앞서 연 빔control 창이 아직 남아 있어요. 그 창을 닫고 ‘열기.cmd’를 다시 눌러 주세요.')
   process.exit(1)
  }
  if(origin==='http://127.0.0.1:47321'&&!fs.existsSync(path.join(profile,'beam-imported'))){
   transfer={send:randomUUID(),take:randomUUID(),until:Date.now()+120000}
   setTimeout(()=>{transfer=null},120000).unref()
   url=origin+'/move.html#take-'+transfer.take
  }
  child=run(url)
  child.once('exit',()=>process.exit())
  for(const s of ['SIGINT','SIGHUP'])process.once(s,close)
  return true
 }
 async function route(req,res){
  const action=req.url.slice(5)
  const done=(obj,status=200)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(obj))
  if(!child)return done({ok:false})
  if(req.method!=='POST'||req.headers.host!==new URL(origin).host||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return done({ok:false},403)
  try{
   if(action.startsWith('browser/game/')){game??=require('./games.cjs')(child.pid,tag);return done(await game(action.slice(13),req))}
   if(action.startsWith('move/'))return await move(action,req,done)
   if(action==='browser/front'){run(origin+'/index.html');return done({ok:true})} // 켜져 있는 크롬에 새 탭이 생기고, 확장이 있던 화면으로 바꾼다
   if(action==='browser/setup')return done({ok:true,folder:path.join(__dirname,'extension')})
   done({ok:false},404)
  }catch(e){console.warn(e.message);done({ok:false},503)}
 }
 async function move(action,req,done){
  const m=transfer,token=req.headers['x-move']
  if(!m||Date.now()>m.until||!token)return done({},403)
  if(token===m.take){
   if(action==='move/begin'&&!m.started){
    m.started=true
    spawn(chrome,[origin+'/move.html#send-'+m.send],{stdio:'ignore'}).unref()
    return done({ok:true})
   }
   if(action==='move/get')return done({data:m.data})
   if(action==='move/finish'){
    fs.writeFileSync(path.join(profile,'beam-imported'),'1')
    m.finished=true;delete m.data
    return done({ok:true})
   }
  }
  if(token===m.send&&m.started){
   if(action==='move/status')return done({ok:m.finished})
   if(action==='move/send'&&!m.busy&&!m.finished){
    m.busy=true
    let raw=''
    req.setEncoding('utf8')
    for await(const chunk of req){raw+=chunk;if(raw.length>100*1024*1024)return done({},413)}
    m.data=JSON.parse(raw)
    return done({ok:true})
   }
  }
  done({},403)
 }
 return {open,route}
}
