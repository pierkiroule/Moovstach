import {createClip,createProject,LoopClock,evaluateScene,serializeProject,deserializeProject,transformPoint} from './core/index.js';

const $ = id => document.getElementById(id);
const canvas = $('scene'), ctx = canvas.getContext('2d');
const track = (channel,values,cycles=1) => ({channel,cycles,easing:'smooth',keys:values.map((value,i)=>({phase:i/values.length,value}))});
function demoProject(){
  return createProject([createClip({
    id:'head',name:'Tête',assetId:'head',transform:{x:320,y:155},
    tracks:[track('rotation',[-.12,.12]),track('y',[145,170])],
    children:[
      createClip({id:'eye-left',assetId:'eye',transform:{x:-35,y:-24},tracks:[track('x',[-39,-31],2)]}),
      createClip({id:'eye-right',assetId:'eye',transform:{x:35,y:-24},tracks:[track('x',[31,39],2)]}),
      createClip({id:'moustache',assetId:'moustache',transform:{x:0,y:30},
        tracks:[track('rotation',[-.32,.32],2)],
        children:[createClip({id:'tip',assetId:'tip',transform:{x:60,y:-3},tracks:[track('rotation',[-.3,.3],4)]})]})
    ]
  })]);
}
let project=demoProject(), clock=new LoopClock(project.durationMs);
clock.play(performance.now());

function shape(id){
  ctx.fillStyle='#252923';
  if(id==='head'){
    ctx.fillStyle='#e2c6a0';ctx.beginPath();ctx.ellipse(0,0,85,110,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#9f7959';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(-8,12);ctx.lineTo(9,12);ctx.stroke();
  } else if(id==='eye'){
    ctx.fillStyle='#fff9e9';ctx.beginPath();ctx.ellipse(0,0,17,11,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#252923';ctx.beginPath();ctx.arc(0,0,6,0,Math.PI*2);ctx.fill();
  } else if(id==='moustache'){
    ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-22,-25,-49,12,-65,-10);ctx.bezierCurveTo(-63,22,-24,24,0,8);ctx.bezierCurveTo(24,24,63,22,65,-10);ctx.bezierCurveTo(49,12,22,-25,0,0);ctx.fill();
  } else if(id==='tip'){
    ctx.beginPath();ctx.moveTo(-5,5);ctx.quadraticCurveTo(26,3,20,-16);ctx.quadraticCurveTo(38,12,0,14);ctx.fill();
  }
}
function draw(now){
  const phase=clock.phase(now), frames=evaluateScene(project.roots,phase);
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
  for(const f of frames){
    ctx.setTransform(...f.world);shape(f.clip.assetId);
  }
  ctx.setTransform(1,0,0,1,0,0);
  for(const f of frames){
    const p=transformPoint(f.world,f.clip.pivot);
    ctx.fillStyle='#a44b32';ctx.beginPath();ctx.arc(p.x,p.y,4,0,Math.PI*2);ctx.fill();
  }
  $('seek').value=phase;$('phase').value=Math.floor(phase*100)+' %';
  requestAnimationFrame(draw);
}
function refresh(){
  $('duration').value=project.durationMs/1000;
  $('play').textContent=clock.playing?'Pause':'Lecture';
  const f=evaluateScene(project.roots,0).find(f=>f.id==='moustache');
  $('pivot').disabled=!f;$('pivot').value=f?.clip.pivot.x??0;
  $('json').value=serializeProject(project);
}
$('play').onclick=()=>{const now=performance.now();clock.playing?clock.pause(now):clock.play(now);$('play').textContent=clock.playing?'Pause':'Lecture';};
$('seek').oninput=e=>{clock.seek(Number(e.target.value),performance.now());};
$('duration').onchange=e=>{
  const seconds=Number(e.target.value);
  if(!Number.isFinite(seconds)||seconds<1||seconds>60){e.target.value=project.durationMs/1000;return;}
  clock.setDuration(seconds*1000,performance.now());project.durationMs=seconds*1000;
};
$('pivot').oninput=e=>{
  const f=evaluateScene(project.roots,clock.phase(performance.now())).find(f=>f.id==='moustache');
  if(f)f.clip.pivot.x=Number(e.target.value);
};
$('snapshot').onclick=()=>{$('json').value=serializeProject(project);$('message').textContent='JSON actualisé.';};
$('restore').onclick=()=>{
  try{
    const next=deserializeProject($('json').value);
    project=next;clock.setDuration(project.durationMs,performance.now());refresh();
    $('message').textContent='Projet chargé. Seuls les motifs de démonstration sont dessinés.';
  }catch(e){$('message').textContent='JSON refusé : '+e.message;}
};
$('reset').onclick=()=>{project=demoProject();clock.setDuration(project.durationMs,performance.now());clock.seek(0,performance.now());refresh();$('message').textContent='';};
refresh();requestAnimationFrame(draw);
