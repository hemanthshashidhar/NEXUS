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
 const rows=p?[["PID",p.pid],["Parent PID",p.parent],["CPU · 1 core",fmt(p.cpu,"%")],["Resident",mib(p.rss)],["Threads",p.threads],["State",p.state]]:[];
 $("#inspect").replaceChildren(...rows.flatMap(([k,v])=>["dt","dd"].map((tag,i)=>{const el=document.createElement(tag);el.textContent=i?v:k;return el})));
 $("#directory").replaceChildren(...visible.slice(0,100).map(p=>{const b=document.createElement("button");b.textContent=p.name;const s=document.createElement("span");s.textContent=p.pid;b.append(s);b.onclick=()=>choose(p.id);return b}));
 $("#count").textContent=visible.length+" processes";
}
function present(f){
 frame=f;
 const ids=new Set(f.processes.map(p=>p.id)), now=performance.now();
 for(const [id,n] of nodes){if(!ids.has(id)){if(!n.end)n.end=now;else if(now-n.end>800)nodes.delete(id)}}
 const byPid=new Map(f.processes.map(p=>[p.pid,p]));
 for(const p of f.processes){
  let ancestor=p, parent=byPid.get(p.parent);
  for(let depth=0;parent&&parent.pid>2&&depth<12;depth++){ancestor=parent;parent=byPid.get(parent.parent)}
  const axis=hash(ancestor.id)/4294967296*Math.PI*2;
  const angle=axis+(hash(p.id+"a")/4294967296-.5)*.95;
  const radius=.13+.79*Math.sqrt(hash(p.id+"r")/4294967296);
  const n=nodes.get(p.id)||{born:now};Object.assign(n,{p,angle,radius,end:0});nodes.set(p.id,n);
 }
 updatePanel();
 $("#metrics").textContent="CPU  "+fmt(f.cpu,"%")+"     /     AVAILABLE MEMORY  "+(f.memory?mib(f.memory.MemAvailable):"unavailable")+"     /     COLLECTOR  "+fmt(f.collection_ms," ms")+"     /     "+new Date(f.time*1000).toLocaleTimeString();
 updateDetails();
}
function updateDetails(){
 if(!frame)return;
 const labels={universe:"Kernelverse",network:"Network",system:"System intelligence",rewind:"Rewind",incidents:"Incident investigation",lab:"Chaos lab",recovery:"Recovery center"};
 $("#heading").textContent=labels[view];
 const visual=["universe","rewind"].includes(view);
 canvas.hidden=!visual;$("#details").hidden=visual;
 $("#sceneLabel").textContent=visual?"PROCESS CONSTELLATION":labels[view].toUpperCase();
 if(view==="network")$("#details").textContent=(frame.network||[]).map(n=>n.name+"\n  Receive  "+fmt(n.rates?.[0]," B/s")+"    Transmit  "+fmt(n.rates?.[1]," B/s")).join("\n\n")||"Network statistics unavailable";
 if(view==="system")$("#details").textContent=JSON.stringify({cpu_percent:frame.cpu,memory_bytes:frame.memory,root_filesystem_bytes:frame.disk,load:frame.load,pressure_avg10_percent:frame.pressure,device_bytes_per_second:frame.io,collector_errors:frame.errors,skipped_processes:frame.skipped,canvas_draw_ms:drawMs},null,2);
}
function paint(t){
 requestAnimationFrame(paint);
 if(document.hidden||canvas.hidden||!frame||t-lastPaint<(nodes.size>400?66:33))return;
 lastPaint=t;const start=performance.now(), w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio,1.5);
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
 ctx.setTransform(d,0,0,d,0,0);ctx.fillStyle="#0a151c";ctx.fillRect(0,0,w,h);
 const cx=w/2+pan[0],cy=h/2+pan[1],scale=Math.min(w*.46,h*.54)*zoom;
 const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,scale*1.1);
 glow.addColorStop(0,frame.incidents?.length?"#51372a":frame.pressure?.memory?.some>5?"#412b28":"#163336");glow.addColorStop(1,"#0a151c");ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 ctx.lineWidth=1;ctx.strokeStyle="#284044";
 for(const r of [.2,.4,.6,.8,1]){ctx.beginPath();ctx.ellipse(cx,cy,scale*r,scale*r*.83,-.18,0,2*Math.PI);ctx.stroke()}
 for(let i=0;i<72;i++){const a=i*Math.PI/36;ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*scale,cy+Math.sin(a)*scale*.83);ctx.lineTo(cx+Math.cos(a)*scale*(i%6?1.009:1.035),cy+Math.sin(a)*scale*.83*(i%6?1.009:1.035));ctx.stroke()}
 const display=new Set(visible.slice(0,1200).map(p=>p.id));display.add(selected);
 const points=[],parents=new Map();
 for(const n of nodes.values()){
  if(n.end?t-n.end>800:!display.has(n.p.id))continue;
  const a=n.angle+.018*Math.sin((paused?frame.time:t/1000)*.7+n.angle)*Math.min(n.p.cpu||0,100)/100;
  n.x=cx+Math.cos(a)*scale*n.radius;n.y=cy+Math.sin(a)*scale*n.radius*.83;
  points.push(n);if(!n.end)parents.set(n.p.pid,n);
 }
 ctx.strokeStyle="#335357";ctx.beginPath();
 for(const n of points){const p=parents.get(n.p.parent);if(p){ctx.moveTo(n.x,n.y);ctx.lineTo(p.x,p.y)}}ctx.stroke();
 for(const n of points){
  const active=n.p.cpu>1, focus=n.p.id===selected;
  const r=2+Math.min(7,Math.sqrt(n.p.rss/67108864));
  ctx.globalAlpha=n.end?Math.max(0,1-(t-n.end)/800):Math.min(1,.3+(t-n.born)/500);
  ctx.fillStyle=focus?"#fff":active?"#d3fb81":"#78bcb7";
  ctx.beginPath();ctx.arc(n.x,n.y,r,0,7);ctx.fill();
  if(active||focus){ctx.strokeStyle=focus?"#fff":"#88a552";ctx.beginPath();ctx.arc(n.x,n.y,r+4,0,7);ctx.stroke()}
  if(focus){ctx.font="12px monospace";ctx.fillText(n.p.name,n.x+r+7,n.y-5)}
 }
 ctx.globalAlpha=1;drawMs=+(performance.now()-start).toFixed(2);
}
requestAnimationFrame(paint);
canvas.onwheel=e=>{e.preventDefault();zoom=Math.max(.4,Math.min(4,zoom*Math.exp(-e.deltaY*.001)))};
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);dragging=[e.clientX,e.clientY,...pan]};
canvas.onpointermove=e=>{if(dragging)pan=[dragging[2]+e.clientX-dragging[0],dragging[3]+e.clientY-dragging[1]]};
canvas.onpointerup=e=>{
 if(dragging&&Math.hypot(e.clientX-dragging[0],e.clientY-dragging[1])<4){
  const box=canvas.getBoundingClientRect();let best=15, id="";
  for(const n of nodes.values()){if(n.end||!matches(n.p))continue;const dist=Math.hypot(n.x-e.clientX+box.left,n.y-e.clientY+box.top);if(dist<best){best=dist;id=n.p.id}}
  if(id)choose(id);
 }dragging=null;
};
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
    while((i=buffer.indexOf("\n\n"))>=0){const msg=buffer.slice(0,i);buffer=buffer.slice(i+2);if(msg.startsWith("data: ")){latest=JSON.parse(msg.slice(6));$("#connection").textContent="● CONNECTED";if(!paused&&view!=="rewind")present(latest)}}
   }
  }catch{}$("#connection").textContent="RECONNECTING";await new Promise(r=>setTimeout(r,2000));
 }
}
stream();
let archive=[], playback, request=0;
async function api(path){const r=await fetch(path,{headers});if(!r.ok)throw Error("history unavailable");return r.json()}
async function showFrame(){
 const n=++request, row=archive[Number($("#cursor").value)];
 if(!row)return;
 try{const f=await api("/frame?"+row.id);if(n!==request||view!=="rewind")return;
  if(!f)throw Error("expired");
  nodes.clear();present(f);$("#timestamp").textContent=new Date(f.time*1000).toLocaleString()+" · "+f.events.length+" observed changes";
  $("#details").hidden=false;$("#details").textContent=f.events.length?f.events.map(e=>e.kind+"  "+e.name+"  PID "+e.subject.split("/")[1]).join("\n"):"No process changes observed in this sample.";
 }catch{if(view==="rewind")$("#timestamp").textContent="Recorded frame unavailable"}
}
function stopPlayback(){clearInterval(playback);playback=null;$("#play").textContent="Play"}
async function changeView(){
 stopPlayback();request++;const historical=view==="rewind";
 $("#archive").hidden=!historical;$("#pause").disabled=historical;
 $("#mode").textContent=historical?"RECORDED":paused?"PAUSED":"LIVE";
 if(["incidents","lab","recovery"].includes(view))loadReports(view);
 if(!historical){if(latest&&!paused)present(latest);else updateDetails();return}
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
async function loadReports(tab){
 const target=$("#details");target.textContent="Loading reports…";
 try{const rows=await api(tab==="incidents"?"/incidents":tab==="recovery"?"/audit":"/benchmarks");
  if(view!==tab)return;
  target.textContent=rows.map(r=>new Date(r.time*1000).toLocaleString()+"   #"+r.id+"\n"+(r.description||r.scenario||r.stage)+"\n"+JSON.stringify(r,null,2)).join("\n\n")||(tab==="lab"?"Run python3 -m nexus lab run broken-config in a terminal. Completed experiments appear here.":tab==="recovery"?"No fixture approvals or recovery actions recorded.":"No recorded reports.");
 }catch{if(view===tab)target.textContent="Report history unavailable."}
}
