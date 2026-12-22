const $ = selector => document.querySelector(selector);
const markers = [...document.querySelectorAll('nav button')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const compact = matchMedia("(max-aspect-ratio:1/1)");
const clamp = x => Math.max(0, Math.min(1,x));
const mix = (a,b,t) => a+(b-a)*t;
function smooth(a,b,x) {
  const u = clamp((x-a)/(b-a));
  return u*u*(3-2*u);
}
const panels=[...document.querySelectorAll('article')], labels=[...document.querySelectorAll('[data-step]')];
const titles=[...document.querySelectorAll('.captions h2')];
const desk=$('.desk'),stage=$('.stage'),hero=$('.hero'),final=$('.final');
const models=$('.models'),roles=[...models.querySelectorAll('li')];
const canvas=stage.querySelector('canvas');
const ctx=canvas.getContext('2d');
const frames=new Map();
let desired=-1, drawn=-1, tier, maxGrowth;
// Coarse-to-fine delivery keeps all parts of the motion available on a cold cache.
const sources=new Map();
let controller;
async function streamMotion() {
  controller?.abort();
  controller=new AbortController();
  const {signal}=controller;
  sources.clear();
  if(reduced.matches)return;
  try {
    for(const stride of [8,4,2,1]){
      const response=await fetch(tier+'/motion-'+stride+'.bin',{signal});
      if(!response.ok)throw new Error('HTTP '+response.status);
      const data=await response.arrayBuffer();
      if(signal.aborted)return;
      const view=new DataView(data);
      for(let pos=0;pos<data.byteLength;){
        const id=view.getUint8(pos), bytes=view.getUint32(pos+1,true);
        pos+=5;
        if(pos+bytes>data.byteLength)throw new Error('Incomplete animation pack');
        sources.set(id,new Blob([data.slice(pos,pos+bytes)],{type:'image/webp'}));
        pos+=bytes;
      }
      if(desired>=0)letter(desired);
      if(navigator.connection?.saveData)break;
    }
  }catch(error){
    if(!signal.aborted){console.warn('Reduced motion detail:',error.message);schedule()}
  }
}
function setResolution(size) {
  const pixels=size*devicePixelRatio;
  const next=pixels>1440?'uhd':'hd';
  maxGrowth=Math.max(0,Math.min(.27,(next==='uhd'?2560:1440)/pixels-1));
  if(next===tier)return;
  tier=next;
  discardFrames();
  desired=drawn=-1;
  canvas.width=canvas.height=tier==='uhd'?2560:1440;
  ctx.imageSmoothingQuality='high';
  streamMotion();
}
function discardFrames(){
  for(const frame of frames.values())frame.img?.close();
  frames.clear();
}
function loadFrame(index) {
  const cached=frames.get(index);
  if(cached)return cached;
  const frame={ready:false};
  frames.set(index,frame);
  const file=index===0?fetch(tier+'/000.webp').then(r=>r.blob()):sources.get(index);
  Promise.resolve(file).then(blob=>createImageBitmap(blob)).then(img=>{
    if(frames.get(index)!==frame){img.close();return}
    frame.img=img;
    frame.ready=true;
    if(index===desired || drawn===-1 || Math.abs(index-desired)<Math.abs(drawn-desired))paint(index,frame);
  }).catch(error=>{
    if(frames.get(index)!==frame)return;
    frames.delete(index);
    console.warn('Frame unavailable',index,error.message);
    if(drawn<0)stage.classList.add('still');
  });
  return frame;
}
function paint(index,frame) {
  if(drawn===index)return;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(frame.img,0,0);
  stage.classList.remove('still');
  drawn=index;
}
function letter(value) {
  const id=Math.round(value);
  const direction=id===desired?(id===96?-1:1):Math.sign(id-desired);
  if(id===desired && drawn===id && frames.has(id) && frames.has(id+direction))return;
  desired=id;
  const stride=sources.has(1)?1:sources.has(2)?2:sources.has(4)?4:8;
  const nearest=sources.size ? Math.round(id/stride)*stride : 0;
  const current=loadFrame(nearest);
  if(current.ready && drawn!==nearest)paint(nearest,current);
  if(!reduced.matches && sources.size) {
    const ahead=tier==='uhd'?5:8;
    for(const key of frames.keys()){
      const offset=(key-nearest)*direction;
      if(offset< -3*stride || offset>ahead*stride || key%stride){frames.get(key).img?.close();frames.delete(key)}
    }
    for(let j=1;j<=ahead;j++){
      const k=nearest+direction*j*stride;
      if(k>=0 && k<=96)loadFrame(k);
    }
  }

}
const last=markers.length-1;
const stops=['Листайте вниз','К выводу','К рекомендациям','К инструкции','Сопоставить','Другой случай','Как работает Норма','К регистрации'];
let position=0,raf,lastTime=0;
let camera,geometry,width,height,shift,chapter=-1;
function measure() {
  const mobile=compact.matches;
  const w=innerWidth,h=innerHeight,top=$('header').offsetHeight;
  const gap=Math.min(hero.offsetTop,final.offsetTop)-top;
  const size=mobile?Math.min(w*1.12,gap*1.25):Math.min(w*.55,h*.93);
  setResolution(size);
  shift=mobile?0:-.23*w;
  Object.assign(stage.style,{width:size+'px',height:size+'px',left:(mobile?w*.5:w*.73)-size/2+'px',top:(mobile?top+gap*.51:h*.49)-size/2+'px'});
  width=desk.clientWidth;height=desk.clientHeight;
  const mode=mobile?'tall':'wide';
  camera=poses[mode];

  chapter=-1;
}
function switchChapter(i) {
  chapter=i;
  markers.forEach((m,k)=>k===i?m.setAttribute('aria-current','step'):m.removeAttribute('aria-current'));
  const inside=i>0 && i<last-1;
  models.inert=i!==last-1;
  $('main').classList.toggle('explaining',i===last-1);
  $('main').classList.toggle('inside',inside);
  hero.inert=i!==0;final.inert=i!==last;desk.inert=!inside;
  $('.next').textContent=i===last?'↑ В начало':stops[i]+' ↓';
  $('small').hidden=!inside;

  $('small').textContent=i===6?'Учебный случай 02':'Учебный случай 01';
  const scene=i<=1?1:i<=5?2:3;
  desk.dataset.scene=scene;

  labels.forEach(el=>{el.style.display=+el.dataset.step===scene?'flex':'none'});
  geometry=camera[[0,48,240,288][scene]].map(([a,,, ,b],k)=>{
    const w=Math.abs(a)*width,h=Math.abs(b)*height;
    // Rasterize text at the maximum camera magnification, then project down.
    const zoom=scene===2?(compact.matches?1.25:1.875):1;
    Object.assign(panels[k].style,{zoom,width:w+'px',height:h+'px'});
    return [w,h,zoom];
  });
}
function fly(frame) {
  const n=Math.floor(frame),u=frame-n;
  const current=camera[n],next=camera[Math.min(336,n+1)];
  panels.forEach((el,k)=>{
    const [w,h,zoom]=geometry[k];
    const [a,b,c,d,e,f,g,j,l]=current[k].map((v,i)=>mix(v,next[k][i],u));
    el.style.transform='scale('+(1/zoom)+') matrix3d('+[width*a/w,height*b/w,0,c/w,width*d/h,height*e/h,0,f/h,0,0,1,0,width*g,height*j,0,l].join(',')+')';
  });

}
function render(t){
  const i=Math.round(t);
  if(i!==chapter) switchChapter(i);
  const distance=Math.min(t,last-t),turn=smooth(0,.58,distance),edge=1-smooth(.05,.42,distance);
  hero.style.opacity=t<1?edge:0;final.style.opacity=t>last-1?edge:0;
  hero.style.translate=-turn*9+'vw 0';final.style.translate=-turn*9+'vw 0';
  stage.style.transform='translateX('+shift*turn+'px) scale('+(1+maxGrowth*turn)+')';
  stage.style.opacity=1-smooth(.48,.69,distance);
  $('.shadow').style.opacity=edge;
  if(distance<=.7) letter(96*clamp(distance/.65));
  const fade=1-smooth(.32,.5,Math.abs(t-i));
  const focus=smooth(.25,.78,distance);
  $('header').style.left=(6.2-(compact.matches?0:3.6)*focus)+'vw';
  $('.logo').style.transform='scale('+(1-.18*focus)+')';
  $('footer').style.opacity=fade;
  titles.forEach((el,k)=>el.style.opacity=i===k+1?fade:0);
  const deskDistance=Math.min(t,last-1-t);
  desk.style.opacity=smooth(.42,.71,t)*(1-smooth(6.18,6.62,t));
  const enter=smooth(6.36,6.92,t),exit=smooth(7.08,7.52,t);
  models.style.opacity=enter*(1-exit);
  models.style.translate=(1-enter-exit)*5+'vh';
  roles.forEach((role,k)=>{
    const progress=smooth(6.4+k*.105,6.78+k*.105,t);
    role.style.opacity=progress;
    role.style.transform='translateX('+(1-progress)*2+'vw)';
  });
  if(deskDistance>.29) {
    const viewing=t>=1.5 && t<5.5;
    const reveal=viewing?smooth(1.5,1.74,t)*(1-smooth(5.26,5.5,t)):fade;
    panels.forEach((el,k)=>{
      const highlight=smooth(1.8,2,t)*(1-smooth(4.25,5,t));
      const dim=highlight*smooth(.34,.92,Math.abs(t-(k+1)));
      el.style.opacity=1-dim*.84;
      el.style.setProperty('--content',reveal);
    });
    desk.style.setProperty('--kr',100*smooth(2.52,3,t)+'%');
    desk.style.setProperty('--rx',100*smooth(3.52,4,t)+'%');
    desk.style.setProperty('--link',smooth(4.36,4.98,t));
    desk.style.setProperty('--wipe',100*smooth(i-.27,i-.02,t)+'%');
    desk.style.setProperty('--arc',270*smooth(5.68,5.99,t)+'deg');
    const f=t<1?48*smooth(.34,1,t):t>6?336-48*smooth(.34,1,deskDistance):48*t;
    fly(f);
  }
}
function schedule(){
  if(!raf)raf=requestAnimationFrame(update);
}

const demoDialog=$('dialog');
let destination=0;
let velocity=0;
let touch=null;
let ignoreTapUntil=0;
const bounded=value=>Math.max(0,Math.min(last,value));
function go(to){
  destination=bounded(Math.round(to));
  schedule();
}
function update(now){
  raf=0;
  const dt=Math.min(1/30,Math.max(0,(now-lastTime)/1000));
  lastTime=now;
  const gap=destination-position;
  if(reduced.matches || Math.abs(gap)<.0005){
    position=destination;
    velocity=0;
  }else{
    // Critically damped motion: keep the velocity on release, brake on reversal.
    const dragging=touch?.moving;
    const frequency=dragging?42:11;
    const nearLetter=Math.min(position,last-position);
    const cruise=mix(.86,1.65,smooth(.58,.94,nearLetter));
    const speed=dragging?3:Math.max(cruise,Math.abs(gap)*.8);
    if(velocity*gap<0)velocity=0;
    const slope=velocity-frequency*gap;
    const decay=Math.exp(-frequency*dt);
    const movement=gap+(slope*dt-gap)*decay;
    const distance=Math.min(Math.abs(gap),speed*dt,Math.abs(movement));
    position+=Math.sign(gap)*distance;
    velocity=Math.sign(gap)*Math.min(speed,Math.abs((velocity-frequency*slope*dt)*decay));
  }
  render(position);
  if(position!==destination)schedule();
}

function beginTouch(event){
  ignoreTapUntil=0;
  if(event.pointerType==='mouse'||demoDialog.open||window.visualViewport?.scale>1)return;
  if(!event.isPrimary){cancelTouch();return}
  touch={id:event.pointerId,x:event.clientX,y:event.clientY,origin:position,from:Math.round(destination),moving:false};
}
function moveTouch(event){
  if(!touch||event.pointerId!==touch.id)return;
  const dy=touch.y-event.clientY;
  if(!touch.moving){
    if(Math.abs(dy)<5||Math.abs(dy)<Math.abs(touch.x-event.clientX))return;
    touch.moving=true;
  }
  if(reduced.matches)return;
  const travel=Math.max(180,Math.min(440,innerHeight*.48));
  destination=bounded(touch.origin+Math.max(-1,Math.min(1,dy/travel)));
  schedule();
}
function endTouch(event){
  if(!touch||event.pointerId!==touch.id)return;
  const {moving,from,y}=touch;
  touch=null;
  if(!moving)return;
  ignoreTapUntil=performance.now()+350;
  const dy=y-event.clientY;
  const threshold=Math.min(32,innerHeight*.05);
  if(Math.abs(dy)<threshold){go(from);return}
  const direction=Math.sign(dy);
  go(from+direction);
}
function cancelTouch(){
  if(touch?.moving)go(touch.from);
  touch=null;
}
addEventListener('pointerdown',beginTouch);
addEventListener('pointermove',moveTouch);
addEventListener('pointerup',endTouch);
addEventListener('pointercancel',cancelTouch);
addEventListener('click',event=>{
  if(event.detail && performance.now()<ignoreTapUntil){
    event.preventDefault();
    event.stopImmediatePropagation();
  }
},true);

// Treat a trackpad's decaying tail as part of the same gesture.
let lastWheel=-Infinity, wheelSum=0, wheelDirection=0, committed=false;
addEventListener('wheel',event=>{
  if(event.ctrlKey||event.metaKey||demoDialog.open||touch||!event.deltaY||Math.abs(event.deltaX)>Math.abs(event.deltaY))return;
  const now=performance.now();
  const amount=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);
  const direction=Math.sign(amount);
  if(now-lastWheel>145 || direction!==wheelDirection){
    wheelSum=0;
    committed=false;
  }
  wheelDirection=direction;
  lastWheel=now;
  if(committed)return;
  wheelSum+=amount;
  if(Math.abs(wheelSum)>=9){
    committed=true;
    go(destination+direction);
  }
},{passive:true});

addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey||demoDialog.open)return;
  if(event.key===' ' && event.target.closest('button,a'))return;
  const targets={ArrowDown:destination+1,PageDown:destination+1,ArrowUp:destination-1,PageUp:destination-1,
    Home:0,End:last,' ':destination+(event.shiftKey?-1:1)};
  if(!Object.hasOwn(targets,event.key))return;
  event.preventDefault();
  if(!event.repeat)go(targets[event.key]);
});
$('.logo').onclick=()=>go(0);
$('.next').onclick=()=>go((chapter+1)%markers.length);
document.querySelectorAll('[data-go]').forEach(btn=>btn.onclick=()=>go(+btn.dataset.go));
addEventListener('resize',()=>{measure();schedule()});
reduced.addEventListener('change',()=>{discardFrames();streamMotion();schedule()});
if(typeof poses==='undefined') throw new Error('Missing Blender camera data');
document.documentElement.classList.remove('static');
measure();schedule();

$('.register').addEventListener('click', () => demoDialog.showModal());
$('.close-dialog').addEventListener('click', () => demoDialog.close());
