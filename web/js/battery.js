// WebHID delivers reportId separately. Offsets below start at the first payload byte.
const filters=[0x05c4,0x09cc,0x0ce6].map(productId=>({vendorId:0x054c,productId}))
const matches=device=>filters.some(f=>device.vendorId===f.vendorId&&device.productId===f.productId)
// why는 level이 null인 까닭이다. choose: 아직 허락하지 않음, wait: 읽는 중, mute: 두 번 청해도 답이 없음.
const unknown={level:null,charging:false,full:false,wired:false,why:'wait'}
const subscribers=new Set()
let state=unknown,device,pending,listening,requested=false,tries=0,timer

export function supported(){
  return typeof navigator!=='undefined'&&typeof navigator.hid?.requestDevice==='function'
}

export function onChange(callback){
  subscribers.add(callback)
  callback({...state})
  return ()=>subscribers.delete(callback)
}

function publish(value){
  if(value.level!==null){clearTimeout(timer);timer=null;tries=0}
  else if(device&&state.why==='mute') value={...value,why:'mute'}
  else if(device&&!timer) watch()
  if(Object.keys(unknown).every(k=>state[k]===value[k])) return
  state=value
  for(const callback of subscribers) callback({...value})
}

// 몇 초 안에 남은 양이 안 오면 긴 입력을 한 번 더 청하고, 그래도 안 오면 못 읽은 것으로 친다.
function watch(){
  clearTimeout(timer)
  timer=setTimeout(()=>{
    timer=null
    if(!device||state.level!==null) return
    if(tries++) return publish({...unknown,why:'mute'})
    if(requested) device.receiveFeatureReport(0x02).catch(()=>{})
    watch()
  },3000)
}

function input({currentTarget:pad,reportId:id,data}){
  if(pad!==device) return
  const ps5=pad.productId===0x0ce6
  const size=data.byteLength
  const usb=id===1&&size===63
  if(id===1&&!usb){
    publish(unknown)
    // Windows pads every Bluetooth input to the maximum report length (546 on a real DS4).
    if(!ps5&&!requested&&(size===9||size>=77)){
      requested=true
      // Reading calibration switches DS4 to full reports. Never write effects.
      pad.receiveFeatureReport(0x02).catch(()=>{})
    }
    return
  }
  if(!usb&&id!==(ps5?0x31:0x11)) return
  if(!usb&&size<77) return publish(unknown)
  publish(decode(ps5,usb,data))
}

export function decode(ps5,usb,data){
  const offset=ps5?(usb?52:53):(usb?29:31)
  const status=data.getUint8(offset)
  const step=status&15
  const wired=usb||!!(ps5?data.getUint8(offset+1)&8:status&16)
  const mode=ps5?status>>4:(status&16?1:0)
  const full=ps5?mode===2&&step<=10:mode===1&&step===11
  if(mode>2||(!full&&step>10)) return {...unknown,wired}
  return {level:full?100:step*10,charging:mode===1&&!full,full,wired,why:null}
}

function detach(){
  const old=device
  device=null
  clearTimeout(timer)
  timer=null
  if(old){
    old.removeEventListener('inputreport',input)
    if(old.opened) old.close().catch(()=>{})
  }
  publish(unknown)
}

async function attach(pad){
  if(!pad||!matches(pad)) return false
  if(device===pad&&pad.opened) return true
  if(pending) return false
  pending=pad
  try{
    if(!pad.opened) await pad.open()
    if(pending!==pad) return false
    detach()
    device=pad
    again()
    pad.addEventListener('inputreport',input)
    return true
  }catch(e){
    publish({...unknown,why:'mute'})
    throw e
  }finally{
    if(pending===pad) pending=null
  }
}

function again(){
  requested=false
  tries=0
  state={...state,why:null}
  publish(unknown)
  watch()
}

// 못 읽었을 때 처음부터 다시 청한다. 이미 허락한 조이스틱이라 창은 뜨지 않는다.
export async function retry(){
  if(!device) return resume()
  again()
  return true
}

function listen(){
  if(listening) return
  listening=true
  navigator.hid.addEventListener('disconnect',e=>{
    if(pending===e.device) pending=null
    if(device===e.device) detach()
  })
  navigator.hid.addEventListener('connect',e=>{
    if(!device&&matches(e.device)) resume().catch(()=>{})
  })
}

// Only call from a user gesture. A true result means the HID interface is open.
export async function connect(){
  if(!supported()) return false
  listen()
  const [pad]=await navigator.hid.requestDevice({filters})
  return attach(pad)
}

export async function resume(){
  if(!supported()) return false
  listen()
  const pads=await navigator.hid.getDevices()
  const pad=pads.includes(device)?device:pads.find(matches)
  if(!pad) publish({...unknown,why:'choose'})
  return attach(pad)
}
