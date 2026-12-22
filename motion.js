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
const sheetURL=i=>'sheets/n'+i+'.webp';
const sheets=new Map(),ctx=stage.querySelector('canvas').getContext('2d');
let desired=-1,drawn=-1;
function loadSheet(i) {
  if(sheets.has(i)) return sheets.get(i);
  const img=new Image();
  img.src=sheetURL(i);
  const entry={img,ready:false};
  entry.decoded=img.decode().then(()=>{entry.ready=true}).catch(()=>{
    stage.classList.add('still');
  });
  sheets.set(i,entry);
  return entry;
}
function letter(frame){
  const id=Math.round(frame);
  const index=Math.floor(id/8);
  const direction=Math.sign(id-desired);
  desired=id;
  if(drawn===id)return;
  const sheet=loadSheet(index);
  if(!reduced.matches && direction){
    for(const k of [index+direction,index+2*direction,index-direction]) if(k>=0&&k<=12)loadSheet(k);
    for(const k of sheets.keys()) if(Math.abs(k-index)>3)sheets.delete(k);
  }
  function draw(){
    if(id!==desired||!sheet.ready)return;
    ctx.clearRect(0,0,960,960);
    ctx.drawImage(sheet.img,(id%4)*600,Math.floor(id%8/4)*600,600,600,0,0,960,960);
    drawn=id;
  }
  if(sheet.ready)draw();else return sheet.decoded.then(draw);
}
const last=markers.length-1;
const stops=['Листайте вниз','К выводу','К рекомендациям','К инструкции','Сопоставить','Другой случай','К регистрации'];
let position=0,range,raf,animation,lastTime=0,entrance=performance.now();
let camera,geometry,width,height,shift,chapter=-1;
function measure() {
  const mobile=compact.matches;
  const w=innerWidth,h=innerHeight,top=$('header').offsetHeight;
  const gap=Math.min(hero.offsetTop,final.offsetTop)-top;
  const size=mobile?Math.min(w*1.12,gap*1.25):Math.min(w*.55,h*.93);
  shift=mobile?0:-.23*w;
  Object.assign(stage.style,{width:size+'px',height:size+'px',left:(mobile?w*.5:w*.73)-size/2+'px',top:(mobile?top+gap*.51:h*.49)-size/2+'px'});
  range=document.documentElement.scrollHeight-h;
  width=desk.clientWidth;height=desk.clientHeight;
  const mode=mobile?'tall':'wide';
  camera=poses[mode];

  chapter=-1;
}
function switchChapter(i) {
  chapter=i;
  markers.forEach((m,k)=>k===i?m.setAttribute('aria-current','step'):m.removeAttribute('aria-current'));
  const inside=i>0 && i<last;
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
    Object.assign(panels[k].style,{width:w+'px',height:h+'px'});
    return [w,h];
  });
}
function fly(frame) {
  const n=Math.floor(frame),u=frame-n;
  const current=camera[n],next=camera[Math.min(336,n+1)];
  panels.forEach((el,k)=>{
    const [w,h]=geometry[k];
    const [a,b,c,d,e,f,g,j,l]=current[k].map((v,i)=>mix(v,next[k][i],u));
    el.style.transform='matrix3d('+[width*a/w,height*b/w,0,c/w,width*d/h,height*e/h,0,f/h,0,0,1,0,width*g,height*j,0,l].join(',')+')';
  });

}
function render(t){
  const i=Math.round(t);
  if(i!==chapter) switchChapter(i);
  const distance=Math.min(t,last-t),turn=smooth(0,.58,distance),edge=1-smooth(.05,.42,distance);
  hero.style.opacity=t<1?edge:0;final.style.opacity=t>last-1?edge:0;
  hero.style.translate=-turn*9+'vw 0';final.style.translate=-turn*9+'vw 0';
  stage.style.transform='translateX('+shift*turn+'px) scale('+(1+.27*turn)+')';
  stage.style.opacity=1-smooth(.48,.69,distance);
  $('.shadow').style.opacity=edge;
  const jobs=[];
  if(entrance===null && distance<=.7) jobs.push(letter(96*clamp(distance/.65)));
  const fade=1-smooth(.32,.5,Math.abs(t-i));
  const focus=smooth(.25,.78,distance);
  $('header').style.left=(6.2-(compact.matches?0:3.6)*focus)+'vw';
  $('.logo').style.transform='scale('+(1-.18*focus)+')';
  $('footer').style.opacity=fade;
  titles.forEach((el,k)=>el.style.opacity=i===k+1?fade:0);
  desk.style.opacity=smooth(.42,.71,distance);
  if(distance>.29) {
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
    const f=t<1?48*smooth(.34,1,t):t>6?336-48*smooth(.34,1,last-t):48*t;
    fly(f);
  }
  return Promise.all(jobs);
}
function schedule(){if(!raf) raf=requestAnimationFrame(update)}
function update(now) {
  raf=0;
  if(animation){
    const u=clamp((now-animation.start)/animation.duration);
    scrollTo(0,range*mix(animation.from,animation.to,smooth(0,1,u))/last);
    if(u===1) animation=null;
  }
  const target=last*clamp(scrollY/range);
  const dt=Math.min(40,now-lastTime);
  lastTime=now;
  if(target || animation || reduced.matches) entrance=null;
  const delta=target-position;
  const limit=dt*.0008;
  position=reduced.matches?Math.round(target):position+Math.sign(delta)*Math.min(limit,Math.abs(delta)*(1-Math.exp(-dt/116)));
  if(Math.abs(target-position)<.00025) position=target;
  render(position);
  if(entrance!==null) {
    const u=smooth(0,1330,now-entrance);
    letter(33*(1-u));
    if(u<1)schedule();else entrance=null;
  }
  if(animation || (!reduced.matches && position!==target))schedule();
}
function go(to) {
  const from=last*scrollY/range;
  if(reduced.matches)scrollTo(0,range*to/last);
  else animation={from,to,start:performance.now(),duration:Math.min(4900,1800*Math.abs(to-from)+150)};
  schedule();
}
$('.logo').onclick=()=>go(0);
$('.next').onclick=()=>go((chapter+1)%markers.length);
document.querySelectorAll('[data-go]').forEach(btn=>btn.onclick=()=>go(+btn.dataset.go));
for(const name of ['wheel','touchstart','keydown','pointerdown'])addEventListener(name,()=>animation=null,{passive:true});
addEventListener('scroll',schedule,{passive:true});
// Settle only after the gesture, never while the finger is on the page.
addEventListener('scrollend',()=>{
  if(animation || reduced.matches) return;
  const t=last*scrollY/range;
  const stop=Math.round(t);
  if(Math.abs(t-stop)>.13) go(stop);
});
addEventListener('resize',()=>{measure();schedule()});
reduced.addEventListener('change',schedule);
if(typeof poses==='undefined') throw new Error('Missing Blender camera data');
document.documentElement.classList.remove('static');
measure();schedule();

const demoDialog = $('dialog');
$('.register').addEventListener('click', () => demoDialog.showModal());
$('.close-dialog').addEventListener('click', () => demoDialog.close());
