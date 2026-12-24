import * as T from 'three'
import {species} from './life.js'
import {buildStructureAssembly} from './molBuilder.js'

const sphere = new T.SphereGeometry(1,64,40)
const rand=Math.random, tau=Math.PI*2
const vec=(...xyz)=>new T.Vector3(...xyz)
const add=(parent,obj,x=0,y=0,z=0)=>{ parent.add(obj); obj.position.set(x,y,z);return obj }
const clock={value:0}
export function animate(t){clock.value=t}
// Surface relief shared by the transparent membranes and organelles.
const map=document.createElement('canvas');map.width=1024;map.height=512
const brush=map.getContext('2d')
for(let i=0;i<52000;i++){
  brush.fillStyle=`rgba(255,255,255,${rand()*.7})`
  brush.beginPath();brush.arc(rand()*1024,rand()*512,rand()**4*4+.4,0,tau);brush.fill()
}
const grain=new T.CanvasTexture(map);grain.wrapS=grain.wrapT=T.RepeatWrapping
function gel(color,base){
  return new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{
    tint:{value:new T.Color(color)},base:{value:base},grain:{value:grain},fade:{value:1},time:clock},
    vertexShader:`varying vec3 n; varying vec2 v; varying vec3 vCol;
    void main(){v=uv;n=normalMatrix*normal;vCol=vec3(1.);
      #ifdef USE_INSTANCING_COLOR
        vCol=instanceColor;
      #endif
      vec4 p=vec4(position,1.);
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
      #endif
      gl_Position=projectionMatrix*modelViewMatrix*p;}`,
    fragmentShader:`uniform vec3 tint;uniform float base,fade,time;uniform sampler2D grain;varying vec3 n; varying vec2 v; varying vec3 vCol;
    void main(){vec3 N=normalize(n);float rim=1.-abs(N.z);
      float g=texture2D(grain,v).a;float h=texture2D(grain,v*3.+vec2(time*.003,0.)).a;
      float l=max(0.,dot(N,normalize(vec3(-.45,.68,.55))));
      float spec=pow(l,26.)*.6+pow(max(0.,dot(N,normalize(vec3(.5,-.8,.2)))),14.)*.4;
      vec3 baseCol=tint*vCol;
      vec3 col=baseCol*(.34+l*.46+rim*.75+g*.55+h*.32)+vec3(.74,.95,1.)*(pow(rim,5.)*.72+spec);
      gl_FragColor=vec4(col,fade*min(1.,base+rim*rim*.88+g*.25+spec*.62));
      #include <colorspace_fragment>
    }`})
}
function ball(parent,color,pos,size,alpha=.8,geo=sphere){
  const mesh=add(parent,new T.Mesh(geo,gel(color,alpha)),...pos)
  mesh.scale.set(...size);return mesh
}
function dots(parent,count,color,radius,locate){
  const mesh=add(parent,new T.InstancedMesh(new T.IcosahedronGeometry(1,1),gel(color,.54),count))
  const m=new T.Matrix4()
  for(let i=0;i<count;i++){
    const s=radius*(.16+rand()**3);mesh.setMatrixAt(i,m.makeScale(s,s,s).setPosition(...locate()))
  }return mesh
}
const point=()=>vec(rand()-.5,rand()-.5,rand()-.5).normalize().multiplyScalar(rand()**.34)
function curve(parent,color,coords,r){
  return add(parent,new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(coords.map(p=>vec(...p))),24,r,6),gel(color,.85)))
}
function shape(p,id){
  const {x,y,z}=p
  if(id===0)return vec(x,y*(.434+.075*x)-.049*x*x-.085*Math.exp(-((x-.38)**2)*19)*Math.min(0,y),z*.36)
  if(id===1)return vec(x,y*.31*(1+x*.37)+.09*Math.sin(x*4),z*.25)
  if(id===2)return p.multiplyScalar(.82+.14*Math.sin(7*x+4*y)+.13*Math.sin(8*y-3*x)+.07*Math.sin(14*x)).multiply(vec(1,.78,.47))
  return p.multiply(vec(.85,id===3?.73:.61,.57))
}
function hairs(parent){
  const vertices=[], phases=[]
  for(let i=0;i<3200;i++){
    const p=point().normalize(),a=shape(p,0),n=vec(p.x*.47,p.y,p.z).normalize(),len=.035+rand()*.045
    for(let k of [0,.5,.5,1]){
      vertices.push(...a.clone().addScaledVector(n,k*len).add(vec(-.033*k*k,0,0)).toArray());phases.push(k)
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('k',new T.Float32BufferAttribute(phases,1))
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:clock,fade:{value:1}},vertexShader:`attribute float k;uniform float time;varying float a;
  void main(){vec3 p=position;p.x+=.028*k*sin(time*6.+position.x*25.);a=.47-.28*k;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader:`varying float a;uniform float fade;void main(){gl_FragColor=vec4(.56,.95,1.,a*fade);}`})
  add(parent,new T.LineSegments(geo,mat))
}
export function organism(id){
  const root=new T.Group(),{color}=species[id],parts=[]
  const skin=sphere.clone(),attr=skin.attributes.position
  for(let i=0;i<attr.count;i++)attr.setXYZ(i,...shape(vec().fromBufferAttribute(attr,i),id).toArray())
  skin.computeVertexNormals()
  const wall=ball(root,color,[],[1,1,1],.145,skin);wall.renderOrder=3
  ball(root,color,[],[.982,.954,.958],.055,skin).renderOrder=2
  if(!id)hairs(root)
  for(const c of [color,'#cafaff',id===1||id===3?'#c8ff38':'#ffcb64'])dots(root,c===color?1250:350,c,.021,()=>shape(point().multiplyScalar(.93),id).toArray())
  function part(i,...pos){return parts[i]=add(root,new T.Group(),...pos)}
  const nucleus=part(0,-.1,.035,.06)
  const core=ball(nucleus,'#b683ff',[],[id===1?.14:.22,id===1?.12:.155,.14],.88)
  core.rotation.z=-.36
  dots(core,240,'#e59eff',.105,()=>point().toArray())
  ball(nucleus,'#7336c8',[.052,0,.09],[.072,.067,.052])
  const pumps=[]
  for(const x of id===0?[.63,-.68]:[id===4?.39:.54]){
    const pump=x>0?part(1,x,.07,.06):add(root,new T.Group(),x,-.06,.04)
    pumps.push(pump)
    if(id!==4)for(let j=0;j<9;j++){
      const a=tau*j/9;ball(pump,'#95faff',[.1*Math.cos(a),.1*Math.sin(a),0],[.092,.017,.024],.61).rotation.z=a
    }
    ball(pump,'#6af3ff',[],[.106,.106,.106],.32)
    ball(pump,'#dafcff',[0,.01,.02],[.05,.05,.05],.5)
    if(id===4)pump.scale.setScalar(1.85)
  }
  const alga=id===1||id===3
  const positions=alga?[[-.43,.105],[.28,.21],[.18,-.16],[-.32,-.19],[.49,-.17],[-.63,.014]]:[[-.39,.155],[.25,.221],[.45,-.12],[-.29,-.18],[.13,-.19],[-.55,.08],[.77,-.06]]
  positions.forEach(([x,y],i)=>{
    if(id===4&&i>3||id===2&&i>5)return
    const g=i?add(root,new T.Group(),x,y,.125):part(2,x,y,.125)
    if(alga||id===4){
      g.rotation.z=Math.sin(i*4)*.6
      ball(g,alga?'#5ac724':'#ff8949',[],[.148,.067,.069])
      for(let k=-3;k<=3;k++)ball(g,alga?'#caff42':'#ffe788',[k*.03,0,.045],[.009,.041,.012])
    }else{
      const c=i%3===1?'#54f1cd':'#ffb536'
      ball(g,c,[],[.092,.092,.092],.54);dots(g,32,c,.027,()=>point().multiplyScalar(.076).toArray());g.scale.setScalar(i?.4+rand()*.53:1)
    }
  })
  const flags=[]
  if(alga){
    const flag=part(3,.83,0,0)
    for(const s of id===1?[1]:[1,-1])flags.push(curve(flag,'#cfff98',[[0,0,0],[.24,.12*s,0],[.47,.14*s,.07],[.7,.32*s,0],[.9,.38*s,-.1]],.009))
    ball(part(4,id===1?.69:-.35,id===1?-.112:-.31,.12),id===1?'#ff4428':'#ffee93',[],[.071,.061,.057])
  }else{
    part(3,...shape(vec(-.65,.76,0),id).toArray());part(4,...shape(vec(.34,-.94,0),id).toArray())
    if(!id)for(let i=0;i<9;i++)curve(parts[4],i%2?'#1f96aa':'#71ebe8',[[-.29,.17,.21],[-.15,.16+i*.008,.23],[.02,.08+i*.006,.18],[.2,.008,.04]],.008)
  }
  const intake=[]
  if(id===0||id===2)for(let i=0;i<7;i++)intake.push(ball(root,'#ffcf52',[],[.021,.021,.021]))
  root.userData={parts,update(t,progress){
    pumps.forEach((p,i)=>{if(id!==4)p.scale.setScalar(.82+.21*Math.sin(3*t+i))})
    flags.forEach((p,i)=>p.rotation.x=.6*Math.sin(4*t+i))
    if(id===2)wall.scale.y=1+.065*Math.sin(2*t)
    nucleus.scale.x=1+.46*Math.exp(-((progress-.7)**2)*120)
    intake.forEach((p,i)=>{
      const u=(t*.29+i/7)%1
      p.visible=progress>.12&&progress<.49
      p.position.copy(parts[id===0?4:3].position).multiplyScalar(1.5).lerp(parts[2].position,u)
      p.position.z+=.19*Math.sin(u*Math.PI)
    })
  }}
  return root
}
export function drop(){
  const g=new T.Group();ball(g,'#4fceff',[],[.81,.81,.81],.13)
  dots(g,520,'#88efff',.017,()=>point().multiplyScalar(.77).toArray())
  for(let i=0;i<17;i++)ball(g,species[i%5].color,point().multiplyScalar(.65).toArray(),[.081,.037,.043],.65).rotation.z=i*2
  return g
}
function water(){
  const g=new T.Group();ball(g,'#ff554c',[],[.36,.36,.36],1)
  for(const s of [-1,1]){ball(g,'#e3faff',[s*.554,.43,0],[.216,.216,.216],1);curve(g,'#d6e9f6',[[0,0,0],[s*.28,.215,0],[s*.554,.43,0]],.066)}return g
}

// 拓扑图标：球表示结构域或重复单元，不是逐原子坐标。
export function molecularModel({shape,key}){
  if(shape==='water')return water()
  const g=new T.Group(),cyan='#39dfe7',gold='#ffbe51',purple='#b88bff',lime='#8ce977'
  const seed=[...key].reduce((n,c)=>n+c.charCodeAt(0),0)
  const bead=(pos,color,r=.1)=>ball(g,color,pos,[r,r,r],.95)
  const path=(points,color=cyan,r=.037)=>curve(g,color,points,r)
  const series=(n,fn)=>Array.from({length:n},(_,i)=>fn(i,i/(n-1)))
  const ring=(x,y,r,n=6,c=cyan)=>path(series(n+1,(_,u)=>[x+r*Math.cos(u*tau),y+r*Math.sin(u*tau),0]),c,.044)
  switch(shape){
    case 'dna':case 'actin':case 'rna':case 'flex':{
      const strand=phase=>series(31,(_,u)=>[1.8*u-.9,.26*Math.cos(phase+u*10),.26*Math.sin(phase+u*10)])
      const a=strand(0),b=strand(Math.PI)
      if(shape==='actin'){
        for(let i=0;i<=30;i+=3){bead(a[i],cyan,.175);bead(b[i],purple,.175)}
      }else if(shape==='flex'){
        path(a,purple,.056);for(let i=0;i<=30;i+=6)bead(a[i],gold)
      }else{
        path(a,cyan,.058);if(shape==='dna')path(b,purple,.058)
        for(let i=1;i<30;i+=2)path([a[i],[i*.06-.9,0,0],shape==='dna'?b[i]:[i*.06-.9,-a[i][1]*.2,-a[i][2]*.2]],i%4===1?gold:lime,.033)
      }break
    }
    case 'tube':case 'channel':case 'ring':case 'pump':case 'helix':{
      const count={tube:13,channel:6,ring:8,pump:10,helix:4+seed%4}[shape]
      for(let i=0;i<count;i++){
        const angle=i*tau/count,r=shape==='ring'?.57:.37,x=r*Math.cos(angle),z=r*Math.sin(angle)
        if(shape==='tube'||shape==='ring'){
          const n=shape==='tube'?8:2
          for(let j=0;j<n;j++)bead([x,(j-(n-1)/2)*.195,z],j%2?gold:cyan,shape==='tube'?.1:.21)
        }else{
          path(series(44,(_,u)=>[x+.078*Math.cos(u*26),shape==='pump'?u*.61-.72:u*1.24-.62,z+.078*Math.sin(u*26)]),i%2?cyan:purple,.055)
        }
      }
      if(shape==='pump'){
        path([[0,-.48,0],[0,0,0],[0,.51,0]],gold,.1)
        for(let i=0;i<6;i++)bead([.32*Math.cos(i*tau/6),.48,.32*Math.sin(i*tau/6)],i%2?gold:lime,.26)
      }
      g.rotation.x=shape==='ring'?1.15:.48;g.rotation.z=shape==='tube'?-.92:-.2;break
    }
    case 'lipid':case 'fat':case 'cardio':{
      const count=shape==='fat'?3:shape==='cardio'?4:2
      for(let i=0;i<count;i++){
        const x=(i-(count-1)/2)*.21
        path(series(13,(j,u)=>[x+.045*(j%2)+(i%2&&u>.55?.42*(u-.55):0),.29-u,0]),gold,.05)
      }
      path([[-.35,.29,0],[0,.29,0],[.35,.29,0]],cyan,.073)
      if(shape==='cardio'){bead([-.22,.45,0],cyan,.17);bead([.22,.45,0],cyan,.17)}
      else if(shape!=='fat')bead([0,.47,0],key==='galacto'?lime:cyan,.22)
      break
    }
    case 'pigment':case 'sterol':case 'atp':{
      if(shape==='pigment'){
        for(const x of [-.22,.22])for(const y of [-.22,.22])ring(x,y+.2,.22,5,lime)
        bead([0,.2,0],gold,.118);path([[.2,-.02,0],[.36,-.32,.08],[.1,-.61,.12],[.6,-.76,0]],lime)
      }else if(shape==='sterol'){
        for(let i=0;i<4;i++)ring(-.72+i*.37,0,.21,i===3?5:6,gold)
        path([[.56,0,0],[.68,.17,0],[.88,.1,.1]],gold);bead([-.94,0,0],cyan)
      }else{
        ring(-.76,.15,.18);ring(-.47,.15,.15,5);ring(-.2,-.05,.2,5,purple)
        for(let i=0;i<3;i++)bead([.15+i*.32,-.07,0],gold,.17)
      }break
    }
    case 'chain':case 'sugar':case 'glyco':case 'polyene':{
      const points=series(11,(i,u)=>[1.7*u-.85,.09*(i%2),.1*Math.cos(u*7)])
      path(points,gold)
      points.forEach((p,i)=>{
        bead(p,shape==='polyene'?gold:i%2?cyan:lime,shape==='polyene'?.06:.11)
        if(['sugar','glyco'].includes(shape)&&i%4===1)for(let j=1;j<=3;j++)bead([p[0],p[1]+j*.16,p[2]],lime,.086)
      })
      if(shape==='glyco')for(let i=0;i<5;i++)bead([i*.23-.46,-.22,.08*Math.sin(i)],purple,.21)
      break
    }
    case 'ions':case 'small':{
      for(let i=0;i<6;i++)bead([.63*Math.cos(i*tau/6),.48*Math.sin(i*tau/6),.19*Math.cos(i*2)],[cyan,purple,gold,lime][i%4],.12+i*.019)
      break
    }
    case 'motor':{
      for(const s of [-1,1]){
        path([[0,-.76,0],[s*.05,-.1,0],[s*.31,.34,0]],purple,.075)
        bead([s*.32,.38,0],cyan,.28);bead([s*.32,.44,.22],gold,.12)
      }break
    }
    case 'protein':{
      const chain=series(60,(_,u)=>[.61*Math.sin(13*u),.46*Math.cos((seed%9+11)*u),.48*Math.sin(21*u)])
      path(chain,cyan,.09);chain.forEach((p,i)=>{if(i%3===0)bead(p,i%2?gold:purple,.132)})
      break
    }
    default:throw Error(`未知分子图示：${shape}`)
  }
  return g
}

// 用分子直接组装对应的生物结构（委托给 molBuilder 的高密度 InstancedMesh 组装器）
export function structureAssembly(speciesName,partName,entries){
  return buildStructureAssembly(speciesName,partName,entries,clock)
}

function _legacyStructureAssembly(speciesName,partName,entries){
  const group=new T.Group()
  const items=[]
  const byKey=new Map(entries.map(e=>[e.key,e]))
  // 把同一种分子的多个副本挂在同一个逻辑节点下，缩放聚焦时该分子集群整体高亮
  const addGroup=(key)=>{
    const entry=byKey.get(key)
    if(!entry)return null
    const node=new T.Group()
    node.userData.key=key
    group.add(node)
    const info={key,entry,node,focusPos:vec(0,0,0),focusScale:.62,parts:[]}
    items.push(info)
    return {
      node,info,
      put(pos,scale=.24,rot=[0,0,0]){
        const obj=molecularModel(entry)
        obj.position.set(...pos)
        obj.scale.setScalar(scale)
        obj.rotation.set(...rot)
        node.add(obj)
        info.parts.push(obj)
        return obj
      },
      focusAt(pos,scale=.6){
        info.focusPos.set(...pos)
        info.focusScale=scale
      }
    }
  }
  const has=k=>byKey.has(k)

  // 1) 细胞核 / 大核：脂双层核膜 + 核孔复合体 + 内部染色质(DNA+组蛋白) + RNA + 水/离子
  if(partName==='细胞核'||partName==='大核'){
    const lipid=addGroup('lipid')
    if(lipid){
      for(let i=0;i<24;i++){
        const phi=Math.acos(1-2*(i+.5)/24),theta=Math.PI*(1+Math.sqrt(5))*i
        const r=.96,x=r*Math.sin(phi)*Math.cos(theta),y=r*Math.cos(phi),z=r*Math.sin(phi)*Math.sin(theta)
        const obj=lipid.put([x,y,z],.16,[0,0,0])
        obj.lookAt(0,0,0);obj.rotateX(-Math.PI/2)
      }
      lipid.focusAt([.88,.32,.2],.9)
    }
    const pore=addGroup('pore')
    if(pore){
      [[.98,0,0],[-.98,0,0],[0,.98,0],[0,-.98,0],[0,0,.98],[.66,.52,.54],[-.66,-.52,.54]].forEach(([x,y,z],i)=>{
        const obj=pore.put([x,y,z],.2,[0,0,0])
        obj.lookAt(0,0,0);obj.rotateX(Math.PI/2)
        if(i===0)pore.focusAt([x,y,z],.85)
      })
    }
    const dna=addGroup('dna')
    if(dna){
      dna.put([0,.05,0],.46,[.2,.1,.3])
      dna.put([-.22,-.22,.16],.34,[-.3,.8,-.4])
      dna.put([.2,.24,-.16],.3,[.6,-.5,.2])
      dna.focusAt([0,.05,0],.82)
    }
    const histone=addGroup('histone')
    if(histone){
      [[-.34,.14,.1],[.28,-.06,.18],[0,.3,-.08],[-.1,-.32,-.1]].forEach((p,i)=>{
        histone.put(p,.21,[i,i*.7,0])
      })
      histone.focusAt([-.34,.14,.1],.88)
    }
    const rna=addGroup('rna')
    if(rna){
      rna.put([.12,.38,.28],.28,[.2,-.4,.5])
      rna.put([-.28,-.04,-.24],.25,[.5,.3,-.2])
      rna.focusAt([.12,.38,.28],.85)
    }
    const water=addGroup('water')
    if(water){
      [[.52,-.36,.3],[-.5,.28,-.26],[.34,.1,-.46],[-.36,-.44,.22]].forEach((p,i)=>water.put(p,.13,[i,i*.4,0]))
      water.focusAt([.52,-.36,.3],.95)
    }
    const salt=addGroup('salt')
    if(salt){
      [[-.56,.08,.36],[.46,.42,-.18],[0,-.56,.28]].forEach((p,i)=>salt.put(p,.14,[0,i,0]))
      salt.focusAt([-.56,.08,.36],.92)
    }
  }
  // 2) 纤毛 / 鞭毛：9+2 微管轴丝 + 动力蛋白臂 + 径向辐条 + ATP + 脂膜鞘 (+ 眼虫旁轴杆)
  else if(partName==='纤毛'||partName==='鞭毛'){
    const tub=addGroup('tubulin')
    if(tub){
      for(let i=0;i<9;i++){
        const a=i*tau/9
        tub.put([.62*Math.cos(a),0,.62*Math.sin(a)],.42,[0,a,0])
        tub.put([.74*Math.cos(a+.11),0,.74*Math.sin(a+.11)],.34,[0,a,0])
      }
      tub.put([-.14,0,0],.34,[0,0,0])
      tub.put([.14,0,0],.34,[0,0,0])
      tub.focusAt([.62,0,0],.78)
    }
    const dyn=addGroup('dynein')
    if(dyn){
      for(let i=0;i<9;i++){
        const a=i*tau/9+.18
        dyn.put([.66*Math.cos(a),.18*Math.sin(i),.66*Math.sin(a)],.18,[0,-a,1.2])
      }
      dyn.focusAt([.65,.18,.12],.92)
    }
    const spoke=addGroup('spoke')
    if(spoke){
      for(let i=0;i<9;i++){
        const a=i*tau/9
        spoke.put([.38*Math.cos(a),-.1,.38*Math.sin(a)],.17,[0,-a,Math.PI/2])
      }
      spoke.focusAt([.38,-.1,0],.9)
    }
    const atp=addGroup('atp')
    if(atp){
      for(let i=0;i<6;i++){
        const a=i*tau/6+.3
        atp.put([.52*Math.cos(a),.35*Math.cos(i),.52*Math.sin(a)],.13,[i,0,.4])
      }
      atp.focusAt([.45,.35,.22],.95)
    }
    const lipid=addGroup('lipid')
    if(lipid){
      for(let i=0;i<14;i++){
        const a=i*tau/14
        const o=lipid.put([.98*Math.cos(a),i%2?.32:-.32,.98*Math.sin(a)],.14,[0,0,0])
        o.lookAt(0,o.position.y,0);o.rotateX(-Math.PI/2)
      }
      lipid.focusAt([.98,.32,0],.92)
    }
    const salt=addGroup('salt')
    if(salt){
      [[.32,.52,-.25],[-.34,-.52,.22],[0,.58,.2]].forEach((p,i)=>salt.put(p,.13,[0,i,0]))
      salt.focusAt([.32,.52,-.25],.92)
    }
    const rod=addGroup('rod')
    if(rod){
      rod.put([1.06,0,.35],.46,[.1,0,0])
      rod.put([1.06,.45,.35],.32,[.2,.5,0])
      rod.focusAt([1.06,0,.35],.82)
    }
  }
  // 3) 叶绿体：类囊体半乳糖脂圆盘 + 光系统蛋白 + 叶绿素 + 类胡萝卜素 + ATP合酶 + RuBisCO + DNA + 水
  else if(partName==='叶绿体'){
    const galacto=addGroup('galacto')
    if(galacto){
      for(const y of [-.34,-.08,.18])for(let i=0;i<10;i++){
        const a=i*tau/10
        const o=galacto.put([.74*Math.cos(a),y,.74*Math.sin(a)],.15,[0,0,0])
        o.lookAt(0,y,0);o.rotateX(-Math.PI/2)
      }
      galacto.focusAt([.74,-.08,0],.9)
    }
    const photo=addGroup('photo')
    if(photo){
      [[-.42,.22,.42],[.46,.22,-.32],[0,-.08,.62],[-.45,-.34,-.34]].forEach((p,i)=>{
        photo.put(p,.22,[0,i,.2])
      })
      photo.focusAt([0,-.08,.62],.85)
    }
    const chl=addGroup('chl')
    if(chl){
      [[-.52,.2,.35],[.5,.2,.32],[.12,.22,.56],[-.22,-.08,.5],[.38,-.08,-.48],[-.48,-.34,.2]].forEach((p,i)=>{
        chl.put(p,.19,[.2,i,.3])
      })
      chl.focusAt([.12,.22,.56],.9)
    }
    const car=addGroup('carotene')
    if(car){
      [[.62,.24,.18],[-.64,-.06,.24],[.3,-.32,.52]].forEach((p,i)=>car.put(p,.18,[0,i,.4]))
      car.focusAt([.62,.24,.18],.9)
    }
    const syn=addGroup('synthase')
    if(syn){
      [[.72,.38,.1],[-.68,.38,-.15]].forEach((p,i)=>syn.put(p,.24,[0,i,0]))
      syn.focusAt([.72,.38,.1],.86)
    }
    const rub=addGroup('rubisco')
    if(rub){
      [[0,.62,0],[-.32,.56,.26],[.32,.56,-.22]].forEach((p,i)=>rub.put(p,.22,[i,i*.6,0]))
      rub.focusAt([0,.62,0],.86)
    }
    const dna=addGroup('dna')
    if(dna){
      dna.put([0,-.62,0],.36,[.3,.5,0])
      dna.focusAt([0,-.62,0],.86)
    }
    const water=addGroup('water')
    if(water){
      [[.42,.48,.48],[-.45,-.5,.38]].forEach((p,i)=>water.put(p,.14,[0,i,0]))
      water.focusAt([.42,.48,.48],.92)
    }
  }
  // 4) 细胞膜：磷脂双分子层片 + 甾醇/麦角甾醇 + 鞘脂 + 转运蛋白/Pma1质子泵 + 表面糖蛋白 + 皮层肌动蛋白
  else if(partName==='细胞膜'){
    const lipid=addGroup('lipid')
    if(lipid){
      for(let ix=-3;ix<=3;ix++)for(let iz=-2;iz<=2;iz++){
        if((ix===0&&iz===0)||(ix===2&&iz===0))continue
        const x=ix*.28,z=iz*.32,wave=.06*Math.sin(x*2.4+z*1.5)
        lipid.put([x,wave+.28,z],.15,[0,0,0])
        lipid.put([x,wave-.28,z],.15,[0,0,Math.PI])
      }
      lipid.focusAt([-.28,.3,.32],.92)
    }
    const sterol=addGroup(has('ergo')?'ergo':'sterol')
    if(sterol){
      [[-.42,.18,.16],[.42,-.18,-.16],[.14,.18,-.48]].forEach((p,i)=>sterol.put(p,.17,[0,i,Math.PI/2]))
      sterol.focusAt([-.42,.18,.16],.9)
    }
    const sph=addGroup('sphingo')
    if(sph){
      [[-.7,.28,.32],[.7,.28,-.32]].forEach((p,i)=>sph.put(p,.18,[0,.3,0]))
      sph.focusAt([-.7,.28,.32],.9)
    }
    const tr=addGroup('transport')
    if(tr){
      tr.put([0,0,0],.34,[0,0,0])
      tr.focusAt([0,0,0],.82)
    }
    const pma=addGroup('pma')
    if(pma){
      pma.put([.56,.05,0],.34,[0,0,0])
      pma.focusAt([.56,.05,0],.82)
    }
    const gly=addGroup('glyco')
    if(gly){
      [[-.28,.62,0],[.28,.62,.28]].forEach((p,i)=>gly.put(p,.24,[0,i*.4,0]))
      gly.focusAt([-.28,.62,0],.86)
    }
    const actin=addGroup('actin')
    if(actin){
      actin.put([-.2,-.66,.12],.48,[0,.2,0])
      actin.put([.34,-.64,-.24],.42,[0,1.1,0])
      actin.focusAt([-.2,-.66,.12],.86)
    }
  }
  // 5) 细胞壁：β-葡聚糖纤维网 + 几丁质加强环 + 外层甘露糖蛋白刷 + 水
  else if(partName==='细胞壁'){
    const glu=addGroup('glucan')
    if(glu){
      for(let i=-2;i<=2;i++){
        glu.put([0,i*.22,.16*Math.cos(i)],.64,[0,0,0])
        glu.put([i*.28,0,-.18],.56,[0,Math.PI/2,Math.PI/2])
      }
      glu.focusAt([0,0,.16],.85)
    }
    const man=addGroup('mannose')
    if(man){
      for(let i=-2;i<=2;i++){
        man.put([i*.34,.58,.18*Math.sin(i)],.24,[0,0,.2*i])
      }
      man.focusAt([0,.58,0],.88)
    }
    const chi=addGroup('chitin')
    if(chi){
      chi.put([0,-.54,.1],.58,[0,.3,0])
      chi.put([-.12,-.42,-.24],.48,[0,-.5,.2])
      chi.focusAt([0,-.54,.1],.88)
    }
    const water=addGroup('water')
    if(water){
      [[.52,.22,.32],[-.56,-.18,.3],[.24,-.26,-.4]].forEach((p,i)=>water.put(p,.14,[0,i,0]))
      water.focusAt([.52,.22,.32],.95)
    }
  }
  // 6) 伸缩泡 / 食物泡 / 液泡：脂双层囊泡壳 + 质子泵/水通道/融合蛋白 + 腔内物质(酶/产物/多聚磷酸/氨基酸/水/离子)
  else if(partName==='伸缩泡'||partName==='食物泡'||partName==='液泡'){
    const lipid=addGroup('lipid')
    if(lipid){
      for(let i=0;i<22;i++){
        const phi=Math.acos(1-2*(i+.5)/22),theta=Math.PI*(1+Math.sqrt(5))*i
        const r=.95,x=r*Math.sin(phi)*Math.cos(theta),y=r*Math.cos(phi),z=r*Math.sin(phi)*Math.sin(theta)
        const o=lipid.put([x,y,z],.15,[0,0,0])
        o.lookAt(0,0,0);o.rotateX(-Math.PI/2)
      }
      lipid.focusAt([.88,.34,0],.92)
    }
    const pump=addGroup('pump')
    if(pump){
      [[.98,.12,0],[-.92,.28,.22],[0,.95,.18]].forEach((p,i)=>{
        const o=pump.put(p,.24,[0,0,0])
        o.lookAt(0,0,0);o.rotateX(-Math.PI/2)
        if(i===0)pump.focusAt(p,.84)
      })
    }
    const ch=addGroup('channel')
    if(ch){
      [[.42,.2,.84],[-.45,-.3,.78]].forEach((p,i)=>{
        const o=ch.put(p,.23,[0,0,0])
        o.lookAt(0,0,0);o.rotateX(Math.PI/2)
        if(i===0)ch.focusAt(p,.84)
      })
    }
    const fus=addGroup('fusion')
    if(fus){
      [[0,-.92,.24],[.58,-.74,.2]].forEach((p,i)=>{
        fus.put(p,.22,[.4,i,.3])
        if(i===0)fus.focusAt(p,.86)
      })
    }
    const enz=addGroup('enzyme')
    if(enz){
      [[-.18,.12,.1],[.28,-.14,-.08]].forEach((p,i)=>enz.put(p,.3,[i,.8,0]))
      enz.focusAt([-.18,.12,.1],.84)
    }
    const cargo=addGroup('cargo')
    if(cargo){
      [[.1,.34,.22],[-.34,-.22,.28]].forEach((p,i)=>cargo.put(p,.2,[0,i,0]))
      cargo.focusAt([.1,.34,.22],.9)
    }
    const poly=addGroup('polyP')
    if(poly){
      poly.put([0,.16,0],.42,[.2,.4,0])
      poly.focusAt([0,.16,0],.84)
    }
    const amino=addGroup('amino')
    if(amino){
      [[-.28,-.26,.16],[.32,.22,-.2]].forEach((p,i)=>amino.put(p,.22,[i,0,0]))
      amino.focusAt([-.28,-.26,.16],.9)
    }
    const water=addGroup('water')
    if(water){
      [[.36,-.3,.26],[-.38,.3,-.2],[0,0,.44]].forEach((p,i)=>water.put(p,.14,[0,i,0]))
      water.focusAt([.36,-.3,.26],.94)
    }
    const salt=addGroup('salt')
    if(salt){
      [[.05,.52,-.24],[-.48,-.02,.28]].forEach((p,i)=>salt.put(p,.16,[0,i,0]))
      salt.focusAt([.05,.52,-.24],.92)
    }
  }
  // 7) 伪足：分枝状肌动蛋白网络 + Arp2/3 + 肌球蛋白 + ATP + 脂膜前沿 + 水/离子
  else if(partName==='伪足'){
    const actin=addGroup('actin')
    if(actin){
      actin.put([-.2,.08,0],.58,[0,0,.25])
      actin.put([.22,.26,.18],.46,[.2,.3,.72])
      actin.put([.18,-.22,-.18],.46,[-.2,.2,-.58])
      actin.focusAt([-.2,.08,0],.84)
    }
    const arp=addGroup('arp')
    if(arp){
      arp.put([-.02,.04,.06],.26,[.3,.2,0])
      arp.put([.34,.1,-.08],.2,[.1,.6,.4])
      arp.focusAt([-.02,.04,.06],.88)
    }
    const myo=addGroup('myosin')
    if(myo){
      myo.put([-.34,-.28,.18],.28,[0,.3,.2])
      myo.put([.42,-.12,.22],.24,[.2,-.5,-.3])
      myo.focusAt([-.34,-.28,.18],.86)
    }
    const atp=addGroup('atp')
    if(atp){
      [[-.18,-.42,.26],[.52,.02,.28]].forEach((p,i)=>atp.put(p,.15,[0,i,0]))
      atp.focusAt([-.18,-.42,.26],.92)
    }
    const lipid=addGroup('lipid')
    if(lipid){
      for(let i=-3;i<=3;i++){
        const a=i*.26
        const o=lipid.put([.86*Math.cos(a),a*.55,.52*Math.sin(a)],.14,[0,0,0])
        o.lookAt(0,o.position.y,0);o.rotateX(-Math.PI/2)
      }
      lipid.focusAt([.86,0,0],.9)
    }
    const salt=addGroup('salt')
    if(salt){
      [[-.52,.42,.22],[.12,.54,-.18]].forEach((p,i)=>salt.put(p,.16,[0,i,0]))
      salt.focusAt([-.52,.42,.22],.92)
    }
    const water=addGroup('water')
    if(water){
      [[-.56,-.06,-.24],[.36,-.48,.22]].forEach((p,i)=>water.put(p,.15,[0,i,0]))
      water.focusAt([-.56,-.06,-.24],.92)
    }
  }
  // 8) 线粒体：嵴膜心磷脂双层 + 呼吸链复合体 + ATP合酶 + DNA/RNA/ATP/水/离子
  else if(partName==='线粒体'){
    const cardio=addGroup('cardio')
    if(cardio){
      for(let i=-4;i<=4;i++){
        const x=i*.22,y=.16*Math.sin(i*.9)
        cardio.put([x,y+.22,.16],.15,[0,0,0])
        cardio.put([x,y-.22,-.16],.15,[0,0,Math.PI])
      }
      cardio.focusAt([0,.22,.16],.9)
    }
    const resp=addGroup('resp')
    if(resp){
      [[-.52,.02,0],[0,.12,0],[.52,-.02,0]].forEach((p,i)=>resp.put(p,.28,[0,i*.6,0]))
      resp.focusAt([0,.12,0],.84)
    }
    const syn=addGroup('synthase')
    if(syn){
      [[.78,.28,.12],[-.78,.24,-.1]].forEach((p,i)=>syn.put(p,.26,[0,i,0]))
      syn.focusAt([.78,.28,.12],.85)
    }
    const dna=addGroup('dna')
    if(dna){
      dna.put([-.12,-.52,.18],.38,[.3,.2,0])
      dna.focusAt([-.12,-.52,.18],.86)
    }
    const rna=addGroup('rna')
    if(rna){
      rna.put([.36,-.52,-.12],.28,[.2,.6,.1])
      rna.focusAt([.36,-.52,-.12],.88)
    }
    const atp=addGroup('atp')
    if(atp){
      [[.68,.56,.16],[-.22,.56,.22]].forEach((p,i)=>atp.put(p,.16,[0,i,0]))
      atp.focusAt([.68,.56,.16],.92)
    }
    const water=addGroup('water')
    if(water){
      [[-.62,.52,-.22],[.24,.56,-.32]].forEach((p,i)=>water.put(p,.14,[0,i,0]))
      water.focusAt([-.62,.52,-.22],.92)
    }
    const salt=addGroup('salt')
    if(salt){
      [[.52,-.44,.32],[-.52,-.48,-.24]].forEach((p,i)=>salt.put(p,.16,[0,i,0]))
      salt.focusAt([.52,-.44,.32],.92)
    }
  }
  // 9) 眼点：中性脂滴阵列 + 类胡萝卜素色素链
  else if(partName==='眼点'){
    const tag=addGroup('tag')
    if(tag){
      for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++){
        tag.put([i*.34,j*.36,(i+j)%2?.18:-.18],.22,[0,.3*i,0])
      }
      tag.focusAt([0,0,0],.88)
    }
    const car=addGroup('carotene')
    if(car){
      for(let i=-1;i<=1;i++){
        car.put([i*.42,0,.38],.32,[.2,.1,.15*i])
        car.put([i*.36,.24,-.32],.28,[.2,.5,-.2*i])
      }
      car.focusAt([0,0,.38],.86)
    }
  }
  // 10) 蛋白核：RuBisCO 基质 + EPYC1 连接蛋白 + 类囊体半乳糖脂管 + 碳酸酐酶 CAH3 + 淀粉鞘 + 水
  else if(partName==='蛋白核'){
    const rub=addGroup('rubisco')
    if(rub){
      [[0,0,0],[-.32,.24,.18],[.34,-.18,.2],[.26,.28,-.22],[-.32,-.26,-.18]].forEach((p,i)=>rub.put(p,.24,[i,i*.5,0]))
      rub.focusAt([0,0,0],.84)
    }
    const link=addGroup('linker')
    if(link){
      link.put([0,.14,.1],.54,[0,0,.6])
      link.put([0,-.14,-.08],.5,[.4,.2,-.5])
      link.focusAt([0,.14,.1],.84)
    }
    const ca=addGroup('ca')
    if(ca){
      ca.put([.48,.02,.28],.24,[.2,.4,0])
      ca.focusAt([.48,.02,.28],.88)
    }
    const gal=addGroup('galacto')
    if(gal){
      for(let i=-2;i<=2;i++)gal.put([i*.34,0,.44],.16,[Math.PI/2,0,0])
      gal.focusAt([0,0,.44],.9)
    }
    const st=addGroup('starch')
    if(st){
      for(const s of [-1,1])st.put([0,s*.72,0],.52,[0,0,0])
      st.focusAt([0,.72,0],.82)
    }
    const water=addGroup('water')
    if(water){
      [[-.62,.34,.22],[.6,-.36,-.18]].forEach((p,i)=>water.put(p,.14,[0,i,0]))
      water.focusAt([-.62,.34,.22],.94)
    }
  }
  // 11) 口沟及其他结构：微管 + 肌动蛋白 + 动力蛋白 + 脂膜 + 糖蛋白 + ATP
  else{
    entries.forEach((entry,i)=>{
      const g=addGroup(entry.key)
      const a=i*tau/entries.length
      const r=entries.length>1?.56:0
      const p=[r*Math.cos(a),r*.62*Math.sin(a),.18*Math.cos(a*2)]
      g.put(p,.3,[.15,a*.4,0])
      if(i===0||entry.key==='tubulin'||entry.key==='actin')g.put([p[0]*.4,p[1]*.4,-.12],.26,[0,a+.5,0])
      g.focusAt(p,.85)
    })
  }

  return {group,items}
}