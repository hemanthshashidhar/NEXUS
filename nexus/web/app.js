"use strict";
const $ = selector => document.querySelector(selector);
const canvas = $("canvas"), ctx = canvas.getContext("2d");
const token = location.hash.slice(1) || sessionStorage.getItem("nexusKey");
if (token) sessionStorage.setItem("nexusKey", token);
history.replaceState(null,"",location.pathname);
const headers = {Authorization:"Bearer "+token};
let latest, frame, paused=false, view="universe", selected="", zoom=1, pan=[0,0], dragging;
let nodes=new Map(), visible=[], lastPaint=0, drawMs=0;
const fmt = (v, unit="") => v==null ? "unavailable" : Number(v).toFixed(1)+unit;
const mib = n => fmt(n/1048576," MiB");
function hash(s){let h=2166136261;for(const c of s) h=Math.imul(h^c.charCodeAt(0),16777619);h ^= h>>>16;h=Math.imul(h,0x85ebca6b);return (h^(h>>>13))>>>0}
function choose(id){selected=id;updatePanel()}
function matches(p){
 const query=$("#search").value.toLowerCase(), filter=$("#filter").value;
 return (p.name.toLowerCase().includes(query)||String(p.pid).includes(query)) &&
 (filter==="all" || (filter==="cpu"?p.cpu>0:p.rss>67108864));
}
function updatePanel(){
 if(!frame)return;
 visible=frame.processes.filter(matches).sort((a,b)=>(b.cpu||0)-(a.cpu||0)||b.rss-a.rss);
 const p=frame.processes.find(x=>x.id===selected);
 $("#subject").textContent=p?p.name:selected?"Outside this sample":"Select a process";
 const rows=p?[["PID",p.pid],["Executable",p.executable||"unavailable"],["Parent PID",p.parent],["CPU · 1 core",fmt(p.cpu,"%")],["Resident",mib(p.rss)],["Threads",p.threads],["State",p.state]]:[];
 $("#inspect").replaceChildren(...rows.flatMap(([k,v])=>["dt","dd"].map((tag,i)=>{const el=document.createElement(tag);el.textContent=i?v:k;return el})));
 const tree=$("#tree");
 tree.replaceChildren();
 if(p){
  const relatives=frame.processes.filter(q=>q.pid===p.parent||q.parent===p.pid);
  for(const q of relatives.slice(0,32)){const b=document.createElement("button");b.textContent=(q.pid===p.parent?"↑ ":"↳ ")+q.name+" · "+q.pid;b.onclick=()=>choose(q.id);tree.append(b)}
 }
 $("#directory").replaceChildren(...visible.slice(0,100).map(p=>{const b=document.createElement("button");b.textContent=p.name;const s=document.createElement("span");s.textContent=p.pid;b.append(s);b.onclick=()=>choose(p.id);return b}));
 $("#count").textContent=visible.length+" processes";
}
function present(f){
 frame=f;
 const ids=new Set(f.processes.map(p=>p.id)), now=performance.now();
 for(const [id,n] of nodes){if(!ids.has(id)){if(!n.end)n.end=now;else if(now-n.end>800)nodes.delete(id)}}
 const families=new Map(),byPid=new Map(f.processes.map(p=>[p.pid,p]));
 for(const p of f.processes){
  const parent=byPid.get(p.parent);
  const group=parent&&parent.start<=p.start&&parent.pid!==p.pid?p.parent:0;
  if(!families.has(group))families.set(group,[]);
  families.get(group).push(p);
 }
 const weights=new Map();
 function weight(p,depth){if(weights.has(p.id))return weights.get(p.id);
  weights.set(p.id,1);
  const children=depth<24?(families.get(p.pid)||[]):[];
  const total=Math.max(1,children.reduce((n,c)=>n+weight(c,depth+1),0));
  weights.set(p.id,total);return total;
 }
 const roots=families.get(0)||[];roots.forEach(p=>weight(p,0));
 function sector(group,start,end,depth){
  if(depth>24)return;
  const total=group.reduce((n,p)=>n+(weights.get(p.id)||1),0);let cursor=start;
  for(const p of group){
   const span=(end-start)*(weights.get(p.id)||1)/total, angle=cursor+span/2;
   const children=families.get(p.pid)||[];
   const radius=children.length?Math.min(.8,.11+depth*.115):.64+(hash(p.id)%300)/1000;
   const n=nodes.get(p.id)||{born:now};
   Object.assign(n,{p,angle,radius,end:0});nodes.set(p.id,n);
   if(children.length)sector(children,cursor,cursor+span,depth+1);
   cursor+=span;
  }
 }
 sector(roots,-Math.PI,Math.PI,0);
 updatePanel();
 $("#metrics").textContent="CPU  "+fmt(f.cpu,"%")+"     /     AVAILABLE MEMORY  "+(f.memory?mib(f.memory.MemAvailable):"unavailable")+"     /     COLLECTOR  "+fmt(f.collection_ms," ms")+"     /     "+new Date(f.time*1000).toLocaleTimeString();
 updateDetails();
}
function updateDetails(){
 if(!frame)return;
 const labels={universe:"Kernelverse",network:"Network",system:"System intelligence",rewind:"Rewind",incidents:"Incident investigation",lab:"Chaos lab",recovery:"Recovery center",settings:"Settings"};
 $("#heading").textContent=labels[view];
 const visual=["universe","rewind"].includes(view);
 canvas.hidden=!visual;$("#details").hidden=visual;
 $("#sceneLabel").textContent=visual?"PROCESS CONSTELLATION":labels[view].toUpperCase();
 const target=$("#details");
 if(view==="network"){
  const rows=(frame.network||[]).map(n=>panel(n.name,[
   ["Receive",fmt(n.rates?.[0]," B/s")],["Transmit",fmt(n.rates?.[1]," B/s")],
   ["Received since interface start",mib(n.rx)],["Transmitted",mib(n.tx)]]));
  target.replaceChildren(...rows);if(!rows.length)target.textContent="Interface statistics unavailable.";
 }
 if(view==="system"){
  const m=frame.memory,d=frame.disk;
  target.replaceChildren(panel("System measurements",[
   ["CPU utilization",fmt(frame.cpu,"%")],["Load · 1 / 5 / 15 min",frame.load?.map(x=>fmt(x)).join(" / ")],
   ["Available memory",m?mib(m.MemAvailable):"unavailable"],["Swap used",m?mib(m.SwapTotal-m.SwapFree):"unavailable"],
   ["Root filesystem free",d?mib(d.free):"unavailable"],["Uptime",fmt(frame.uptime/3600," h")]]),
   panel("Pressure stalls · 10 s average",Object.entries(frame.pressure).map(([k,v])=>[k,fmt(v?.some,"%")])),
   panel("Block devices · read / write",(frame.io||[]).map(device=>[device.name,device.rates?.map(x=>fmt(x/1024," KiB/s")).join(" / ")||"first sample"])),
   panel("Agent health",[["Frame collection",fmt(frame.collection_ms," ms")],["Skipped process records",frame.skipped],
    ["Failed user units",frame.failed_units?.join(", ")|| (frame.failed_units?"none":"unavailable")],
    ...Object.entries(frame.errors)]));
 }
 if(view==="settings"){
  const config=frame.settings||{};
  target.replaceChildren(panel("Local recorder",[["Sample interval",fmt(config.interval_seconds," s")],
   ["Recording",config.recording?"enabled":"off"],["Retention",fmt(config.retention_days," days")],["Database limit",fmt(config.storage_mib," MiB")]]),
   panel("Privacy",[["Transport","Authenticated loopback"],["Process metadata","Name, executable basename and counters"],["AI providers","None configured"]]));
  const b=document.createElement("button");b.textContent="Graphics quality · "+quality;b.onclick=()=>{quality=quality==="auto"?"low":"auto";updateDetails()};target.append(b);
 }

}
let quality="auto", paintGap=33;
let pointer=null, paintedNodes=[];
function hitTest(points, pointer){
 if(!pointer)return null;
 let nearest=null, distance=13;
 for(const n of points){
  if(n.end)continue;
  const d=Math.hypot(n.x-pointer.x,n.y-pointer.y);
  if(d<distance){nearest=n;distance=d}
 }
 return nearest;
}
function localPoint(event){
 const rect=canvas.getBoundingClientRect();
 return {x:event.clientX-rect.left,y:event.clientY-rect.top};
}
function link(child,parent){
 ctx.moveTo(child.x,child.y);
 ctx.quadraticCurveTo(child.x*.42+parent.x*.58,(child.y+parent.y)*.5-5,parent.x,parent.y);
}
function paint(t){
 requestAnimationFrame(paint);
 if(document.hidden||canvas.hidden||!frame||t-lastPaint<Math.max(quality==="low"?100:paintGap,nodes.size>400?66:33))return;
 lastPaint=t;const start=performance.now(), w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio,quality==="low"?1:1.5);
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
 ctx.setTransform(d,0,0,d,0,0);ctx.fillStyle="#0a151c";ctx.fillRect(0,0,w,h);
 const cx=w/2+pan[0],cy=h/2+pan[1],scale=Math.min(w*.46,h*.83)*zoom, flatten=Math.min(.83,h*.45*zoom/scale);
 const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,scale*1.1);
 glow.addColorStop(0,frame.incidents?.length?"#51372a":frame.pressure?.memory?.some>5?"#412b28":"#163336");glow.addColorStop(1,"#0a151c");ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 ctx.lineWidth=1;ctx.strokeStyle="#284044";
 for(const r of [.2,.4,.6,.8,1]){ctx.beginPath();ctx.ellipse(cx,cy,scale*r,scale*r*flatten,0,0,2*Math.PI);ctx.stroke()}
 for(let i=0;i<72;i++){const a=i*Math.PI/36;ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*scale,cy+Math.sin(a)*scale*flatten);ctx.lineTo(cx+Math.cos(a)*scale*(i%6?1.009:1.035),cy+Math.sin(a)*scale*flatten*(i%6?1.009:1.035));ctx.stroke()}
 const display=new Set(visible.slice(0,1200).map(p=>p.id));display.add(selected);
 const points=[],parents=new Map();
 for(const n of nodes.values()){
  if(n.end?t-n.end>800:!display.has(n.p.id))continue;
  const a=n.angle+.018*Math.sin((paused?frame.time:t/1000)*.7+n.angle)*Math.min(n.p.cpu||0,100)/100;
  const x=cx+Math.cos(a)*scale*n.radius,y=cy+Math.sin(a)*scale*n.radius*flatten;
  n.x=n.x==null?x:n.x+(x-n.x)*.35;n.y=n.y==null?y:n.y+(y-n.y)*.35;
  points.push(n);if(!n.end)parents.set(n.p.pid,n);
 }
 paintedNodes=points;
 const hovered=hitTest(points,pointer);
 const pinned=nodes.get(selected);
 const subject=hovered || (pinned && !pinned.end && parents.get(pinned.p.pid)===pinned ? pinned : null);
 const family=new Set();
 canvas.style.cursor=dragging?"grabbing":hovered?"pointer":"grab";
 if(subject)family.add(subject);
 ctx.strokeStyle=subject?"#203438":"#2d4c52";ctx.beginPath();
 const highlighted=[];
 for(const n of points){
  const parent=parents.get(n.p.parent);
  if(!parent||parent.p.start>n.p.start||n.end)continue;
  if(subject && (n===subject||parent===subject)){
   highlighted.push([n,parent]);family.add(n);family.add(parent);
  }else link(n,parent);
 }
 ctx.stroke();
 ctx.strokeStyle="#97d9bf";ctx.lineWidth=1.7;ctx.beginPath();
 for(const [child,parent] of highlighted)link(child,parent);
 ctx.stroke();ctx.lineWidth=1;
 for(const n of points){
  const active=n.p.cpu>1, focus=n===subject;
  const r=2+Math.min(7,Math.sqrt(n.p.rss/67108864));
  ctx.globalAlpha=n.end?Math.max(0,1-(t-n.end)/800):Math.min(1,.3+(t-n.born)/500);
  if(subject&&!family.has(n))ctx.globalAlpha*=.35;
  ctx.fillStyle=focus?"#fff":active?"#d3fb81":"#88caca";
  if(active||focus){const halo=ctx.createRadialGradient(n.x,n.y,r,n.x,n.y,r*3.4);
   halo.addColorStop(0,"#aad75d55");halo.addColorStop(1,"#aad75d00");ctx.fillStyle=halo;ctx.fillRect(n.x-r*3.4,n.y-r*3.4,r*6.8,r*6.8);ctx.fillStyle=focus?"#fff":"#d3fb81"}
  ctx.beginPath();ctx.arc(n.x,n.y,r,0,7);ctx.fill();
  if(active||focus){ctx.strokeStyle=focus?"#fff":"#88a552";ctx.beginPath();ctx.arc(n.x,n.y,r+4,0,7);ctx.stroke()}

 }
 ctx.globalAlpha=1;
 if(subject){
  const label=subject.p.name+" · "+subject.p.pid+"   "+fmt(subject.p.cpu,"% CPU");
  ctx.font="12px monospace";
  const width=Math.min(w-8,ctx.measureText(label).width+18);
  const x=Math.max(4,Math.min(w-width-4,subject.x+12));
  const y=Math.max(4,Math.min(h-27,subject.y-33));
  ctx.fillStyle="#10252c";ctx.fillRect(x,y,width,23);
  ctx.strokeStyle="#7adcc9";ctx.strokeRect(x,y,width,23);
  ctx.fillStyle="#ecf2ea";ctx.fillText(label,x+8,y+16,width-16);
 }
 drawMs=+(performance.now()-start).toFixed(2);paintGap=drawMs>18?66:33;
}
requestAnimationFrame(paint);
canvas.onwheel=e=>{
 e.preventDefault();pointer=localPoint(e);
 const next=Math.max(.4,Math.min(4,zoom*Math.exp(-e.deltaY*.001)));
 const ratio=next/zoom;
 pan=[pointer.x-canvas.clientWidth/2-(pointer.x-canvas.clientWidth/2-pan[0])*ratio,
      pointer.y-canvas.clientHeight/2-(pointer.y-canvas.clientHeight/2-pan[1])*ratio];
 zoom=next;
};
canvas.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return;
 canvas.setPointerCapture(e.pointerId);pointer=null;dragging=[e.clientX,e.clientY,...pan];
};
canvas.onpointermove=e=>{
 if(!e.isPrimary)return;
 if(dragging)pan=[dragging[2]+e.clientX-dragging[0],dragging[3]+e.clientY-dragging[1]];
 else if(e.pointerType!=="touch")pointer=localPoint(e);
};
canvas.onpointerup=e=>{
 if(!e.isPrimary)return;
 if(dragging&&Math.hypot(e.clientX-dragging[0],e.clientY-dragging[1])<4){
  choose(hitTest(paintedNodes,localPoint(e))?.p.id||"");
 }
 dragging=null;pointer=e.pointerType==="touch"?null:localPoint(e);
};
canvas.onpointercancel=()=>{dragging=null;pointer=null};
canvas.onpointerleave=()=>{pointer=null};
$("#reset").onclick=()=>{pan=[0,0];zoom=1};
$("#search").oninput=updatePanel;$("#filter").onchange=updatePanel;
$("#pause").onclick=()=>{paused=!paused;$("#pause").textContent=paused?"Resume view":"Pause view";$("#mode").textContent=paused?"PAUSED":"LIVE";if(!paused&&latest)present(latest)};
document.querySelector("nav").onclick=e=>{if(!e.target.dataset.view)return;view=e.target.dataset.view;document.querySelectorAll("nav button").forEach(b=>b.classList.toggle("active",b===e.target));changeView()};
async function stream(){
 for(;;){
  try{
   const res=await fetch("/stream",{headers});if(!res.ok){$("#connection").textContent="ACCESS DENIED · OPEN CLI LINK";return}
   const reader=res.body.pipeThrough(new TextDecoderStream()).getReader();let buffer="";
   for(;;){const {value,done}=await reader.read();if(done)break;buffer+=value;let i;
    while((i=buffer.indexOf("\n\n"))>=0){const msg=buffer.slice(0,i);buffer=buffer.slice(i+2);if(msg.startsWith("data: ")){latest=JSON.parse(msg.slice(6));$("#connection").textContent="● CONNECTED";if(!paused&&view!=="rewind"){present(latest);}}}
   }
  }catch{}$("#connection").textContent="RECONNECTING";await new Promise(r=>setTimeout(r,2000));
 }
}
stream();
let archive=[], playback, request=0;
let reportTimer, reportGeneration=0;
async function api(path){const r=await fetch(path,{headers});if(!r.ok)throw Error("history unavailable");return r.json()}
async function showFrame(){
 const n=++request, row=archive[Number($("#cursor").value)];
 if(!row)return;
 try{const f=await api("/frame?"+row.id);if(n!==request||view!=="rewind")return;
  if(!f)throw Error("expired");
  nodes.clear();present(f);$("#older").disabled=archive.length<600;$("#timestamp").textContent=new Date(f.time*1000).toLocaleString()+" · "+f.events.length+" observed changes";
  $("#details").hidden=false;$("#details").textContent=f.events.length?f.events.map(e=>e.kind+"  "+e.name+(e.subject.includes("/")?"  PID "+e.subject.split("/")[1]:"")).join("\n"):"No process changes observed in this sample.";
 }catch{if(view==="rewind")$("#timestamp").textContent="Recorded frame unavailable"}
}
function stopPlayback(){clearInterval(playback);playback=null;$("#play").textContent="Play"}
async function changeView(){
 stopPlayback();request++;const historical=view==="rewind";
 $("#archive").hidden=!historical;$("#pause").disabled=historical;
 $("#mode").textContent=historical?"RECORDED":paused?"PAUSED":"LIVE";
 clearTimeout(reportTimer);
 reportGeneration++;
 if(["incidents","lab","recovery"].includes(view)){
  $("#details").textContent="Loading reports…";
  loadReports(view,reportGeneration);
 }
 if(!historical){if(latest)present(latest);else updateDetails();return}
 nodes.clear();frame=null;visible=[];$("#directory").replaceChildren();$("#inspect").replaceChildren();$("#subject").textContent="Select a process";
 $("#heading").textContent="Rewind";canvas.hidden=true;$("#details").hidden=false;$("#details").textContent="Loading recorded samples…";$("#metrics").textContent="";
 try{archive=await api("/history");if(view!=="rewind")return;$("#cursor").max=Math.max(0,archive.length-1);$("#cursor").value=archive.length-1;
  if(archive.length)await showFrame();else $("#details").textContent="No recorded samples available.";
 }catch{if(view==="rewind")$("#details").textContent="History unavailable. Check recording settings."}
}
$("#cursor").oninput=showFrame;
$("#play").onclick=()=>{if(playback){stopPlayback();return}if(!archive.length)return;
 if(+$("#cursor").value>=archive.length-1)$("#cursor").value=0;showFrame();$("#play").textContent="Stop";
 playback=setInterval(()=>{if(+$("#cursor").value>=archive.length-1){stopPlayback();return}$("#cursor").value=+$("#cursor").value+1;showFrame()},750);
};
async function loadReports(tab,generation,previous){
 if(generation!==reportGeneration)return;
 const target=$("#details");
 try{
  if(document.hidden)return;
  if(latest?.settings?.recording===false){
   target.textContent="History is disabled for this server. Start ./nexus-cli serve without --no-history to view saved reports.";
   return;
  }
  const rows=await api(tab==="incidents"?"/incidents":tab==="recovery"?"/audit":"/benchmarks");
  if(generation!==reportGeneration)return;
  const revision=rows.length+":"+rows[0]?.id+":"+rows.at(-1)?.id;
  if(revision===previous)return;
  previous=revision;
  target.replaceChildren(...rows.map(r=>{
   const entries=Object.entries(r).filter(([k])=>!["description","scenario","stage","time","id"].includes(k)).map(([k,v])=>[k.replaceAll("_"," "),v!==null&&typeof v==="object"?JSON.stringify(v,null,2):String(v)]);
   return panel("#"+r.id+" · "+(r.description||r.stage||r.scenario)+" · "+new Date(r.time*1000).toLocaleTimeString(),entries);
  }));
  if(!rows.length)target.textContent=tab==="lab"?"Run python3 -m nexus lab run broken-config in a terminal. Completed experiments appear here.":tab==="recovery"?"No fixture approvals or recovery actions recorded.":"No recorded reports.";

 }catch{
  previous=undefined;
  if(generation===reportGeneration)target.textContent="Report history unavailable. Retrying…";
 }finally{
  if(generation===reportGeneration)reportTimer=setTimeout(()=>loadReports(tab,generation,previous),2500);
 }
}

$("#older").onclick=async()=>{stopPlayback();if(!archive.length)return;
 const rows=await api("/history?"+archive[0].id);if(view!=="rewind")return;
 if(!rows.length){$("#older").disabled=true;return}
 archive=rows;$("#cursor").max=rows.length-1;$("#cursor").value=rows.length-1;await showFrame();
};

function panel(title,entries){
 const section=document.createElement("section"),heading=document.createElement("h3"),list=document.createElement("dl");
 section.className="report";heading.textContent=title;section.append(heading,list);
 for(const [k,v] of entries){const term=document.createElement("dt"),desc=document.createElement("dd");term.textContent=k;desc.textContent=v??"unavailable";list.append(term,desc)}
 return section;
}
