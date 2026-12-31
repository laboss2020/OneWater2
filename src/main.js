import './style.css'
import * as T from 'three'
import {createIcons,LayoutGrid,Fullscreen,CircleHelp,Tags,Scan,Play,Pause,Droplet,Microscope,Orbit,Atom} from 'lucide'
import {species} from './life.js'
import {organism,drop,structureAssembly,animate} from './models.js'
import {composition} from './composition.js'
import {section} from './section.js'

const $=s=>document.querySelector(s), el=id=>document.getElementById(id)
const icons=()=>createIcons({icons:{LayoutGrid,Fullscreen,CircleHelp,Tags,Scan,Play,Pause,Droplet,Microscope,Orbit,Atom}})
const icon=name=>`<i data-lucide="${name}"></i>`
for(const [key,name] of Object.entries({help:'circle-help',full:'fullscreen',labels:'tags',reset:'scan',play:'play'}))el(key).innerHTML=icon(name)
const canvas=el('scene'),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,100)
camera.position.z=30
const models=species.map((s,i)=>organism(i)),other=species.map((s,i)=>organism(i))
const droplet=drop()
const assemblyRoot=new T.Group()
const assemblyCache=new Map()
let components=[],selected=0,curAssembly=null
let cutaway
const curFocusPos=new T.Vector3()
function getAssembly(speciesName,partName,entries){
  const cacheKey=`${speciesName}::${partName}`
  if(!assemblyCache.has(cacheKey)){
    assemblyCache.set(cacheKey,structureAssembly(speciesName,partName,entries))
  }
  return assemblyCache.get(cacheKey)
}
function chooseComponent(index){
  selected=clamp(index,0,Math.max(0,components.length-1))
  lastStage=-1
}
function choosePart(index){
  focus=index
  const s=species[id],partName=s.parts[index][0]
  el('part').replaceChildren(...s.parts.map(([name],i)=>new Option(`${s.name} · ${name}`,i,false,i===index)))
  components=composition(s.name,partName)
  if(cutaway){
    scene.remove(cutaway.mesh)
    cutaway.mesh.geometry.dispose()
    cutaway.mesh.material.dispose()
  }
  cutaway=section(partName,s.name)
  scene.add(cutaway.mesh)
  curAssembly=getAssembly(s.name,partName,components)
  assemblyRoot.clear()
  assemblyRoot.add(curAssembly.group)
  el('groups').replaceChildren()
  components.forEach((entry,i)=>{
    const b=document.createElement('button');b.textContent=entry.name
    b.onclick=()=>{chooseComponent(i);zoomTo(5)}
    el('groups').append(b)
  })
  chooseComponent(0)
  if(curAssembly.items[0])curFocusPos.copy(curAssembly.items[0].focusPos)
}
el('part').onchange=e=>choosePart(Number(e.target.value))
el('overview').onclick=()=>zoomTo(4)
el('cut').onclick=()=>zoomTo(3)
el('chem').onclick=()=>zoomTo(4)
let id=0,focus=0,z=1,target=1,t=0,progress=.31,speed=1,playing=false,marks=true
let rx=0,ry=0,w,h,cx,cy,unit,mobile,lastStage=-1
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),ease=x=>clamp(x)**2*(3-2*clamp(x))
renderer.setSize(160,120,false);camera.top=.91;camera.bottom=-.91;camera.left=-1.21;camera.right=1.21;camera.updateProjectionMatrix()
models.forEach((model,i)=>{
  scene.add(model);model.rotation.z=.55;renderer.render(scene,camera)
  el('list').insertAdjacentHTML('beforeend',`<button><img alt="" src="${canvas.toDataURL()}"><div>${species[i].name}<small>${species[i].latin}</small></div></button>`)
  scene.remove(model);el('list').lastChild.onclick=()=>select(i)
})
for(const obj of [...models,...other,droplet,assemblyRoot]){scene.add(obj);obj.visible=false}
const nav=['水滴','生物','结构','剖面','分子']
nav.forEach((name,i)=>{
  $('nav').insertAdjacentHTML('beforeend',`<button>${icon(['droplet','microscope','orbit','scan','atom'][i])}${name}</button>`)
  $('nav').lastChild.onclick=()=>zoomTo(i)
})
const stages=['新生','摄食','生长','分裂','繁殖']
stages.forEach((_,i)=>{
  const b=document.createElement('button');b.onclick=()=>{pause();progress=i*.25};el('stages').append(b)
})
function select(i){
  const destination=target>=2.5?target:1
  id=i;choosePart(0);progress=.31;lastStage=-1;rx=ry=0;zoomTo(destination);pause()
  Array.from(el('list').children).forEach((b,j)=>b.classList.toggle('active',i===j))
  Array.from(el('stages').children).forEach((b,j)=>b.textContent=j===1&&[1,3].includes(i)?'趋光':j===3&&i===4?'出芽':stages[j])
  el('pins').replaceChildren();el('lines').replaceChildren()
  species[i].parts.forEach(([name,info],j)=>{
    const b=document.createElement('button');b.textContent=name
    b.onclick=()=>{choosePart(j);$('article').hidden=false;$('article h2').textContent=name;$('article p').textContent=info}
    el('pins').append(b);el('lines').insertAdjacentHTML('beforeend','<polyline/><circle r="4"/>')
  })
}
function zoomTo(value){target=clamp(value,0,5);el('zoom').value=target;$('article').hidden=true}
el('zoom').oninput=e=>zoomTo(+e.target.value)
el('plus').onclick=()=>zoomTo(target+.2);el('minus').onclick=()=>zoomTo(target-.2)
el('reset').onclick=()=>{rx=ry=0;choosePart(0);zoomTo(1)}
el('labels').onclick=()=>{marks=!marks;el('labels').classList.toggle('active',marks);$('article').hidden=true}
el('help').onclick=()=>$('dialog').showModal()
el('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
el('close').onclick=()=>$('article').hidden=true;el('inside').onclick=()=>zoomTo(2)
function pause(){playing=false;el('play').innerHTML=icon('play');el('play').title='播放生命周期';icons()}
el('play').onclick=()=>{
  if(playing)return pause()
  if(progress>=1)progress=0
  playing=true;zoomTo(1);el('play').innerHTML=icon('pause');el('play').title='暂停生命周期';icons()
}
el('speed').onclick=()=>{speed=speed===4?.5:speed*2;el('speed').textContent=speed+'×'}
el('time').oninput=e=>{pause();progress=e.target.value/1000}
window.addEventListener('wheel',e=>{if(!e.target.closest('dialog,aside,article,#catalog')){e.preventDefault();zoomTo(target-e.deltaY*(e.deltaMode?.035:.0014))}},{passive:false})
const touches=new Map(),distance=()=>{const [a,b]=touches.values();return Math.hypot(a.x-b.x,a.y-b.y)}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,e)}
canvas.onpointermove=e=>{
  const prev=touches.get(e.pointerId);if(!prev)return
  if(touches.size===1){rx+=(e.y-prev.y)*.009;ry+=(e.x-prev.x)*.009;touches.set(e.pointerId,e)}
  else{const old=distance();touches.set(e.pointerId,e);zoomTo(target+(distance()-old)*.006)}
}
canvas.onlostpointercapture=e=>touches.delete(e.pointerId)
function resize(){
  w=innerWidth;h=innerHeight;mobile=w<800;cx=mobile?w/2:w*.55;cy=mobile?h*.48:h*.464
  unit=mobile?Math.min(w*.4,h*.235):Math.min((w-315)*.365,(h-190)*.51)
  unit=Math.max(unit,90)
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.setSize(w,h,false)
  Object.assign(camera,{left:-cx/unit,right:(w-cx)/unit,top:cy/unit,bottom:(cy-h)/unit});camera.updateProjectionMatrix()
  const water=el('water'),ctx=water.getContext('2d');water.width=w;water.height=h
  for(let i=0;i<w*h/1200;i++){
    const x=Math.random()*w,y=Math.random()*h,r=Math.random()**6*3+.45
    ctx.fillStyle=`rgba(120,222,255,${.07+Math.random()*.41})`;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill()
  }
  for(let i=0;i<110;i++){
    const x=Math.random()*w,y=Math.random()*h,r=3+Math.random()**3*50
    const gr=ctx.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'#59e2ff15');gr.addColorStop(.65,'#59e2ff24');gr.addColorStop(1,'#49d4ff00');ctx.fillStyle=gr;ctx.fillRect(x-r,y-r,2*r,2*r)
  }
}
window.onresize=resize;resize();select(0)
function fade(obj,alpha){
  obj.visible=alpha>.001
  if(obj.visible)obj.traverse(o=>{if(o.material)o.material.uniforms.fade.value=alpha})
}
const v=new T.Vector3()
function annotations(obj,visible){
  el('pins').hidden=!visible;el('lines').style.display=visible?'':'none';if(!visible)return
  const items=obj.userData.parts.map((part,i)=>{
    part.getWorldPosition(v);return {i,x:cx+v.x*unit,y:cy-v.y*unit}
  })
  for(const left of [true,false]){
    const order=left?[2,0,3]:[1,4]
    const group=order.map(i=>items[i])
    group.forEach(({i,x,y},j)=>{
      const b=el('pins').children[i],line=el('lines').children[2*i],dot=line.nextElementSibling
      const sign=left?-1:1
      const bx=clamp(cx+sign*unit*(left?[.63,.93,1.04][j]:[.87,.96][j]),mobile?42:271,w-(mobile?42:122))
      const by=cy+unit*(left?[-.55,-.18,.37][j]:[-.6,.43][j])
      b.style.left=bx+'px';b.style.top=by+'px';b.classList.toggle('selected',!$('article').hidden&&i===focus)
      line.setAttribute('points',`${x},${y} ${bx-sign*42},${by} ${bx},${by}`);dot.setAttribute('cx',x);dot.setAttribute('cy',y)
    })
  }
}
function ui(){
  const s=species[id],stage=Math.round(progress*4),level=Math.round(z)
  const key=[id,stage,level,focus,selected].join();if(key!==lastStage){
    lastStage=key
    Array.from($('nav').children).forEach((b,i)=>b.classList.toggle('active',i===Math.min(level,4)))
    Array.from(el('stages').children).forEach((b,i)=>b.classList.toggle('current',i===stage))
    const entry=components[selected],molecular=level>=3
    const partName=s.parts[focus][0]
    $('strong').textContent=['水滴',s.name,partName,cutaway.title,`${partName} · 分子结构`,entry.name][level]
    $('em').textContent=['Water droplet',s.latin,s.name,'精细剖面','分子总览',partName][level]
    el('status').textContent=['一滴淡水中的微小生命',s.steps[stage],s.parts[focus][1],cutaway.caption,`选择下方分子，观察它在${partName}中的位置。`,entry.description][level]
    el('catalog').hidden=!molecular
    el('scale').hidden=molecular
    el('groups').hidden=level===3
    el('hint').textContent=level===3?'粗粒化模型 · 拖动旋转，继续放大查看分子':'点击分子放大定位 · 拖动旋转三维结构'
    $('footer').classList.toggle('detail',level!==1)
    $('footer').classList.toggle('molecular',molecular)
    el('overview').classList.toggle('active',level===4)
    Array.from(el('groups').children).forEach((b,i)=>b.classList.toggle('active',level===5&&i===selected))
  }
  el('time').value=progress*1000;el('time').style.setProperty('--progress',progress*100+'%');el('zoom').style.setProperty('--progress',z*20+'%')
  if(level>=3)return
  const sizes=[3000,s.size,s.size*.2,.025,.002,.002],k=Math.min(3,Math.floor(z))
  const length=sizes[k]*(sizes[k+1]/sizes[k])**(z-k)*40/unit
  el('scale').firstChild.textContent=length>=1000?(length/1000).toPrecision(2)+' mm':length>=1?+length.toPrecision(2)+' μm':+(length*1000).toPrecision(2)+' nm'
}
let then=performance.now()
function frame(now){
  const dt=Math.min(.06,(now-then)/1000);then=now;t+=dt;animate(t)
  z+=clamp((target-z)*(1-Math.exp(-dt*9)),-dt*4,dt*4)
  if(Math.abs(target-z)<.0001)z=target
  if(playing)progress=(progress+dt*speed/36)%1
  scene.children.forEach(o=>o.visible=false)
  const a=models[id],b=other[id],split=ease((progress-.62)/.36),bud=id===4,vertical=id===1
  const close=ease(z-1)
  // 生物体在 z=2.05->2.68 之间完全淡出，避免大球遮挡 z=3 的分子结构
  const orgAlpha=ease((z-.12)/.72)*(1-ease((z-2.02)/.66))
  const size=(.72+.28*ease(progress/.67))*(1-.33*split*(1-close))*Math.pow(2.9,Math.min(z-1,0))*Math.pow(3.6,Math.max(0,Math.min(z-1,1.65)))
  const angle=(id===1?.33:.51)+.038*Math.sin(t*.52)
  for(const obj of [a,b]){
    const second=obj===b
    fade(obj,orgAlpha*(second?ease(split*6)*(1-close):1));if(!obj.visible)continue
    obj.userData.update(t,progress);obj.rotation.set(rx+.09*Math.sin(t*.6),ry+.12*Math.sin(t*.4),angle,'YXZ')
    obj.scale.setScalar(size*(second&&bud?.1+.69*split:1));obj.position.set(id===1?-.18:0,.028*Math.sin(t*.85),0)
    const separation=(second?1:-1)*split*(1-close)*(vertical?.32:.69)
    obj.position.add(new T.Vector3(vertical?0:separation,vertical?separation:0,0).applyQuaternion(obj.quaternion))
    if(close){
      const part=obj.userData.parts[focus];obj.position.sub(v.copy(part.position).multiplyScalar(size*close).applyQuaternion(obj.quaternion))
      const surface=part.children.length===0
      obj.children.forEach(child=>{
        const highlight=child===part||(surface&&(child.isLineSegments||child.renderOrder>=2))
        if(!highlight)child.traverse(o=>{if(o.material)o.material.uniforms.fade.value*=1-close*.94})
      })
    }
  }
  // 水滴层：z=0 时为主角，随放大平滑扩张包住生物并淡出
  fade(droplet,1-ease((z-.12)/.76))
  if(droplet.visible){
    droplet.rotation.set(rx,ry+.2*Math.sin(t*.5),0)
    droplet.position.set(0,0,0)
    droplet.scale.setScalar(Math.pow(3,z))
  }
  // 结构 → 局部剖面 → 分子总览。两端保留一段重叠视野。
  const enter=ease((z-2.02)/.66),exit=ease((z-3.14)/.74)
  const spin=ry+.22*Math.sin(t*.48)
  const baseY=mobile?.2:.1
  const {mesh,tilt}=cutaway
  fade(mesh,enter*(1-exit))
  if(mesh.visible){
    mesh.material.uniforms.pixels.value=unit*renderer.getPixelRatio()
    mesh.rotation.set(rx+tilt*(1-exit),spin,-.16*(1-exit),'YXZ')
    mesh.scale.setScalar((mobile?.76:.94)*Math.pow(2.3,z-3))
    mesh.position.set(0,baseY*enter,0)
  }
  const asmAlpha=exit
  fade(assemblyRoot,asmAlpha)
  if(assemblyRoot.visible&&curAssembly){
    const molFocus=ease(z-4)
    const baseScale=(mobile?.68:.84)*Math.pow(2.15,Math.min(0,z-4))*Math.pow(2.4,molFocus)
    assemblyRoot.rotation.set(rx,spin,0)
    assemblyRoot.scale.setScalar(baseScale)
    const selItem=curAssembly.items[selected]
    if(selItem){
      curFocusPos.lerp(selItem.focusPos,1-Math.exp(-dt*8))
    }
    const offset=v.copy(curFocusPos).multiplyScalar(baseScale*molFocus).applyQuaternion(assemblyRoot.quaternion)
    assemblyRoot.position.set(-offset.x,baseY*(1-molFocus)-offset.y,-offset.z)
    curAssembly.items.forEach((item,i)=>{
      const isSelected=i===selected
      const fadeFactor=molFocus>0.01?(isSelected?1:1-molFocus*.88):1
      item.node.traverse(o=>{
        if(o.material&&o.material.uniforms?.fade){
          o.material.uniforms.fade.value=asmAlpha*fadeFactor
        }
      })
    })
  }
  renderer.render(scene,camera);annotations(a,marks&&z>.65&&z<1.35);ui();requestAnimationFrame(frame)
}
requestAnimationFrame(frame)