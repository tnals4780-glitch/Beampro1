const vertex=`#version 300 es
layout(location=0) in vec2 pos;
layout(location=1) in vec2 uv;
layout(location=2) in vec3 gain;
out vec2 p;
out vec3 g;
void main(){p=uv;g=gain;gl_Position=vec4(pos*vec2(2,-2)+vec2(-1,1),0,1);}`

// FSR1-inspired directional reconstruction and contrast-limited sharpening.
// Single pass approximation, not AMD's reference kernels.
const fragment=`#version 300 es
precision highp float;
in vec2 p;
in vec3 g;
uniform sampler2D src;
uniform float sharp;
uniform bool correct;
out vec4 color;
float l(vec3 a){return dot(a,vec3(.25,.5,.25));}
void main(){
  vec2 d=1./vec2(textureSize(src,0));
  vec3 c=texture(src,p).rgb;
  vec3 a=texture(src,p-vec2(d.x,0)).rgb,b=texture(src,p+vec2(d.x,0)).rgb;
  vec3 t=texture(src,p-vec2(0,d.y)).rgb,f=texture(src,p+vec2(0,d.y)).rgb;
  vec2 grad=vec2(l(b-a),l(f-t));
  vec2 tangent=vec2(-grad.y,grad.x)*inversesqrt(dot(grad,grad)+.0001)*d*.55;
  vec3 along=(texture(src,p+tangent).rgb+texture(src,p-tangent).rgb)*.5;
  vec3 lo=min(min(a,b),min(t,f)),hi=max(max(a,b),max(t,f));
  vec3 base=mix(c,along,.25);
  vec3 limit=min(lo,1.-hi);
  vec3 weight=min(vec3(.18),limit/(4.*(hi-lo)+.001))*sharp;
  vec3 result=(base-weight*(a+b+t+f))/(1.-4.*weight);
  color=vec4(clamp(result,0.,1.)*(correct?g:vec3(1)),1);
}`

export function renderer(canvas){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false})
  if(!gl) throw Error('크롬에서 그래픽 가속을 켜고 다시 열어 주세요.')
  const program=gl.createProgram()
  for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,code)
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const sharp=gl.getUniformLocation(program,'sharp'), correct=gl.getUniformLocation(program,'correct')
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
  for(let i=0;i<3;i++){
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i,i===2?3:2,gl.FLOAT,false,28,i*8)
  }
  let count=0
  function setMap({cols,rows,pos,ok,gain}){
    const data=[],indices=[]
    function tri(a,b,c){if(ok[a]&&ok[b]&&ok[c]) indices.push(a,b,c)}
    for(let y=0;y<rows;y++) for(let x=0;x<cols;x++){
      const i=y*cols+x
      data.push(pos[2*i],pos[2*i+1],x/(cols-1),y/(rows-1))
      for(let k=0;k<3;k++) data.push(gain?.[3*i+k]??1)
      if(x+1<cols&&y+1<rows){
        tri(i,i+1,i+cols)
        tri(i+cols+1,i+cols,i+1)
      }
    }
    count=indices.length
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(indices),gl.STATIC_DRAW)
  }
  function draw(source,strength=.65,correctColor=true){
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)
    gl.uniform1f(sharp,Math.min(1,Math.max(0,strength)))
    gl.uniform1i(correct,+correctColor)
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0)
  }
  return {setMap,draw}
}
