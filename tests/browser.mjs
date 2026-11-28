// End-to-end test using Chrome's private DevTools pipe and a disposable profile.
import {spawn} from "node:child_process";
import {mkdtemp,rm,mkdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {once} from "node:events";
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
const dir=await mkdtemp(join(tmpdir(),"nexus-browser-"));
const server=spawn("python3",["-u","-m","nexus","serve","--interval","0.5"],{env:{...process.env,XDG_STATE_HOME:dir},stdio:["ignore","pipe","inherit"]});
let chrome;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(f){for(let i=0;i<100;i++){const result=await f();if(result)return result;await delay(100)}throw Error("condition timed out")}
const deadline=setTimeout(()=>{server.kill("SIGTERM");chrome?.kill();process.exitCode=1},30000);
try{
 const [line]=await once(server.stdout,"data");
 const url=line.toString().trim().split(" ").at(-1);
 const base=url.split("#")[0], auth={Authorization:"Bearer "+url.split("#")[1]};
 assert.equal((await fetch(base+"stream")).status,403);
 assert.equal((await fetch(base+"../etc/passwd",{headers:auth})).status,404);
 assert.equal((await fetch(base+"frame?bogus",{headers:auth})).status,400);
 assert.equal((await fetch(base+"repair",{headers:auth,method:"POST"})).status,501);
 const disconnected=new AbortController();
 const streamed=await fetch(base+"stream",{headers:auth,signal:disconnected.signal});
 assert.equal(streamed.status,200);disconnected.abort();
 chrome=spawn("google-chrome",["--headless","--disable-background-networking","--disable-component-update","--disable-sync","--no-first-run","--no-default-browser-check","--disable-extensions","--window-size=1360,900","--user-data-dir="+join(dir,"browser"),"--remote-debugging-pipe","about:blank"],{stdio:["ignore","ignore","ignore","pipe","pipe"]});
 let seq=0,buffer="";const pending=new Map();
 chrome.stdio[4].setEncoding("utf8");chrome.stdio[4].on("data",s=>{buffer+=s;let i;while((i=buffer.indexOf("\0"))>=0){const m=JSON.parse(buffer.slice(0,i));buffer=buffer.slice(i+1);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}}});
 function call(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{pending.set(id,m=>m.error?reject(Error(m.error.message)):resolve(m.result));chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+"\0")})}
 const {targetInfos}=await call("Target.getTargets");
 const {sessionId}=await call("Target.attachToTarget",{targetId:targetInfos.find(t=>t.type==="page").targetId,flatten:true});
 const page=(m,p)=>call(m,p,sessionId);
 const js=async expression=>(await page("Runtime.evaluate",{expression,returnByValue:true})).result.value;
 await page("Page.navigate",{url});
 await until(()=>js("document.querySelector('#connection')?.textContent.includes('CONNECTED')"));
 await js("document.querySelector('#directory button').click()");
 assert.notEqual(await js("document.querySelector('#subject').textContent"),"Select a process");
 await js("document.querySelector('#pause').click()");assert.equal(await js("document.querySelector('#mode').textContent"),"PAUSED");
 const point=await until(()=>js(`(() => {
  const node=paintedNodes.find(n=>!n.end && n.p.id!==selected);
  if(!node)return null;
  const box=canvas.getBoundingClientRect();
  return {x:box.left+node.x,y:box.top+node.y};
 })()`));
 await page("Input.dispatchMouseEvent",{type:"mouseMoved",...point});
 await until(()=>js("canvas.style.cursor==='pointer'"));
 const prior=await js("selected");
 await page("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,...point});
 await page("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,...point});
 assert.notEqual(await js("selected"),prior);
 await page("Input.dispatchMouseEvent",{type:"mouseWheel",deltaX:0,deltaY:-300,...point});
 await until(()=>js("zoom>1"));
 assert.ok(await js("Math.abs((pointer.x-canvas.clientWidth/2-pan[0])/zoom-(pointer.x-canvas.clientWidth/2))<0.01"));
 await js("document.querySelector('#reset').click()");
 await js("document.querySelector('#pause').click()");
 const child=spawn("sleep",["2"]);await until(()=>js("frame.processes.some(p=>p.pid==="+child.pid+")"));
 await once(child,"exit");await until(()=>js("!frame.processes.some(p=>p.pid==="+child.pid+")"));
 await js("document.querySelector('[data-view=network]').click()");
 assert.match(await js("document.querySelector('#details').textContent"),/Receive/);
 await js("document.querySelector('[data-view=universe]').click()");
 await js("document.querySelector('[data-view=rewind]').click()");
 await until(()=>js("archive.length>1 && document.querySelector('#timestamp').textContent.includes('observed changes')"));
 await js("document.querySelector('#cursor').value=0;document.querySelector('#cursor').dispatchEvent(new Event('input'))");
 await until(()=>js("frame.time===archive[0].time"));
 await js("document.querySelector('#play').click()");await until(()=>js("frame.time>archive[0].time"));
 await js("document.querySelector('[data-view=universe]').click()");
 await js("document.querySelector('#search').value='python';document.querySelector('#search').dispatchEvent(new Event('input'))");
 assert.ok(await js("visible.every(p=>p.name.toLowerCase().includes('python'))"));
 await js("document.querySelector('#search').value='';document.querySelector('#search').dispatchEvent(new Event('input'))");
 assert.equal(await js("getComputedStyle(document.querySelector('#details')).display"),"none");
 await js("document.querySelector('[data-view=settings]').click()");
 assert.match(await js("document.querySelector('#details').textContent"),/Sample interval/);
 await js("document.querySelector('[data-view=universe]').click()");
 await js("document.querySelector('[data-view=lab]').click()");
 await until(()=>js("document.querySelector('#details').innerText.includes('Completed experiments appear here')"));
 const experiment=spawn("./nexus-cli",["lab","run","broken-config","--dry-run"],{env:{...process.env,XDG_STATE_HOME:dir},stdio:"ignore"});
 assert.equal((await once(experiment,"exit"))[0],0);
 await until(()=>js("document.querySelector('#details .report h3')?.innerText.includes('broken-config')"));
 assert.ok(await js("document.querySelector('#details').innerText.includes('dry run')"));
 await js("document.querySelector('[data-view=universe]').click()");
 const costs=[],collection=[];
 for(let i=0;i<12;i++){await delay(200);costs.push(await js("drawMs"));collection.push(await js("frame.collection_ms"))}
 if(process.argv.includes("--capture")){
  await writeFile("benchmarks/browser-sample.json",JSON.stringify({headless:true,observations:costs.length,process_count:await js("frame.processes.length"),canvas_submission_ms:costs,latest_collection_ms:collection},null,2)+"\n");
  await mkdir("docs",{recursive:true});const {data}=await page("Page.captureScreenshot",{format:"png"});
  await writeFile("docs/kernelverse.png",Buffer.from(data,"base64"));
 }
 console.log("PASS live updates, authorization, disconnect, process lifecycle, selection, search, pause, network, history playback and settings; last canvas draw ms =",await js("drawMs"));
 chrome.stdio[3].end();
}finally{
 clearTimeout(deadline);server.kill("SIGTERM");
 if(chrome&&chrome.exitCode===null&&chrome.signalCode===null){await Promise.race([once(chrome,"exit"),delay(1500)]);if(chrome.exitCode===null)chrome.kill()}
 await rm(dir,{recursive:true,force:true,maxRetries:3});
}
