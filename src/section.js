import * as T from 'three'

// 一个顶点对应一个粗粒化单元。用带深度的球形点精灵绘制密集剖面。
function particles(positions, colors, radii) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('radius', new T.Float32BufferAttribute(radii, 1))
  const mat = new T.ShaderMaterial({
    transparent:true, vertexColors:true,
    uniforms:{fade:{value:1},pixels:{value:1}},
    vertexShader:`attribute float radius; uniform float pixels;
      varying vec3 pigment; varying float depth;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        pigment=color;
        float r=radius*length(modelMatrix[0].xyz);
        gl_PointSize=max(1.,2.*pixels*r);
        depth=r*abs(projectionMatrix[2].z)*.5;
      }`,
    fragmentShader:`uniform float fade; varying vec3 pigment; varying float depth;
      void main(){
        vec2 p=gl_PointCoord*2.-1.; float d=dot(p,p); if(d>1.)discard;
        vec3 n=vec3(p,sqrt(1.-d));
        float l=max(0.,dot(n,normalize(vec3(-.55,-.8,.65))));
        vec3 c=pigment*(.27+.83*l)+.22*pow(l,14.);
        gl_FragDepth=gl_FragCoord.z-depth*n.z;
        gl_FragColor=vec4(c,fade*(1.-smoothstep(.84,1.,d)));
        #include <colorspace_fragment>
      }`
  })
  return new T.Points(geo,mat)
}

const tau=2*Math.PI, {cos,sin}=Math
const blue=0x48b3ed, rose=0xf7a2b3, gold=0xefbd70, violet=0xb598fd, red=0xf16a49, mint=0x55d9bd
export function section(name, species){
  const xyz=[],rgb=[],radii=[],color=new T.Color()
  let seed=37
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const jitter=r=>(rand()-.5)*r
  function bead(x,y,z,r,c){
    xyz.push(x,y,z);radii.push(r);color.setHex(c).multiplyScalar(.77+rand()*.32).toArray(rgb,rgb.length)
  }
  // 蛋白表面的颗粒沿椭球分布，避免仅用单个球表示一个复合体。
  function domain(x,y,z,r,c,stretch=1){
    const n=Math.max(20,Math.round(r*880*stretch))
    for(let i=0;i<n;i++){
      const v=2*i/n-1,a=2.39996*i,k=Math.sqrt(1-v*v)*r*(.91+jitter(.22))
      bead(x+k*cos(a),y+v*r*stretch,z+k*sin(a),r*.26,c)
    }
  }
  function lipid(x,y,z,sign,c,h){
    bead(x,y+sign*h,z,.016,c)
    for(const side of [-1,1])for(let j=1;j<=6;j++){
      bead(x+side*.007+jitter(.004),y+sign*h*(1-j/6.5),z+jitter(.006),.0085,gold)
    }
  }
  function sheet(y,hole=0,head=rose,bend=()=>0,half=.74){
    for(let i=-32;i<=32;i++)for(let j=-22;j<=22;j++){
      const x=i*.032+(j%2)*.015,z=j*.03,d=Math.hypot(x,z)
      if(d<hole||d>1.04||Math.abs(z)>half||z>.15+Math.abs(x)*.5)continue
      for(const sign of [-1,1])lipid(x,y+bend(x,z,d)+jitter(.006),z,sign,head,.077)
    }
  }
  function ring(n,r,y,size,c,height=1,angle=0){
    for(let i=0;i<n;i++){
      const a=tau*i/n+angle
      domain(r*cos(a),y,r*sin(a),size,c,height)
    }
  }
  function filament(start,end,c,r=.014){
    const count=Math.ceil(Math.hypot(...start.map((x,i)=>end[i]-x))/r)
    for(let i=0;i<=count;i++)bead(...start.map((x,k)=>x+(end[k]-x)*i/count),r,c)
  }
  let title,caption,tilt=.52
  if(['大核','细胞核'].includes(name)){
    title='核孔与核膜';caption='粉色头基和金色疏水尾构成内外核膜。蓝色支架呈八重对称，围出中央运输通道。'
    for(const s of [-1,1]){
      sheet(s*.19,.46,rose,(_,__,d)=>-s*.076*Math.exp(-12*(d-.46)))
      ring(8,.34,s*.25,.115,s>0?red:violet)
      ring(16,.25,s*.2,.049,blue,1.35)
    }
    ring(8,.36,0,.125,blue,1.55)
    ring(16,.237,0,.044,mint,2.4)
    for(let i=0;i<8;i++){
      const a=i*tau/8
      filament([.33*cos(a),-.27,.33*sin(a)],[.19*cos(a),-.69,.19*sin(a)],violet)
      filament([.32*cos(a),.28,.32*sin(a)],[.43*cos(a+.23),.5+jitter(.13),.43*sin(a+.23)],rose)
    }
    ring(24,.19,-.69,.025,violet);tilt=.69
  }else if(['鞭毛','纤毛'].includes(name)){
    title='轴丝横切面';caption='外圈九组微管双联体围绕中央两根微管。红色为动力蛋白臂，金色为径向辐条。'
    function tube(x,z,angle,n){
      for(let i=0;i<n;i++)for(let j=0;j<14;j++){
        const a=angle+i*tau/13
        domain(x+.093*cos(a),j*.047-.32,z+.093*sin(a),.024,j%2?blue:mint)
      }
    }
    for(let i=0;i<9;i++){
      const a=tau*i/9,x=.62*cos(a),z=.62*sin(a)
      tube(x,z,a,13);tube(x-.165*sin(a),z+.165*cos(a),a-.6,10)
      for(const y of [-.22,0,.22]){
        filament([x,y,z],[.25*cos(a),y,.25*sin(a)],gold,.019)
        domain(x+.15*sin(a),y,z-.15*cos(a),.061,red)
      }
    }
    for(const s of [-1,1])tube(s*.127,0,0,13)
    if(species==='眼虫')for(let i=-3;i<=3;i++)filament([.91,-.33,i*.05],[.91,.33,i*.05],violet)
    tilt=1.07
  }else if(name==='叶绿体'||name==='线粒体'){
    const green=name==='叶绿体'
    title=green?'类囊体膜':'线粒体内膜嵴'
    caption=green?'绿色膜上分布着光系统复合体。蓝色转子和金色催化头组成 ATP 合酶。':'起伏的内膜承载呼吸链复合体，ATP 合酶的金色催化头朝向基质。'
    const wave=x=>green?0:.145*cos(7*x)
    sheet(-.07,0,green?mint:rose,wave)
    if(green)sheet(-.4,0,mint)
    for(const x of [-.65,0,.65]){
      const y=wave(x)
      for(let j=0;j<10;j++)domain(x+.096*cos(j*tau/10),y-.06,.096*sin(j*tau/10),.033,blue,3.8)
      filament([x,y,0],[x,y+.31,0],violet,.035)
      for(let j=0;j<6;j++)domain(x+.097*cos(j*tau/6),y+.37,.097*sin(j*tau/6),.093,j%2?gold:red,1.35)
    }
    for(const x of [-.34,.34])for(let j=0;j<14;j++)domain(x+jitter(.25),wave(x)-.05,jitter(.21),.05,green?0x99d644:violet,3.1)
    tilt=.31
  }else if(['细胞壁','伪足','口沟'].includes(name)){
    const wall=name==='细胞壁'
    title=wall?'细胞壁多糖网':name==='伪足'?'膜下肌动蛋白网':'口沟膜与骨架'
    caption=wall?'交织的葡聚糖支撑细胞壁。外侧是甘露糖蛋白，内侧为几丁质纤维。':'粉色膜层下方是交织的微丝。蓝色和青色颗粒沿双股螺旋排列。'
    if(!wall)sheet(.37,0,rose,x=>name==='口沟'?.18*x*x:0)
    for(let row=0;row<16;row++)for(let i=-38;i<=38;i++){
      const x=i*.024,y=(row%4-1.5)*.143-.1+x*(row%2?-.31:.31),z=Math.floor(row/4)*.16-.25
      for(const s of [-1,1])bead(x,y+s*.024*cos(i*.34),z+s*.024*sin(i*.34),.022,s>0?mint:blue)
      if(i%10===0)filament([x,y,z],[x+.1,y+.12,z+.02],wall?gold:red)
    }
    if(wall)for(let i=-9;i<=9;i++){
      domain(i*.1,.36,0,.058,violet)
      for(const s of [-1,1])filament([i*.1,.39,0],[i*.1+s*.051,.54+rand()*.16,0],rose,.021)
      filament([-.93,-.64,i*.04],[.93,-.64,i*.04],gold)
    }
    tilt=.26
  }else if(name==='眼点'||name==='蛋白核'){
    const eye=name==='眼点'
    title=eye?'色素脂滴':'固碳酶基质';caption=eye?'橙色类胡萝卜素分布于富含脂质的色素颗粒中。':'蓝色与金色亚基构成 RuBisCO 复合体，紫色连接蛋白在复合体之间延伸。'
    for(let i=-3;i<=3;i++)for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++){
      if(i*i+j*j+k*k>10)continue
      const x=i*.27,y=j*.24,z=k*.24
      if(eye){domain(x,y,z,.123,gold);for(let a=-2;a<=2;a++)filament([x-.08,y+a*.026,z+.09],[x+.08,y+a*.026,z+.09],red)}
      else{
        for(let a=0;a<4;a++)for(const s of [-1,1]){
          domain(x+.061*cos(a*1.57),y+.033*s,z+.061*sin(a*1.57),.047,blue)
          bead(x+.05*cos(a*1.57),y+.091*s,z+.05*sin(a*1.57),.031,gold)
        }
        if(i<2)filament([x,y,z],[x+.27,y,z],violet,.011)
      }
    }
  }else{
    const plasma=name==='细胞膜'
    title=plasma?'膜通道与脂双层':`${name}膜与质子泵`
    caption=plasma?'粉色亲水头朝向两侧水相，金色疏水尾相对。中央跨膜蛋白围成通道。':'蓝色跨膜区和上方催化头组成 V 型质子泵。催化头位于细胞质一侧。'
    sheet(-.12,.26,rose,(x,z)=>.08*(x*x+z*z));ring(12,.19,-.12,.056,blue,3.1)
    if(!plasma){
      filament([0,-.1,0],[0,.38,0],violet,.048)
      ring(6,.175,.39,.153,red,1.2);ring(6,.17,.49,.11,gold)
    }else{
      ring(6,.18,.076,.093,violet,1.35)
      for(let i=-4;i<=4;i++)filament([-.84,-.39,i*.1],[.84,-.39,i*.1],mint)
    }
    for(let i=0;i<15;i++)domain(.7*cos(i*tau/15),-.09,.46*sin(i*tau/15),.068,mint,2.6)
  }
  return {title,caption,tilt,mesh:particles(xyz,rgb,radii)}
}