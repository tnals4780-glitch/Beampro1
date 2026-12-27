// 프로젝터 없이 만져 보는 가상 방. 방 그림(room.svg)에 깊이를 붙이고, 엔진의 가상 카메라(sim.js)를 그대로 쓴다.
import {room} from './sim.js'

// room.svg의 1600x900 좌표
const WINDOW=[[130,139.8],[350,176.6],[350,609.5],[130,635.6]],GLASS=[[152,174.5],[332,198.2],[332,587.1],[152,601.9]]
const FRAME=[560,215,230,290],SHELF=[900,345,500,20]
const BOX=[[1010,590],[1230,590],[1230,790],[1010,790],[1290,570],[1290,765]]

function depth(x,y){
  const back=x<430?2.5/(1+(430-x)/430*.3):2.5
  if(x>=1010&&x<1230&&y>=590&&y<790) return 2.15
  if(x>=1230&&x<1290&&y>=590-(x-1230)/3&&y<790-(x-1230)*5/12) return 2.15+(x-1230)*.0045
  if(y>=570&&y<590&&x>=1010+(590-y)*3&&x<1230+(590-y)*3) return 2.15+(590-y)*.0135
  if(x>=840&&x<1540&&y>=776) return 2.1
  const [l,t,w,h]=SHELF
  if(x>=l&&x<l+w&&y>=t&&y<t+h) return 2.3
  const [a,b,c,d]=FRAME
  return x>=a&&x<a+c&&y>=b&&y<b+d?2.46:back
}

// turn: 프로젝터가 옆으로 틀어진 각도(라디안)
export function virtualRoom({data},turn=0){
  const sim=room(0),{w,h,u,v,rgb}=sim,cos=Math.cos(.16+turn),sin=Math.sin(.16+turn)
  const far=new Float32Array(w*h),near=new Float32Array(480*270).fill(9)
  const cell=i=>u[i]>=0&&u[i]<1920&&v[i]>=0&&v[i]<1080?(v[i]>>2)*480+(u[i]>>2):-1
  for(let i=0;i<far.length;i++){
    const x=i%w+.5,y=Math.floor(i/w)+.5,z=depth(x*1.25,y*1.25)
    const a=(x-w/2)/900+.48/z,b=(y-h/2)/900+.14/z,d=sin*a+cos
    u[i]=960+1410*(cos*a-sin)/d;v[i]=540+1410*b/d
    far[i]=z*d
    const k=cell(i)
    if(k>=0) near[k]=Math.min(near[k],far[i])
  }
  for(let i=0;i<far.length;i++){
    const k=cell(i),lit=k>=0&&far[i]<near[k]+.06
    for(let c=0;c<3;c++) rgb[3*i+c]=lit?(data[4*i+c]/255)**.6:0
  }
  return sim
}

// 가상 방의 물건을 미리 찍어 둔 자리. rect는 사진 안에서 화면이 놓인 자리다.
export function demo([x,y,w,h]){
  const at=pts=>pts.map(([a,b])=>[(a/1600-x)/w,(b/900-y)/h])
  const [a,b,c,d]=FRAME,[l,t,s]=SHELF
  return [['wall',[]],['frame',at([[a,b],[a+c,b],[a+c,b+d],[a,b+d]])],['box',at(BOX)],['shelf',at([[l,t],[l+s,t]])],['window',at([...WINDOW,...GLASS])]]
}

// 프로젝터로 보낸 그림이 벽에 닿은 모습을 카메라 자리에서 그린다.
export function roomView(canvas,sim,pic){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false})
  if(!gl) throw Error('크롬에서 그래픽 가속을 켜고 다시 열어 주세요.')
  const program=gl.createProgram()
  for(const [type,code] of [[gl.VERTEX_SHADER,`#version 300 es
void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0,1);}`],[gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;precision highp sampler2D;
uniform sampler2D light,where,paint;out vec4 color;
void main(){ivec2 p=ivec2(gl_FragCoord.x,${sim.h}.-gl_FragCoord.y);
vec3 a=texelFetch(paint,p,0).rgb;vec4 q=texelFetch(where,p,0);
vec3 beam=q.b>0.?texture(light,q.rg).rgb:vec3(0);
color=vec4(a*.62+pow(a,vec3(.6))*beam*1.15,1);}`]]){
    const s=gl.createShader(type)
    gl.shaderSource(s,code);gl.compileShader(s);gl.attachShader(program,s)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('가상 방을 그리지 못했습니다.')
  gl.useProgram(program)
  const texture=(unit,name,filter)=>{
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,k,filter)
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
    gl.uniform1i(gl.getUniformLocation(program,name),unit)
  }
  texture(1,'where',gl.NEAREST)
  function aim(sim){
    const where=new Float32Array(sim.w*sim.h*4)
    for(let i=0;i<sim.u.length;i++) where.set([sim.u[i]/1920,sim.v[i]/1080,sim.rgb[3*i]],4*i)
    gl.activeTexture(gl.TEXTURE1)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,sim.w,sim.h,0,gl.RGBA,gl.FLOAT,where)
    gl.activeTexture(gl.TEXTURE0)
  }
  aim(sim)
  texture(2,'paint',gl.NEAREST)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pic)
  texture(0,'light',gl.LINEAR)
  return Object.assign(light=>{
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,light)
    gl.drawArrays(gl.TRIANGLES,0,3)
  },{aim})
}
