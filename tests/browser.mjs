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
const deadline=setTimeout(()=>{server.kill("SIGINT");chrome?.kill();process.exitCode=1},30000);
try{
 const [line]=await once(server.stdout,"data");
 const url=line.toString().trim().split(" ").at(-1);
 const base=url.split("#")[0], auth={Authorization:"Bearer "+url.split("#")[1]};
 assert.equal((await fetch(base+"stream")).status,403);
 assert.equal((await fetch(base+"../etc/passwd",{headers:auth})).status,404);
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
 await js("document.querySelector('#pause').click()");
 const child=spawn("sleep",["2"]);await until(()=>js("frame.processes.some(p=>p.pid==="+child.pid+")"));
 await once(child,"exit");await until(()=>js("!frame.processes.some(p=>p.pid==="+child.pid+")"));
 await js("document.querySelector('[data-view=network]').click()");
 assert.match(await js("document.querySelector('#details').textContent"),/Receive/);
 await js("document.querySelector('[data-view=universe]').click()");
 if(process.argv.includes("--capture")){
  await mkdir("docs",{recursive:true});const {data}=await page("Page.captureScreenshot",{format:"png"});
  await writeFile("docs/kernelverse.png",Buffer.from(data,"base64"));
 }
 console.log("PASS live updates, authorization, process lifecycle, selection, pause and network view; last canvas draw ms =",await js("drawMs"));
 await call("Browser.close");
}finally{
 clearTimeout(deadline);server.kill("SIGINT");
 if(chrome&&chrome.exitCode===null&&chrome.signalCode===null){await Promise.race([once(chrome,"exit"),delay(1500)]);if(chrome.exitCode===null)chrome.kill()}
 await rm(dir,{recursive:true,force:true,maxRetries:3});
}
