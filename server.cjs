const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const root=path.join(__dirname,'web')
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'}
const maker=require('./maker.cjs')()
const phone=require('./phone.cjs')()
const PORT=Number(process.env.PORT??47321)
if(!Number.isInteger(PORT)||PORT<0||PORT>65535)throw Error('PORT는 0~65535 사이의 정수여야 합니다.')
const realRoot=fs.realpathSync(root)
const browser=require('./chrome.cjs')()
const show=async(url,reuse=false)=>{
  console.log(url)
  if(!process.argv.includes('--open'))return
  if(reuse){
    const r=await fetch(new URL('/api/browser/front',url),{method:'POST',headers:{Origin:new URL(url).origin,'Content-Type':'application/json'},body:'{}',redirect:'error'}).then(r=>r.json()).catch(()=>null)
    if(r?.ok)return
  }
  if(reuse||!await browser.open(url)) require('node:child_process').spawn('cmd.exe',['/c','start','',url])
}
let battery
const server=http.createServer((req,res)=>{
  const port=req.socket.localPort
  if(!['localhost','127.0.0.1'].some(host=>[host,host+':'+port].includes(req.headers.host?.toLowerCase()))||
     // 유튜브 창을 검색 자판으로 바꾸는 것은 다른 사이트에서 온 이동으로 보인다. 그 화면은 앱이 답해야 일을 시작한다.
     req.headers['sec-fetch-site']==='cross-site'&&!(req.url==='/search.html'&&req.headers['sec-fetch-dest']==='document'))return res.writeHead(403).end()
  if(/^\/api\/(browser|move)\//.test(req.url))return browser.route(req,res)
  if(req.url==='/api/battery'){
    if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json')
      return res.writeHead(403).end()
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
    return res.end(JSON.stringify(battery()))
  }
  if(req.url==='/api/quit'){ // 처음 화면의 끝내기. 전용 크롬을 닫으면 서버와 배터리 읽기도 함께 꺼진다
    if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json')
      return res.writeHead(403).end()
    res.writeHead(200,{'Content-Type':'application/json'}).end('{"ok":true}')
    setTimeout(()=>{
      if(!process.listenerCount('SIGINT'))process.exit()
      process.emit('SIGINT');setTimeout(()=>process.exit(),5000)
    },300)
    return
  }
  if(maker(req,res))return
  if(req.url.startsWith('/api/'))return phone(req,res)
  const fail=()=>res.writeHead(404).end()
  const name=req.url.split('?')[0]
  if(!/^\/[a-zA-Z0-9_./-]*$/.test(name)||name.includes('..')) return fail()
  const file=path.join(realRoot,name==='/'?'index.html':name)
  const relative=path.relative(realRoot,file)
  try{
    if(!relative||relative.startsWith('..')||fs.realpathSync(file)!==file)return fail()
    const stat=fs.lstatSync(file)
    if(!stat.isFile()||stat.nlink!==1)return fail()
    if(relative.split(path.sep)[0].toLowerCase()==='characters'&&
       stat.size>(path.extname(file).toLowerCase()==='.png'?4194304:32768))return fail()
  }catch{return fail()}
  fs.readFile(file,(err,data)=>{
    if(err) return fail()
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'})
    res.end(data)
  })
})
server.on('listening',()=>{
  battery=fs.existsSync(path.join(__dirname,'battery.ps1'))?require('./battery.cjs')(server):()=>null
  show('http://127.0.0.1:'+server.address().port+'/index.html')
  if(process.argv.includes('--open')) console.log('\n빔control을 쓰는 동안 이 창을 닫지 마세요. 작게 줄여 두는 것은 괜찮아요.')
})
server.on('error',async e=>{
  if(e.code!=='EADDRINUSE') throw e
  const url='http://127.0.0.1:'+PORT+'/index.html'
  const mine=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(2000)}).then(r=>r.text()).then(t=>t.includes('<title>빔control</title>'),()=>false)
  if(mine) return show(url,true)
  console.log('다른 프로그램이 '+PORT+'번 자리를 쓰고 있습니다. 다른 주소에서는 저장한 방이 보이지 않을 수 있어 열지 않았습니다.\n그 프로그램을 닫고 다시 실행해 주세요.')
  process.exitCode=1
})
server.listen(PORT,'127.0.0.1')


