const $=s=>document.querySelector(s);
const state={data:null,week:null,day:null,dayName:"",session:null,timer:null,lastTick:0};
const zoneColor=z=>({Z1:"#72a7d8",Z2:"#58c472",Z3:"#e0c23b",Z4:"#ff9b45",Z5:"#ef6262"})[(z||"").match(/Z[1-5]/)?.[0]]||"#718096";
const zoneHrPct={Z1:[50,60],Z2:[60,70],Z3:[70,80],Z4:[80,90],Z5:[90,100]};

async function init(){
  const res=await fetch("./data/entrenamiento.json");
  if(!res.ok) throw new Error("No se pudo cargar el plan");
  state.data=await res.json();
  const savedWeek=Number(localStorage.getItem("rpc.week"))||1;
  const savedDay=localStorage.getItem("rpc.day")||"Martes";
  $("#weekSelect").innerHTML=state.data.weeks.map(w=>`<option value="${w.number}">${w.number}${w.recovery?" · Descarga":""}</option>`).join("");
  $("#weekSelect").value=state.data.weeks.some(w=>w.number===savedWeek)?savedWeek:1;
  loadDays(savedDay);
  $("#weekSelect").addEventListener("change",()=>loadDays("Martes"));
  $("#daySelect").addEventListener("change",render);
  $("#prepareButton").addEventListener("click",openPrepare);
  $("#backButton").addEventListener("click",closePrepare);
  $("#startButton").addEventListener("click",startTraining);
  $("#stageClockButton").addEventListener("click",toggleStageClock);
  $("#pauseButton").addEventListener("click",togglePause);
  $("#finishButton").addEventListener("click",()=>$("#finishDialog").showModal());
  $("#confirmFinish").addEventListener("click",finishTraining);
  $("#configButton").addEventListener("click",openConfig);
  $("#saveConfigButton").addEventListener("click",saveConfig);
  const savedView=localStorage.getItem("rpc.view")||"home";
  if(savedView==="prepare") openPrepare(false);
  if("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
}

function currentWeek(){return state.data.weeks.find(w=>w.number===Number($("#weekSelect").value))}
function loadDays(preferred){
  const w=currentWeek();
  const names=Object.keys(w.days);
  $("#daySelect").innerHTML=names.map(d=>`<option>${d}</option>`).join("");
  $("#daySelect").value=names.includes(preferred)?preferred:names[0];
  render();
}
function render(){
  const w=currentWeek(),day=$("#daySelect").value,d=w.days[day];
  state.week=w;state.day=d;state.dayName=day;
  localStorage.setItem("rpc.week",w.number);localStorage.setItem("rpc.day",day);
  $("#weekTitle").textContent=`Semana ${w.number} · ${w.title}`;
  $("#phaseName").textContent=w.phase;
  $("#phaseObjective").textContent=w.phaseObjective;
  $("#duration").textContent=d.duration||"—";
  $("#zone").textContent=d.zone||"Según fase";
  $("#cadence").textContent=d.cadence||"Según fase";
  $("#type").textContent=d.type||"MTB";
  $("#distance").textContent=d.distance?`Distancia estimada: ${d.distance}`:"";
  $("#nutrition").textContent=d.nutrition;
  $("#technique").textContent=d.technique;
}
function openPrepare(pushHistory=true){
  const w=state.week,d=state.day;
  $("#prepareTitle").textContent=d.title;
  $("#prepareWeek").textContent=`Semana ${w.number} · ${state.dayName}`;
  $("#prepareDuration").textContent=d.duration;
  $("#phaseList").innerHTML=getPhases(d).map((p,i)=>`
    <article class="phase-row" style="--zone:${zoneColor(p.zone||p.name)}">
      <span class="phase-index">${i+1}</span>
      <div><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.zone||"Intensidad según indicación")}</p></div>
      <span class="phase-time">${escapeHtml(p.duration||"—")}</span>
    </article>`).join("");
  showView("prepare");
  if(pushHistory&&!location.hash) history.pushState({prepare:true},"","#preparar");
}
function closePrepare(){showView("home");if(location.hash)history.replaceState(null,"",location.pathname)}
function showView(name){
  $("#homeView").hidden=name!=="home";$("#prepareView").hidden=name!=="prepare";$("#trainingView").hidden=name!=="training";
  localStorage.setItem("rpc.view",name);scrollTo(0,0);
}
function getPhases(day){return day.phases?.length?day.phases:[{name:"Sesión continua",duration:day.duration,zone:day.zone}]}

function parseDurationSeconds(text){
  if(!text)return 0;
  const normalized=String(text).toLowerCase().replace(/,/g,'.');
  const hours=Number(normalized.match(/(\d+(?:\.\d+)?)\s*h/)?.[1]||0);
  const mins=Number(normalized.match(/(\d+(?:\.\d+)?)\s*min/)?.[1]||0);
  const secs=Number(normalized.match(/(\d+(?:\.\d+)?)\s*s(?:eg)?/)?.[1]||0);
  const reps=Number(normalized.match(/(\d+)\s*[×x]\s*(\d+(?:\.\d+)?)/)?.[1]||1);
  let total=hours*3600+mins*60+secs;
  if(reps>1 && !hours) total*=reps;
  if(!total){const n=Number(normalized.match(/\d+(?:\.\d+)?/)?.[0]||0);total=n*60}
  return Math.max(1,Math.round(total));
}
function buildSession(){
  const phases=getPhases(state.day).map((p,i)=>({...p,index:i,durationSeconds:parseDurationSeconds(p.duration)}));
  const plannedTotal=phases.reduce((s,p)=>s+p.durationSeconds,0)||parseDurationSeconds(state.day.duration);
  return {phases,phaseIndex:0,phaseElapsed:0,totalElapsed:0,plannedTotal,paused:false,showRemaining:false,
    demo:localStorage.getItem("rpc.demo")==="true",maxHr:Number(localStorage.getItem("rpc.maxHr"))||0,
    distance:0,elevation:0,speed:0,hr:0,speedSum:0,hrSum:0,samples:0,finished:false};
}
function startTraining(){
  state.session=buildSession();
  renderTrainingStatic();updateTrainingUI();showView("training");
  history.replaceState({training:true},"","#entrenamiento");
  state.lastTick=performance.now();clearInterval(state.timer);state.timer=setInterval(tick,250);
}
function renderTrainingStatic(){
  const s=state.session,p=s.phases[s.phaseIndex];
  $("#liveWeekDay").textContent=`SEMANA ${state.week.number} · ${state.dayName.toUpperCase()}`;
  $("#liveWeekTitle").textContent=state.week.title;
  $("#targetCadence").textContent=state.day.cadence||"—";
  updatePhaseTargets(p);
}
function updatePhaseTargets(p){
  const s=state.session,zone=(p.zone||state.day.zone||"—");
  const color=zoneColor(zone);document.documentElement.style.setProperty("--zone-color",color);
  $("#targetTime").textContent=compactDuration(p.duration,p.durationSeconds);
  $("#targetZone").textContent=zone;
  $("#targetHr").textContent=hrTarget(zone,s.maxHr);
  $("#currentPhaseName").textContent=p.name;
  $("#livePhaseCounter").textContent=`ETAPA ${p.index+1}/${s.phases.length}`;
}
function hrTarget(zone,maxHr){
  const z=(zone||"").match(/Z[1-5]/)?.[0];if(!z)return "—";
  if(!maxHr)return z;
  const [a,b]=zoneHrPct[z];return `${Math.round(maxHr*a/100)}–${Math.round(maxHr*b/100)}`;
}
function compactDuration(raw,seconds){
  if(seconds<3600)return `${Math.round(seconds/60)} min`;
  return raw||formatClock(seconds,false);
}
function tick(){
  const now=performance.now(),dt=Math.min((now-state.lastTick)/1000,1);state.lastTick=now;
  const s=state.session;if(!s||s.paused||s.finished)return;
  s.phaseElapsed+=dt;s.totalElapsed+=dt;
  if(s.demo)updateDemo(dt);
  const p=s.phases[s.phaseIndex];
  if(s.phaseElapsed>=p.durationSeconds)advancePhase();
  updateTrainingUI();
}
function advancePhase(){
  const s=state.session,p=s.phases[s.phaseIndex];s.phaseElapsed-=p.durationSeconds;
  if(s.phaseIndex>=s.phases.length-1){s.phaseElapsed=p.durationSeconds;s.paused=true;s.finished=true;$("#pauseButton").textContent="Completado";$("#pauseButton").disabled=true;updateTrainingUI();return}
  s.phaseIndex++;updatePhaseTargets(s.phases[s.phaseIndex]);
  if(navigator.vibrate)navigator.vibrate([180,100,180]);
}
function updateDemo(dt){
  const s=state.session,p=s.phases[s.phaseIndex],z=Number((p.zone||state.day.zone||"Z2").match(/Z([1-5])/)?.[1]||2);
  const wave=Math.sin(s.totalElapsed/6);s.speed=Math.max(8,15+z*2.6+wave*1.4);s.hr=Math.round((s.maxHr||185)*(0.46+z*.09)+wave*3);
  s.distance+=s.speed*dt/3600;s.elevation+=Math.max(0,(z-1)*.012*dt);s.speedSum+=s.speed;s.hrSum+=s.hr;s.samples++;
}
function updateTrainingUI(){
  const s=state.session;if(!s)return;const p=s.phases[s.phaseIndex],remaining=Math.max(0,p.durationSeconds-s.phaseElapsed);
  $("#stageClock").textContent=formatClock(s.showRemaining?remaining:s.phaseElapsed,false);
  $("#stageClockLabel").textContent=s.showRemaining?"TIEMPO RESTANTE":"TIEMPO DE ETAPA";
  $("#stageClockButton").classList.toggle("remaining",s.showRemaining);
  $("#totalClock").textContent=formatClock(s.totalElapsed,true);
  $("#stageProgress").style.width=`${Math.min(100,s.phaseElapsed/p.durationSeconds*100)}%`;
  $("#totalProgress").style.width=`${Math.min(100,s.totalElapsed/s.plannedTotal*100)}%`;
  const has=s.demo&&s.samples;
  $("#speedNow").textContent=has?s.speed.toFixed(1):"—";$("#hrNow").textContent=has?s.hr:"—";
  $("#speedAvg").textContent=has?(s.speedSum/s.samples).toFixed(1):"—";$("#distanceTotal").textContent=has?s.distance.toFixed(2):"—";
  $("#elevationTotal").textContent=has?`${Math.round(s.elevation)} m`:"—";$("#hrAvg").textContent=has?Math.round(s.hrSum/s.samples):"—";
}
function formatClock(seconds,withHours){
  const t=Math.max(0,Math.floor(seconds)),h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;
  return withHours?`${pad(h)}:${pad(m)}:${pad(s)}`:`${pad(Math.floor(t/60))}:${pad(s)}`;
}
const pad=n=>String(n).padStart(2,"0");
function toggleStageClock(){if(!state.session)return;state.session.showRemaining=!state.session.showRemaining;updateTrainingUI()}
function togglePause(){
  const s=state.session;if(!s||s.finished)return;s.paused=!s.paused;
  $("#pauseButton").textContent=s.paused?"Continuar":"Pausa";$("#pauseButton").classList.toggle("is-paused",s.paused);state.lastTick=performance.now();
}
function openConfig(){
  const s=state.session;$("#maxHr").value=s?.maxHr||localStorage.getItem("rpc.maxHr")||"";$("#demoMode").checked=s?.demo??localStorage.getItem("rpc.demo")==="true";$("#configDialog").showModal();
}
function saveConfig(){
  const maxHr=Number($("#maxHr").value)||0,demo=$("#demoMode").checked;
  localStorage.setItem("rpc.maxHr",maxHr||"");localStorage.setItem("rpc.demo",String(demo));
  if(state.session){state.session.maxHr=maxHr;state.session.demo=demo;updatePhaseTargets(state.session.phases[state.session.phaseIndex]);updateTrainingUI()}
}
function finishTraining(){
  clearInterval(state.timer);state.timer=null;if(state.session)state.session.finished=true;state.session=null;
  $("#pauseButton").disabled=false;$("#pauseButton").textContent="Pausa";$("#pauseButton").classList.remove("is-paused");
  showView("home");history.replaceState(null,"",location.pathname);
}
function escapeHtml(value){return String(value??"").replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]))}
addEventListener("popstate",()=>{if(!location.hash&&state.session){$("#finishDialog").showModal()}else if(!location.hash)closePrepare()});
init().catch(err=>{document.body.innerHTML=`<main class="app"><section class="card"><h2>Error</h2><p>${escapeHtml(err.message)}</p></section></main>`});
