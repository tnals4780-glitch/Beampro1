const fs=require('node:fs'),path=require('node:path')
const {spawn,execFile}=require('node:child_process')
const read=file=>{try{return fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')}catch{return ''}}
const files=(dir,re)=>{try{return fs.readdirSync(dir).filter(f=>re.test(f))}catch{return []}}
const directory=p=>{try{return fs.statSync(p).isDirectory()}catch{return false}}
const absolute=p=>typeof p==='string'&&/^[a-z]:[\\/]/i.test(p)&&!/[\x00-\x1f"<>|?*:]/.test(p.slice(2))&&!/(^|[\\/])\.\.?(?:[\\/]|$)/.test(p)
const validName=n=>typeof n==='string'&&n.trim()&&n.length<=240&&!/[\x00-\x1f]/.test(n)
const tool=/^(Steamworks Common Redistributables|Steam Linux Runtime|SteamVR|Steam (?:Common|Runtime)|Proton(?:\s|$)|Unreal Engine|Unreal Editor|Epic Online Services|Epic Games Launcher|Easy Anti-Cheat|BattlEye)/i
const code=id=>typeof id==='string'&&/^[a-z0-9_-]{1,128}$/i.test(id)
const launch=id=>'com.epicgames.launcher://apps/'+id+'?action=launch&silent=true'
function discover(steam,...epics){
 const found=new Map(),missing=new Set()
 function add(id,name,store,dir,uri){
  if(!validName(name)||tool.test(name)||!absolute(dir)||path.parse(dir).root===dir)return
  if(!directory(path.parse(dir).root)){missing.add(dir.slice(0,2));return}
  if(directory(dir))found.set(id,{id,name:name.trim(),store,dir:fs.realpathSync(dir),uri})
 }
 if(absolute(steam)){
  const roots=new Set([steam])
  for(const section of read(path.join(steam,'steamapps/libraryfolders.vdf')).split(/"path"/i).slice(1)){
   const dir=section.match(/^\s*"([^"]+)"/)?.[1].replaceAll('\\\\','\\')
   if(!absolute(dir))continue
   if(!directory(path.parse(dir).root)&&/"apps"\s*\{\s*"\d+"/i.test(section))missing.add(dir.slice(0,2))
   roots.add(dir)
  }
  for(const base of roots){
   const apps=path.join(base,'steamapps')
   for(const file of files(apps,/^appmanifest_\d{1,10}\.acf$/i)){
    const data=Object.fromEntries([...read(path.join(apps,file)).matchAll(/^\s*"([a-z]+)"\s*"((?:\\.|[^"\\])*)"\s*$/gmi)].map(m=>[m[1].toLowerCase(),m[2].replace(/\\(["\\])/g,'$1')]))
    const {appid:id,name,stateflags,installdir:d}=data
    if(!/^[1-9]\d{0,9}$/.test(id)||id!==file.match(/\d+/)[0]||+id>4294967295||!/^\d+$/.test(stateflags)||!(Number(stateflags)&4))continue
    if(!validName(d)||/[\\/:]/.test(d)||/^\.+$/.test(d))continue
    add('steam-'+id,name,'Steam',path.join(apps,'common',d),'steam://rungameid/'+id)
   }
  }
 }
 // Epic 설치 기록은 두 가지다. 옛 프로그램은 게임마다 .item 하나, 새 프로그램은 installations.jsonl에 차례로 덧붙인다.
 function epicGame(id,name,dir,exe,uri){
  if(!validName(exe)||!absolute(dir)||!absolute(path.join(dir,exe))||!/^.+\.exe$/i.test(exe)||path.isAbsolute(exe)||exe.split(/[\\/]/).includes('..'))return
  if(directory(dir)&&!fs.existsSync(path.join(dir,exe)))return
  add('epic-'+id,name,'Epic',dir,uri)
 }
 epics=epics.filter(absolute)
 for(const epic of epics)for(const file of files(path.join(epic,'Manifests'),/\.item$/i)){
  try{
   const m=JSON.parse(read(path.join(epic,'Manifests',file)))
   const {AppName:id,DisplayName:name,InstallLocation:dir,LaunchExecutable:exe}=m
   if(!code(id)||/^UE_|^UnrealEngine/i.test(id)||m.bIsIncompleteInstall!==false||m.bIsApplication===false||m.bIsDLC||m.bIsAddon||m.bIsExecutable===false)continue
   if(m.MainGameAppName&&m.MainGameAppName!==id||m.MainGameCatalogItemId&&m.CatalogItemId!==m.MainGameCatalogItemId)continue
   epicGame(id,name,dir,exe,launch(id))
  }catch{}
 }
 for(const epic of epics){
  const latest=new Map();let titles={}
  for(const line of read(path.join(epic,'installations.jsonl')).split('\n'))try{const m=JSON.parse(line);if(m.installationId)latest.set(m.installationId,m)}catch{}
  try{titles=JSON.parse(read(path.join(epic,'cache/prod/catalog-cache.json'))).items||{}}catch{}
  for(const {namespace:n,itemId:i,artifactId:a,dir,launchExecutable:exe,version,complete} of latest.values()){
   if(![n,i,a].every(code)||complete!==true&&!version||typeof exe!=='string')continue // version이 있으면 깔린 뒤 새 판을 기다리는 게임이다
   const info=titles[i]?.item
   if(info?.mainGameItem||Array.isArray(info?.categories)&&!info.categories.some(c=>c?.path==='games'))continue
   epicGame(a,info?.title||path.win32.basename(exe).replace(/\.exe$/i,''),dir,exe,launch([n,i,a].join(':')))
  }
 }
 const items=[...found.values()].sort((a,b)=>a.name.localeCompare(b.name,'ko')||a.store.localeCompare(b.store))
 const message=missing.size?'게임이 든 '+[...missing].join(', ')+' 드라이브가 안 보여요. 연결하고 다시 눌러 주세요.':items.length?'':!steam&&!epics.some(directory)?'Steam이나 Epic Games Launcher를 먼저 설치해 주세요.':'설치가 끝난 게임이 없어요.'
 return {items,message}
}
const registry=()=>new Promise(resolve=>execFile('powershell.exe',['-NoProfile','-Command',String.raw`
 [Console]::OutputEncoding=[Text.Encoding]::UTF8
 $ErrorActionPreference='SilentlyContinue'
 $steam=(Get-ItemProperty 'HKCU:\Software\Valve\Steam' -Name SteamPath).SteamPath
 $epic='HKCU:\Software','HKLM:\SOFTWARE\WOW6432Node','HKLM:\SOFTWARE' | ForEach-Object {(Get-ItemProperty "$_\Epic Games\EpicGamesLauncher" -Name AppDataPath).AppDataPath}
 ConvertTo-Json -Compress -InputObject (@([string]$steam)+@($epic))`],{windowsHide:true,timeout:5000},(_,out)=>{
 let found=[]
 try{found=JSON.parse(out)}catch{}
 resolve(discover(...found,path.join(process.env.ProgramData,'Epic/EpicGamesLauncher/Data')))
}))
module.exports=(browser,tag)=>{
 let catalog=[],active,watcher,lines,hwnd=0
 function script(...args){
  const p=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'game-window.ps1'),...args.map(String)],{windowsHide:true,stdio:['pipe','pipe','ignore']})
  p.stdin.on('error',()=>{})
  p.on('error',console.warn)
  return p
 }
 const stop=()=>{watcher?.stdin.end();watcher=lines=null}
 process.once('exit',stop)
 return async(action,req)=>{
  if(action==='list'){
   const {items,message}=await registry()
   catalog=items
   return {items:items.map(({id,name,store})=>({id,name,store})),tag,message}
  }
  let raw=''
  for await(const part of req){raw+=part;if(raw.length>256)return {}}
  const {id,resume}=JSON.parse(raw)
  if(action==='start'&&!active){
   const item=catalog.find(g=>g.id===id)
   if(!item||!directory(item.dir))return {}
   active=item;hwnd=0
   // explorer.exe는 ?가 든 주소를 열지 못하고 문서 폴더를 띄운다
   if(!resume)spawn('rundll32.exe',['url.dll,FileProtocolHandler',item.uri],{stdio:'ignore'}).on('error',console.warn)
   watcher=script(item.dir,browser,tag,0,...(resume?['-resume']:[]))
   lines=require('node:readline').createInterface({input:watcher.stdout})[Symbol.asyncIterator]()
   return {ok:true}
  }
  if(!active||active.id!==id)return {}
  if(action==='back'){
   const {dir}=active
   active=null;stop()
   await new Promise(resolve=>script(dir,browser,tag,hwnd,'-back').once('close',resolve))
   return {ok:true}
  }
  if(action==='next'){
   const current=watcher
   const {value}=await lines.next()
   if(!value||watcher!==current)return {}
   const [phase,handle,...rect]=value.split(',')
   if(!handle)return {error:phase}
   hwnd=handle
   return {phase,hwnd,rect:rect.map(Number)}
  }
  if(action==='focus'){watcher.stdin.write('focus\n');return {ok:true}}
  return {}
 }
}
module.exports.discover=discover
