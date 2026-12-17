(()=>{
const $=id=>document.getElementById(id),canvas=$('game'),ctx=canvas.getContext('2d'),W=800,H=500;
let level=1,running=false,ended=false,last=0,elapsed=0,score=0,keys={},car={x:400,y:405,w:34,h:58},speed=0,timer=0,headlights=true,cameraMode="cockpit",roadOffset=0,hazards=[],markers=[],particles=[],shake=0;
const maps={
1:{time:0,spawn:400,hazards:[[270,265,'barrier'],[520,165,'tire'],[355,65,'crate']],markers:[[400,315],[170,115],[630,35]],speed:165},
2:{time:65,spawn:400,hazards:[[250,330,'barrier'],[545,245,'tire'],[370,145,'crate'],[610,35,'barrier'],[170,5,'tire']],markers:[[400,390],[150,270],[650,155],[400,35]],speed:205}
};
function reset(n=1){level=n;const m=maps[n];car={x:m.spawn,y:405,w:34,h:58};speed=0;timer=m.time;elapsed=0;roadOffset=0;shake=0;particles=[];hazards=m.hazards.map(([x,y,type])=>({x,y,type,hit:false,phase:Math.random()*6}));markers=m.markers.map(([x,y])=>({x,y,got:false}));running=true;ended=false;last=performance.now();$('overlay').classList.add('hidden');$('level').innerHTML=String(n).padStart(2,'0')+' <em>/ 02</em>';$('status').textContent=n===1?'Training tunnel: learn the headlight beam and avoid the hidden obstacles.':'Night run: shifting tunnel walls, denser hazards, and a 65-second countdown.';updateHud();requestAnimationFrame(loop)}
function updateHud(){$('score').textContent=String(score).padStart(4,'0');$('speed').innerHTML=Math.round(speed/2.2)+' <em>KM/H</em>';$('time').textContent=level===1?'∞':Math.ceil(timer)+'s'}
function show(title,msg,button,action){$('modalTitle').textContent=title;$('modalText').textContent=msg;$('modalButton').textContent=button;$('modalButton').onclick=action;$('overlay').classList.remove('hidden')}
function finish(win,msg){running=false;ended=true;show(win?'RUN COMPLETE':'CRASHED',msg,win?'CONTINUE':'TRY AGAIN',()=>{if(win&&level===1)reset(2);else{score=0;reset(1)}})}
function move(dt){let steer=0;if(keys.a||keys.arrowleft)steer--;if(keys.d||keys.arrowright)steer++;car.x+=steer*300*dt;car.x=Math.max(115,Math.min(685,car.x))}
function update(dt){
 move(dt); // Apply A/D and Left/Right steering every animation frame.
 elapsed+=dt;const target=maps[level].speed;speed+=(target-speed)*Math.min(1,dt*1.8);
 if(level===2){timer-=dt;if(timer<=0){timer=0;updateHud();finish(false,'The countdown expired before you reached the tunnel exit.');return}}
 roadOffset=(roadOffset+speed*dt)%1000;
 // Level 2 tunnel walls shift side-to-side to change the safe lane.
 if(level===2){const shift=Math.sin(elapsed*1.05)*34;car.x=Math.max(115+Math.max(0,shift),Math.min(685+Math.min(0,shift),car.x));}
 for(const h of hazards){h.y+=speed*dt*(level===2?1.08:1);if(level===2&&h.type==='barrier')h.x+=Math.sin(elapsed*2+h.phase)*.55;if(!h.hit&&h.y>car.y-25&&h.y<car.y+35&&Math.abs(h.x-car.x)<(h.type==='barrier'?55:34)){h.hit=true;shake=.35;finish(false,'You hit a hazard hidden in the darkness. Try using your headlights and steering earlier.');return}if(h.y>H+40)h.y=-60}
 for(const m of markers){m.y+=speed*dt;if(!m.got&&Math.abs(m.y-car.y)<24&&Math.abs(m.x-car.x)<32){m.got=true;score+=250;for(let i=0;i<12;i++)particles.push({x:m.x,y:m.y,vx:(Math.random()-.5)*130,vy:(Math.random()-.5)*130,life:.65})}if(m.y>H+20)m.y=-70}
 particles=particles.filter(p=>p.life>0);for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt}
 if(hazards.every(h=>h.y>H+30||h.hit)&&markers.every(m=>m.got||m.y>H+30)){/* keep loop going to finish line */}
 if(elapsed>(level===1?36:50))finish(true,level===1?'Training complete. You learned to read the tunnel with your headlights. Level 2 unlocks a shifting route and a countdown.':'You navigated the dark tunnel and reached the exit. Excellent driving.');
 if(shake>0)shake=Math.max(0,shake-dt);updateHud()
}
function drawRoad(){
 const shift=(level===2?Math.sin(elapsed*.9)*25:0)+(400-car.x)*.20;
 const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#05090d');sky.addColorStop(.55,'#0b1117');sky.addColorStop(1,'#151a1e');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 // Concrete tunnel shell, receding toward a vanishing point.
 ctx.fillStyle='#111920';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(260+shift,0);ctx.lineTo(340+shift,500);ctx.lineTo(0,500);ctx.closePath();ctx.fill();
 ctx.fillStyle='#111920';ctx.beginPath();ctx.moveTo(800,0);ctx.lineTo(540+shift,0);ctx.lineTo(460+shift,500);ctx.lineTo(800,500);ctx.closePath();ctx.fill();
 // Repeating structural ribs and overhead sodium fixtures.
 for(let i=0;i<9;i++){
  const z=((i*90+roadOffset*.72)%810)/810, y=25+z*490, spread=105+z*250, top=210+z*130;
  ctx.strokeStyle=`rgba(112,126,134,${.10+z*.2})`;ctx.lineWidth=1+z*5;
  ctx.beginPath();ctx.moveTo(400-spread+shift,y);ctx.quadraticCurveTo(400,top-45,400+spread+shift,y);ctx.stroke();
  if(i%2===0){ctx.fillStyle=`rgba(238,184,105,${.04+z*.12})`;ctx.fillRect(400-spread+shift-12,y-3,24,5);ctx.fillRect(400+spread+shift-12,y-3,24,5)}
 }
 // Road surface with subtle worn texture.
 const road=ctx.createLinearGradient(0,0,0,H);road.addColorStop(0,'#171d21');road.addColorStop(1,'#303438');
 ctx.fillStyle=road;ctx.beginPath();ctx.moveTo(260+shift,0);ctx.lineTo(540+shift,0);ctx.lineTo(690,500);ctx.lineTo(110,500);ctx.closePath();ctx.fill();
 // Wet asphalt: broken reflections and low-contrast road wear.
 for(let i=0;i<34;i++){
  const z=((i*47+roadOffset*.92)%760)/760,y=18+z*490,x=400+shift+Math.sin(i*12.73)*z*210;
  ctx.fillStyle=i%3===0?`rgba(210,190,150,${.018+z*.035})`:`rgba(190,205,210,${.012+z*.026})`;
  ctx.beginPath();ctx.ellipse(x,y,2+z*15,.7+z*2,Math.sin(i)*.08,0,Math.PI*2);ctx.fill();
 }
 // Edge lines and lane markers scale toward the horizon.
 ctx.strokeStyle='rgba(205,211,211,.28)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(260+shift,0);ctx.lineTo(110,500);ctx.moveTo(540+shift,0);ctx.lineTo(690,500);ctx.stroke();
 for(let i=0;i<12;i++){const z=((i*85+roadOffset)%1020)/1020,y=10+z*500,w=1+z*5,h=4+z*23;ctx.fillStyle=`rgba(198,205,204,${.12+z*.22})`;ctx.fillRect(398+shift-w/2,y,w,h)}
 // Reflective side delineators.
 for(let side of [-1,1])for(let i=0;i<8;i++){const z=((i*110+roadOffset*.85)%880)/880,y=30+z*465,x=400+shift+side*(150+z*280);ctx.fillStyle=i%2?'#8e4d3c':'#c2b7a0';ctx.globalAlpha=.15+z*.55;ctx.fillRect(x-2-z*2,y-3-z*4,4+z*4,7+z*8);ctx.globalAlpha=1}
 // Vignette.
 const v=ctx.createRadialGradient(400,260,80,400,260,540);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.62)');ctx.fillStyle=v;ctx.fillRect(0,0,W,H);
}
function drawCar(){
 ctx.save();ctx.translate(car.x,car.y);
 // Rear view of a low, modern performance coupe.
 ctx.shadowColor='#000';ctx.shadowBlur=20;ctx.fillStyle='#080b0e';ctx.beginPath();ctx.moveTo(-18,-24);ctx.quadraticCurveTo(-17,-32,-11,-34);ctx.lineTo(11,-34);ctx.quadraticCurveTo(17,-32,18,-24);ctx.lineTo(20,21);ctx.quadraticCurveTo(19,30,12,31);ctx.lineTo(-12,31);ctx.quadraticCurveTo(-19,30,-20,21);ctx.closePath();ctx.fill();ctx.shadowBlur=0;
 const body=ctx.createLinearGradient(-20,0,20,0);body.addColorStop(0,'#242a2e');body.addColorStop(.48,'#727a7e');body.addColorStop(1,'#20262a');ctx.fillStyle=body;ctx.beginPath();ctx.moveTo(-17,-24);ctx.quadraticCurveTo(-16,-31,-10,-32);ctx.lineTo(10,-32);ctx.quadraticCurveTo(16,-31,17,-24);ctx.lineTo(19,21);ctx.quadraticCurveTo(18,29,11,30);ctx.lineTo(-11,30);ctx.quadraticCurveTo(-18,29,-19,21);ctx.closePath();ctx.fill();
 ctx.fillStyle='#10171c';ctx.beginPath();ctx.moveTo(-12,-23);ctx.lineTo(-9,-29);ctx.lineTo(9,-29);ctx.lineTo(12,-23);ctx.lineTo(10,-7);ctx.lineTo(-10,-7);ctx.closePath();ctx.fill();
 ctx.fillStyle='#0b1115';ctx.fillRect(-15,-2,30,15);ctx.fillStyle='#8b2926';ctx.shadowColor='#d64c40';ctx.shadowBlur=13;ctx.fillRect(-16,17,9,3);ctx.fillRect(7,17,9,3);ctx.shadowBlur=0;
 ctx.fillStyle='#b6b9b7';ctx.fillRect(-12,25,24,2);ctx.fillStyle='#14191d';ctx.fillRect(-22,-13,4,17);ctx.fillRect(18,-13,4,17);
 // Rear diffuser, exhausts and subtle metallic body reflections.
 ctx.fillStyle='#080b0e';ctx.beginPath();ctx.moveTo(-13,27);ctx.lineTo(13,27);ctx.lineTo(10,33);ctx.lineTo(-10,33);ctx.closePath();ctx.fill();
 ctx.fillStyle='#8c969a';ctx.fillRect(-11,29,5,2);ctx.fillRect(6,29,5,2);
 ctx.fillStyle='rgba(235,242,244,.26)';ctx.fillRect(-14,-22,2,28);ctx.fillRect(12,-22,2,28);
 ctx.fillStyle='#a5aeb0';ctx.fillRect(-5,20,10,3);ctx.fillStyle='#252b2f';ctx.fillRect(-4,21,8,1);
 ctx.restore();
}
function drawCockpit(){
 // Windshield frame and side pillars.
 const steer=(keys.a||keys.arrowleft?-1:0)+(keys.d||keys.arrowright?1:0);
 ctx.save();
 ctx.fillStyle='rgba(3,7,10,.92)';
 ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(35,0);ctx.lineTo(104,382);ctx.lineTo(0,420);ctx.closePath();ctx.fill();
 ctx.beginPath();ctx.moveTo(800,0);ctx.lineTo(765,0);ctx.lineTo(696,382);ctx.lineTo(800,420);ctx.closePath();ctx.fill();
 ctx.strokeStyle='rgba(145,157,162,.32)';ctx.lineWidth=4;
 ctx.beginPath();ctx.moveTo(33,0);ctx.lineTo(102,382);ctx.moveTo(767,0);ctx.lineTo(698,382);ctx.stroke();
 // Rear-view mirror.
 ctx.fillStyle='#080d11';ctx.beginPath();ctx.roundRect(342,12,116,25,7);ctx.fill();
 ctx.fillStyle='#4c5b62';ctx.beginPath();ctx.roundRect(348,16,104,15,5);ctx.fill();
 ctx.fillStyle='rgba(175,195,201,.18)';ctx.fillRect(354,19,90,2);
 // Dashboard hood, with a soft leather grain.
 const dash=ctx.createLinearGradient(0,365,0,500);dash.addColorStop(0,'#222a2d');dash.addColorStop(.18,'#11181c');dash.addColorStop(1,'#05080b');
 ctx.fillStyle=dash;ctx.beginPath();ctx.moveTo(0,418);ctx.quadraticCurveTo(400,330,800,418);ctx.lineTo(800,500);ctx.lineTo(0,500);ctx.closePath();ctx.fill();
 ctx.strokeStyle='rgba(175,187,189,.23)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,418);ctx.quadraticCurveTo(400,330,800,418);ctx.stroke();
 // Instrument cluster.
 ctx.fillStyle='#080d10';ctx.beginPath();ctx.roundRect(62,415,174,66,12);ctx.fill();
 ctx.strokeStyle='rgba(190,204,207,.25)';ctx.lineWidth=1;ctx.stroke();
 ctx.fillStyle='#d8e2e3';ctx.font='600 9px Inter,Arial';ctx.fillText('ENGINE',78,432);
 ctx.fillStyle='#c9a46d';ctx.font='600 22px Inter,Arial';ctx.fillText(String(Math.round(speed/2.2)).padStart(3,'0'),78,461);
 ctx.fillStyle='#8c9ba0';ctx.font='8px Inter,Arial';ctx.fillText('KM/H',130,460);
 // RPM arc and status lights.
 ctx.strokeStyle='rgba(181,194,196,.22)';ctx.lineWidth=4;ctx.beginPath();ctx.arc(190,451,20,Math.PI,Math.PI*2);ctx.stroke();
 ctx.strokeStyle='#c9a46d';ctx.beginPath();ctx.arc(190,451,20,Math.PI,Math.PI+Math.PI*Math.min(1,speed/230));ctx.stroke();
 ctx.fillStyle=headlights?'#d9b579':'#6f7b80';ctx.beginPath();ctx.arc(211,430,3,0,Math.PI*2);ctx.fill();
 // Center console.
 ctx.fillStyle='#0a1014';ctx.beginPath();ctx.roundRect(300,425,200,75,10);ctx.fill();
 ctx.strokeStyle='rgba(165,179,183,.18)';ctx.strokeRect(309,434,182,48);
 ctx.fillStyle='#c9a46d';ctx.font='600 8px Inter,Arial';ctx.textAlign='center';ctx.fillText('NIGHT DRIVE  /  0564',400,450);
 ctx.fillStyle='#93a2a7';ctx.font='8px Inter,Arial';ctx.fillText(headlights?'LOW BEAM ACTIVE':'LOW BEAM OFF',400,466);
 // Steering wheel, animated with steering input.
 ctx.save();ctx.translate(400,478);ctx.rotate(steer*.19+(400-car.x)*.0007);
 ctx.strokeStyle='#050709';ctx.lineWidth=17;ctx.beginPath();ctx.arc(0,0,62,Math.PI*1.08,Math.PI*1.92);ctx.stroke();
 ctx.strokeStyle='#586267';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,62,Math.PI*1.08,Math.PI*1.92);ctx.stroke();
 ctx.strokeStyle='#141b1f';ctx.lineWidth=11;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-52,-32);ctx.lineTo(-12,-4);ctx.lineTo(0,0);ctx.lineTo(52,-32);ctx.moveTo(0,0);ctx.lineTo(0,-42);ctx.stroke();
 ctx.fillStyle='#20292d';ctx.beginPath();ctx.arc(0,0,17,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#707b7f';ctx.lineWidth=1;ctx.stroke();
 ctx.fillStyle='#c3a16e';ctx.font='bold 7px Inter,Arial';ctx.textAlign='center';ctx.fillText('GT',0,3);
 ctx.restore();
 // A faint windshield reflection, never obscuring hazards.
 const glass=ctx.createLinearGradient(0,0,0,300);glass.addColorStop(0,'rgba(177,207,217,.045)');glass.addColorStop(.5,'rgba(177,207,217,0)');glass.addColorStop(1,'rgba(177,207,217,.015)');ctx.fillStyle=glass;ctx.fillRect(35,0,730,360);
 ctx.restore();
}
function draw(){
 ctx.save();if(shake)ctx.translate((Math.random()-.5)*shake*14,(Math.random()-.5)*shake*14);drawRoad();
 const beamLength=headlights?265:0;
 if(headlights){
  ctx.save();ctx.globalCompositeOperation='screen';
  const beam=ctx.createLinearGradient(car.x,car.y-30,car.x,car.y-beamLength);beam.addColorStop(0,'rgba(255,231,183,.30)');beam.addColorStop(.42,'rgba(255,223,165,.12)');beam.addColorStop(1,'rgba(255,219,157,0)');
  ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(car.x-12,car.y-30);ctx.lineTo(car.x-135,car.y-beamLength);ctx.lineTo(car.x+135,car.y-beamLength);ctx.lineTo(car.x+12,car.y-30);ctx.closePath();ctx.fill();
  const pool=ctx.createRadialGradient(car.x,car.y-160,10,car.x,car.y-160,190);pool.addColorStop(0,'rgba(255,232,185,.11)');pool.addColorStop(1,'rgba(255,232,185,0)');ctx.fillStyle=pool;ctx.fillRect(car.x-190,car.y-350,380,350);ctx.restore();
 }
 // Hazards are only legible when they fall inside the headlight beam.
 for(const h of hazards){const visible=headlights&&h.y<car.y&&h.y>car.y-beamLength+8;ctx.save();ctx.globalAlpha=visible?1:.09;ctx.translate(h.x,h.y);
  if(h.type==='barrier'){ctx.shadowColor=visible?'#d45b42':'transparent';ctx.shadowBlur=visible?12:0;ctx.fillStyle=visible?'#8e342b':'#22282c';ctx.fillRect(-34,-11,68,22);ctx.fillStyle=visible?'#e6c28e':'#33383b';for(let x=-28;x<30;x+=17){ctx.save();ctx.translate(x,0);ctx.rotate(-.48);ctx.fillRect(-4,-13,8,26);ctx.restore()}ctx.fillStyle='#151a1e';ctx.fillRect(-36,9,72,4)}
  else if(h.type==='tire'){ctx.fillStyle='#080b0d';ctx.beginPath();ctx.ellipse(0,0,18,19,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle=visible?'#858d8e':'#282d30';ctx.lineWidth=5;ctx.stroke();ctx.fillStyle='#41494c';ctx.beginPath();ctx.arc(0,0,7,0,Math.PI*2);ctx.fill()}
  else{ctx.fillStyle=visible?'#76563a':'#242321';ctx.fillRect(-17,-16,34,32);ctx.strokeStyle=visible?'#bd9665':'#383430';ctx.strokeRect(-17,-16,34,32);ctx.strokeStyle=visible?'#9b754e':'#33302d';ctx.beginPath();ctx.moveTo(-15,-14);ctx.lineTo(15,14);ctx.moveTo(15,-14);ctx.lineTo(-15,14);ctx.stroke()}
  ctx.restore()
 }
 for(const m of markers){if(m.got)continue;const visible=headlights&&m.y<car.y&&m.y>car.y-beamLength+8;ctx.save();ctx.globalAlpha=visible?1:.05;ctx.translate(m.x,m.y);ctx.strokeStyle='#e7c58e';ctx.shadowColor='#e7c58e';ctx.shadowBlur=visible?10:0;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,0,8+Math.sin(elapsed*4)*1.4,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#e7c58e';ctx.fillRect(-1.5,-1.5,3,3);ctx.restore()}
 if(cameraMode==='cockpit')drawCockpit();else drawCar();
 particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life/.65);ctx.fillStyle='#f0d7a7';ctx.shadowColor='#f0d7a7';ctx.shadowBlur=8;ctx.beginPath();ctx.arc(p.x,p.y,2.4,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;ctx.shadowBlur=0});
 // Peripheral speed streaks add a restrained sense of velocity.
 if(speed>95){ctx.save();ctx.globalAlpha=Math.min(.24,(speed-95)/520);ctx.strokeStyle='rgba(206,220,225,.38)';ctx.lineWidth=1;for(let i=0;i<18;i++){const side=i%2?1:-1,y=(i*37+roadOffset*1.7)%480,x=side*(12+(i*23)%90);ctx.beginPath();ctx.moveTo(x+ (side<0?0:W),y);ctx.lineTo(x+(side<0?18:W-18),y+18+(speed/25));ctx.stroke()}ctx.restore()}
 // Faint overhead lamp bloom and cinematic lens falloff.
 const bloom=ctx.createRadialGradient(400,65,2,400,65,230);bloom.addColorStop(0,'rgba(222,181,124,.075)');bloom.addColorStop(1,'rgba(222,181,124,0)');ctx.fillStyle=bloom;ctx.fillRect(170,0,460,270);
 // Restrained instrument overlay inside the scene.
 ctx.fillStyle='rgba(230,237,239,.72)';ctx.font='600 10px Inter,Arial';ctx.letterSpacing='2px';ctx.fillText(level===1?'ROUTE 01  /  PRACTICE':'ROUTE 02  /  NIGHT RUN',20,25);
 ctx.fillStyle=headlights?'#e9c58b':'#77838a';ctx.fillText(headlights?'LOW BEAM  /  ACTIVE':'LOW BEAM  /  OFF',20,43);
 ctx.fillStyle='rgba(230,237,239,.56)';ctx.fillText(cameraMode==='cockpit'?'CAMERA  /  COCKPIT':'CAMERA  /  CHASE',20,61);
 // Compact speed readout and tach-style arc, like a restrained sim telemetry overlay.
 ctx.save();ctx.translate(744,54);ctx.strokeStyle='rgba(190,205,212,.2)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,25,Math.PI*.72,Math.PI*2.28);ctx.stroke();
 ctx.strokeStyle='#d2b17c';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,25,Math.PI*.72,Math.PI*.72+Math.PI*1.56*Math.min(1,speed/230));ctx.stroke();
 ctx.fillStyle='#edf1f2';ctx.textAlign='center';ctx.font='600 11px Inter,Arial';ctx.fillText(String(Math.round(speed/2.2)),0,3);ctx.fillStyle='#91a0a8';ctx.font='7px Inter,Arial';ctx.fillText('KM/H',0,14);ctx.restore();
 // Film grain: very faint static flecks keep the dark scene from looking flat.
 ctx.save();ctx.globalAlpha=.055;for(let i=0;i<115;i++){const x=(i*137.51+elapsed*13)%W,y=(i*71.17+elapsed*7)%H;ctx.fillStyle=i%2?'#fff':'#000';ctx.fillRect(x,y,1,1)}ctx.restore();
 // Cinematic vignette.
 const vignette=ctx.createRadialGradient(W/2,H/2,130,W/2,H/2,510);vignette.addColorStop(0,'rgba(0,0,0,0)');vignette.addColorStop(1,'rgba(0,0,0,.42)');ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
 ctx.restore()
}
function loop(now){if(!running){draw();return}const dt=Math.min((now-last)/1000,.04);last=now;update(dt);draw();if(running)requestAnimationFrame(loop)}
window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['arrowleft','arrowright',' '].includes(k))e.preventDefault();keys[k]=true;if(k===' '&&!e.repeat){headlights=!headlights;syncLightButton();draw()}if(k==='v'&&!e.repeat){cameraMode=cameraMode==='cockpit'?'chase':'cockpit';syncCameraButton();draw()}if(k==='r'){score=0;reset(1)}});
window.addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
window.addEventListener('blur',()=>{keys={};});
function syncLightButton(){const b=$('headlightToggle');b.classList.toggle('active',headlights);b.textContent=headlights?'◉ HEADLIGHTS ON':'○ HEADLIGHTS OFF'}
function syncCameraButton(){const b=$('cameraToggle');b.textContent='VIEW: '+(cameraMode==='cockpit'?'COCKPIT':'CHASE')}
$('headlightToggle').onclick=()=>{headlights=!headlights;syncLightButton();draw()};
$('cameraToggle').onclick=()=>{cameraMode=cameraMode==='cockpit'?'chase':'cockpit';syncCameraButton();draw()};
function bindSteer(id,key){const el=$(id);const down=e=>{e.preventDefault();keys[key]=true;try{el.setPointerCapture(e.pointerId)}catch(_){}};const up=e=>{e.preventDefault();keys[key]=false};el.addEventListener('pointerdown',down);['pointerup','pointercancel','lostpointercapture'].forEach(ev=>el.addEventListener(ev,up))}
bindSteer('steerLeft','arrowleft');bindSteer('steerRight','arrowright');
function restartGame(){score=0;reset(1);syncLightButton()}
$('restart').onclick=restartGame;$('restartBottom').onclick=restartGame;
$('modalButton').onclick=()=>{reset(1);syncLightButton()};
syncLightButton();syncCameraButton();draw();
})();
