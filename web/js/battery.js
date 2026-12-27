// WebHID delivers reportId separately. Offsets below start at the first payload byte.
const filters=[0x05c4,0x09cc,0x0ce6].map(productId=>({vendorId:0x054c,productId}))
const matches=device=>filters.some(f=>device.vendorId===f.vendorId&&device.productId===f.productId)
const unknown={level:null,charging:false,full:false,wired:false}
const subscribers=new Set()
let state=unknown,device,pending,listening,requested=false

export function supported(){
  return typeof navigator!=='undefined'&&typeof navigator.hid?.requestDevice==='function'
}

export function onChange(callback){
  subscribers.add(callback)
  callback({...state})
  return ()=>subscribers.delete(callback)
}

function publish(value){
  if(Object.keys(unknown).every(k=>state[k]===value[k])) return
  state=value
  for(const callback of subscribers) callback({...value})
}

function input({currentTarget:pad,reportId:id,data}){
  if(pad!==device) return
  const ps5=pad.productId===0x0ce6
  const size=data.byteLength
  const usb=id===1&&size===63
  if(id===1&&!usb){
    publish(unknown)
    // Windows can pad a short Bluetooth input to the maximum HID report length.
    if(!ps5&&!requested&&(size===9||size===77)){
      requested=true
      // Reading calibration switches DS4 to full reports. Never write effects.
      pad.receiveFeatureReport(0x02).catch(()=>{})
    }
    return
  }
  if(!usb&&id!==(ps5?0x31:0x11)) return
  if(!usb&&size!==77) return publish(unknown)
  const offset=ps5?(usb?52:53):(usb?29:31)
  const status=data.getUint8(offset)
  const step=status&15
  const wired=usb||!!(ps5?data.getUint8(offset+1)&8:status&16)
  const mode=ps5?status>>4:(status&16?1:0)
  const full=ps5?mode===2&&step<=10:mode===1&&step===11
  if(mode>2||(!full&&step>10)) return publish({...unknown,wired})
  publish({level:full?100:step*10,charging:mode===1&&!full,full,wired})
}

function detach(){
  const old=device
  device=null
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
    requested=false
    pad.addEventListener('inputreport',input)
    return true
  }finally{
    if(pending===pad) pending=null
  }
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
  return attach(pads.includes(device)?device:pads.find(matches))
}
