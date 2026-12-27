const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process')
const {createInterface}=require('node:readline')

module.exports=function start(server){
  let value=null
  if(process.platform!=='win32')return ()=>null
  const data=path.join(__dirname,'data')
  try{
    fs.mkdirSync(data,{recursive:true})
  }catch{return ()=>null}
  const child=spawn('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-File',path.join(__dirname,'battery.ps1')],{
    windowsHide:true,stdio:['pipe','pipe','ignore'],env:{...process.env,TEMP:data,TMP:data}
  })
  const stop=()=>child.kill()
  process.once('exit',stop)
  server.once('close',stop)
  child.on('error',()=>{})
  child.stdin.on('error',stop)
  let timer,timeout
  function sample(){
    timeout=setTimeout(stop,6000)
    child.stdin.write('read\n')
  }
  createInterface({input:child.stdout}).on('line',async line=>{
    clearTimeout(timeout)
    timer=setTimeout(sample,60000)
    const [pid,raw]=line.split(' ')
    if(!raw){value=null;return}
    const b=Buffer.from(raw,'base64')
    if(b.length<64)return
    const {decode}=await import('./web/js/battery.js').catch(()=>({}))
    if(!decode)return stop()
    const v=decode(pid==='0ce6',b[0]===1,new DataView(b.buffer,b.byteOffset+1,b.length-1))
    value=v.level===null?null:v
  })
  child.once('close',()=>{
    clearTimeout(timer);clearTimeout(timeout);value=null
    process.off('exit',stop);server.off('close',stop)
  })
  sample()
  return ()=>value
}
