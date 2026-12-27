// Local API: named SSE events opened/photo/closed/answer/blocked. blocked = {message}.
const http=require('node:http'),path=require('node:path'),fs=require('node:fs')
const run=require('node:util').promisify(require('node:child_process').execFile)
const system=path.join(process.env.SystemRoot||'C:\\Windows','System32')
const token=()=>require('node:crypto').randomBytes(16).toString('base64url')
const limit=25*1024*1024
const wait={state:'wait',message:''}
const powershell=path.join(system,'WindowsPowerShell','v1.0','powershell.exe')
let reading
function display(){
  if(!reading)reading=run(powershell,['-NoProfile','-NonInteractive','-Command',`
    $ErrorActionPreference='Stop'
    Add-Type -AssemblyName System.Windows.Forms
    @(Get-CimInstance Win32_PnPEntity -Filter "PNPClass='Monitor' AND Present=True").Count
    [System.Windows.Forms.Screen]::AllScreens.Count
  `],{windowsHide:true,timeout:10000}).then(({stdout})=>{
    const [connected,screens]=stdout.trim().split(/\s+/).map(Number)
    if(!Number.isInteger(connected)||!screens)throw Error()
    return {connected:Math.max(connected,screens),extended:screens>1}
  }).finally(()=>{reading=null})
  return reading
}
const privateIP=s=>/^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(s)
function wifiAddress(){
  const entries=Object.entries(require('node:os').networkInterfaces())
  for(const [name,addresses] of entries){
    if(!/^(wi-?fi|wlan|무선 네트워크 연결|wireless network connection)( \d+)?$/i.test(name))continue
    const ip=addresses.find(a=>!a.internal&&a.family==='IPv4'&&privateIP(a.address))
    if(ip)return ip.address
  }
}
async function wifi(){
  const script=`
    $ErrorActionPreference='Stop'
    $wifi=Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' -and $_.NdisPhysicalMedium -in 1,9 }
    $p=Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.InterfaceIndex -in $wifi.ifIndex }
    if(!$p){'offline';exit}
    $private=$p | Where-Object NetworkCategory -eq Private
    if(!$private){'public';exit}
    $fw=Get-NetFirewallProfile -Name Private -PolicyStore ActiveStore
    if($fw.Enabled -eq 'True'){
      $rules=Get-NetFirewallApplicationFilter -Program $env:BEAM_NODE -PolicyStore ActiveStore -ErrorAction SilentlyContinue | Get-NetFirewallRule | Where-Object { $_.Enabled -eq 'True' -and $_.Direction -eq 'Inbound' -and $_.Profile -match 'Private|Any' } | Get-NetFirewallPortFilter | Where-Object { $_.Protocol -in 'TCP','Any' -and $_.LocalPort -contains 'Any' } | Get-NetFirewallRule
      if($fw.AllowInboundRules -eq 'False' -or $rules.Action -contains 'Block' -or ($fw.DefaultInboundAction -ne 'Allow' -and $rules.Action -notcontains 'Allow')){'blocked';exit}
    }
    Get-NetIPAddress -AddressFamily IPv4 -AddressState Preferred | Where-Object { $_.InterfaceIndex -in $private.InterfaceIndex -and !$_.SkipAsSource } | Select-Object -ExpandProperty IPAddress
  `
  const {stdout}=await run(powershell,
    ['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:30000,env:{...process.env,BEAM_NODE:process.execPath}})
  const addresses=stdout.trim().split(/\s+/)
  const ip=addresses.find(privateIP)
  if(ip)return ip
  throw Error(({public:'공용 네트워크에서는 연결할 수 없어요. 집의 개인 Wi-Fi를 써 주세요.',blocked:'방화벽에서 휴대폰 연결을 막고 있어요. 노트북에서 사진을 골라 주세요.'})[addresses[0]]||'노트북을 집의 개인 Wi-Fi에 연결해 주세요.')
}
function json(res,obj,code=200){
  res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify(obj))
}
async function read(req,max){
  if(Number(req.headers['content-length'])>max)throw Error()
  const chunks=[]
  let n=0
  for await(const b of req.iterator({destroyOnReturn:false})){
    if((n+=b.length)>max)throw Error()
    chunks.push(b)
  }
  return Buffer.concat(chunks,n)
}
function imageType(b){
  if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg'
  if(b.subarray(0,8).toString('hex')==='89504e470d0a1a0a')return 'image/png'
  if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'image/webp'
  if(b.toString('ascii',4,8)==='ftyp'&&/hei[cxms]|hev[cx]|mif1|msf1/.test(b.toString('ascii',8,Math.min(64,b.readUInt32BE(0)))))return 'image/heic'
}
// 크롬은 갤럭시의 고효율 사진(HEIC)을 못 연다. 윈도우의 확장으로 JPG로 바꾼다. 메모리에서만 하고 파일은 만들지 않는다.
let turning=Promise.resolve()
const heic=bytes=>turning=turning.catch(()=>{}).then(()=>new Promise((ok,no)=>{
  const p=require('node:child_process').execFile(powershell,['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'heic.ps1')],
    {windowsHide:true,timeout:30000,encoding:'buffer',maxBuffer:120*1024*1024},(e,out)=>!e&&imageType(out)==='image/jpeg'?ok(out):
      no(Error('이 노트북은 고효율(HEIC) 사진을 못 열어요. 휴대폰 카메라 설정에서 ‘고효율 사진’을 끄고 다시 찍어 주세요.')))
  p.stdin.on('error',()=>{}).end(bytes)
}))
async function picture(bytes){
  const type=imageType(bytes)
  if(!type)throw Error('사진을 읽을 수 없어요. JPG나 PNG, 갤럭시의 고효율(HEIC) 사진을 넣어 주세요.')
  return type==='image/heic'?{bytes:await heic(bytes),type:'image/jpeg'}:{bytes,type}
}
module.exports=function createPhone(findWifi=wifi,ttl=600000,snapshot=findWifi===wifi?wifiAddress:()=>undefined){
  let active,pending,check,blocked
  const changed='Wi-Fi가 바뀌었어요. 휴대폰 연결을 다시 열어 주세요.'
  const clients=new Set()
  function emit(type,data={}){
    for(const client of clients)client.write('event: '+type+'\ndata: '+JSON.stringify(data)+'\n\n')
  }
  function stop(message){
    blocked=message
    pending=null
    if(!active)return
    const s=active
    active=null
    clearTimeout(s.timer)
    clearInterval(s.watch)
    s.photo=null
    s.server.close()
    s.server.closeAllConnections()
    if(message)emit('blocked',{message})
    else emit('closed')
  }
  function refresh(){
    const address=snapshot()
    if(check&&check.address===address&&(check.running||Date.now()-check.done<30000))return check
    if(active&&check.address!==address)stop(changed)
    const current=check={address,running:true}
    current.ready=(async()=>{
      try{
        current.ip=await findWifi()
        if(check===current&&active&&active.ip!==current.ip)stop(changed)
      }catch(e){
        current.error=/^[가-힣]/.test(e.message)?e.message:'개인 Wi-Fi와 방화벽을 확인해 주세요.'
        if(check===current&&active)stop(current.error)
      }finally{
        current.running=false
        current.done=Date.now()
      }
    })()
    return current
  }
  refresh()
  async function start(search=false){
    const network=refresh()
    blocked=null
    if(active&&(active.search!==search||active.status.state==='done'))stop()
    if(active)return active.info
    if(pending)return pending
    const opening=(async()=>{
      if(!network.address)await network.ready
      const ip=network.ip||network.address
      if(network.error||check!==network)throw Error(network.error||changed)
      const s={search,ip,ticket:token(),status:wait,html:fs.readFileSync(path.join(__dirname,'web',search?'search-phone.html':'phone.html'))}
      const server=s.server=http.createServer({requestTimeout:60000,headersTimeout:10000},(req,res)=>{
        res.setHeader('Cache-Control','no-store')
        res.setHeader('Referrer-Policy','no-referrer')
        res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")
        mobile(s,req,res).catch(()=>res.writeHead(400).end())
      })
      server.maxConnections=12
      await new Promise((resolve,reject)=>server.once('error',reject).listen(0,ip,resolve))
      if(pending!==opening||network.error||check!==network||network.ip&&network.ip!==ip){
        server.close();throw Error(network.error||changed)
      }
      s.host=ip+':'+server.address().port
      s.info={url:'http://'+s.host+'/'+s.ticket,expiresAt:Date.now()+ttl}
      active=s
      s.timer=setTimeout(stop,ttl)
      s.watch=setInterval(refresh,2000)
      return s.info
    })()
    pending=opening
    try{return await opening}finally{if(pending===opening)pending=null}
  }
  async function mobile(s,req,res){
    const {headers:h,url,method}=req
    const deny=()=>res.writeHead(404).end()
    if(s!==active||h.host!==s.host||h.origin&&h.origin!=='http://'+s.host)return deny()
    if(s.ticket&&url==='/'+s.ticket&&method==='GET')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(s.html)
    if(s.ticket&&url==='/open'&&method==='POST'&&h['x-beam']===s.ticket){
      const first=!s.key
      s.key=token()
      if(first)emit('opened')
      return json(res,{key:s.key})
    }
    if(!s.key||!h['x-beam'])return deny()
    if(h['x-beam']!==s.key)return h['x-ticket']===s.ticket?json(res,{state:'moved'},409):deny()
    if(url==='/status'&&method==='GET')return json(res,s.status)
    if(method!=='POST')return deny()
    if(s.search){
      if(url!=='/query')return deny()
      const text=(await read(req,512)).toString().trim()
      if(!text||text.length>100||s!==active||h['x-beam']!==s.key)return deny()
      emit('query',{text})
      return json(res,{ok:true})
    }
    if(url==='/photo'&&!s.busy&&!s.photo&&['wait','retry'].includes(s.status.state)){
      s.busy=true
      let photo
      try{
        let bytes
        try{bytes=await read(req,limit)}catch{return json(res,{message:'25MB 이하 사진을 골라 주세요.'},413)}
        if(active===s&&h['x-beam']===s.key)try{photo=await picture(bytes)}catch(e){return json(res,{message:e.message},415)}
      }finally{s.busy=false}
      if(active!==s)return deny()
      if(h['x-beam']!==s.key)return json(res,{state:'moved'},409)
      s.photo=photo
      s.status={state:'working',message:'벽을 맞추고 있어요.'}
      emit('photo')
      return json(res,s.status)
    }
    if(s.status.state==='ok'&&(url==='/ok'||url==='/retry')){
      s.status=wait
      if(url==='/ok')res.once('finish',()=>{if(active===s)stop()})
      json(res,wait)
      emit('answer',{answer:url.slice(1)})
      return
    }
    deny()
  }
  return async function local(req,res){
    const route=req.url.slice(5),post=req.method==='POST',get=req.method==='GET'
    res.setHeader('Cache-Control','no-store')
    const h=req.headers
    if((h.origin&&h.origin!=='http://'+h.host)||(h['sec-fetch-site']&&!['same-origin','none'].includes(h['sec-fetch-site'])))return res.writeHead(403).end()
    try{
      if(get&&route==='display')return json(res,await display())
      if(post&&route==='display/extend'){
        await run(path.join(system,'DisplaySwitch.exe'),['/extend'],{windowsHide:true,timeout:10000})
        return json(res,{ok:true})
      }
      if(post&&route==='photo/open'){ // 노트북에 바로 넣은 HEIC
        if(h.origin!=='http://'+h.host)return res.writeHead(403).end()
        let bytes
        try{bytes=await read(req,limit)}catch{return json(res,{message:'25MB 이하 사진을 골라 주세요.'},413)}
        try{
          const p=await picture(bytes)
          return res.writeHead(200,{'Content-Type':p.type,'X-Content-Type-Options':'nosniff'}).end(p.bytes)
        }catch(e){return json(res,{message:e.message},415)}
      }
      if(post&&route==='phone/search')return json(res,await start(true))
      if(post&&route==='phone/search-stop'){if(active?.search)stop();return json(res,{ok:true})}
      if(post&&route==='phone/start')return json(res,await start())
      if(post&&route==='phone/stop'){
        // 노트북에서 다 맞췄다고 했으면 휴대폰이 그 말을 듣고 갈 틈을 준다
        const s=active;if(s?.status.state==='ok'){s.status={state:'done',message:'됐어요. 이 창을 닫아 주세요.'};setTimeout(()=>{if(active===s)stop()},3000).unref()}else stop()
        return json(res,{ok:true})}
      if(get&&route==='phone/events'){
        res.writeHead(200,{'Content-Type':'text/event-stream'})
        res.write(': ready\n\n')
        clients.add(res)
        res.once('close',()=>clients.delete(res))
        if(blocked)res.write('event: blocked\ndata: '+JSON.stringify({message:blocked})+'\n\n')
        if(active?.key)res.write('event: opened\ndata: {}\n\n')
        if(active?.photo)res.write('event: photo\ndata: {}\n\n')
        return
      }
      const s=active
      if(s&&get&&route==='phone/photo'&&s.photo){
        const {bytes,type}=s.photo
        s.photo=null
        return res.writeHead(200,{'Content-Type':type,'X-Content-Type-Options':'nosniff'}).end(bytes)
      }
      if(s&&post&&route==='phone/status'){
        const {state,message=''}=JSON.parse(await read(req,4096))
        if(s!==active||!['wait','working','retry','ok'].includes(state)||typeof message!=='string')return res.writeHead(400).end()
        s.status={state,message:message.slice(0,300)}
        return json(res,{ok:true})
      }
      res.writeHead(404).end()
    }catch(e){
      const message=route==='display'?'연결된 화면 수를 확인하지 못했어요.':route==='display/extend'?'화면을 확장하지 못했어요. Windows 키와 P를 함께 눌러 확장을 골라 주세요.':
        /^[가-힣]/.test(e.message)?e.message:'휴대폰 연결을 열지 못했어요. 개인 Wi-Fi와 방화벽을 확인해 주세요.'
      json(res,{ok:false,message},503)
    }
  }
}

