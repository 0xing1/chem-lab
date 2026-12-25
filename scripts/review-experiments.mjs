// Usage: node scripts/review-experiments.mjs INPUT_HTML NEW_REPORT_FOLDER
import fs from 'node:fs';
import { once } from 'node:events';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { chromium } from '@playwright/test';
const [source, out, reuseDir] = process.argv.slice(2);
if (!source || !out || fs.existsSync(out)) throw Error('Provide an HTML input and a new output directory.');
fs.mkdirSync(out, { recursive: true });
const file = name => join(out, name);
const hash = path => createHash('sha256').update(fs.readFileSync(path)).digest('hex');
const sourceHash = hash(source);
const fps = 30, viewport = { width:1440, height:900 };
const report = { sourceHash, viewport, fps, chapters:[], layouts:[], errors:[], prewarmed:true };
const write = (name,value) => fs.writeFileSync(file(name),JSON.stringify(value,null,2),{flag:'wx'});
const browser = await chromium.launch({ channel:'chrome',args:['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling','--disable-renderer-backgrounding'] });
const run = (bin, args) => {
  const result = spawnSync(bin,args,{windowsHide:true,encoding:'utf8'});
  if (result.status !== 0) throw Error(bin+' '+String(result.stderr||result.error).slice(-360));
  return result.stdout;
};
const probe = f => JSON.parse(run('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,avg_frame_rate,nb_frames:format=duration','-of','json',f]));
const encode = async (frames, name) => {
  if (!frames.length) throw Error('No capture '+name);
  const proc = spawn('ffmpeg',['-n','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-vf','format=yuv420p','-c:v','libx264','-threads','4','-preset','veryfast','-crf','16','-movflags','+faststart',file(name)],{windowsHide:true,stdio:['pipe','ignore','inherit']});
  const finish = once(proc,'close');let j=0;
  for (let i=0;i<=frames.at(-1).slot;i++) {
    if (j+1<frames.length && frames[j+1].slot<=i) j++;
    if (!proc.stdin.write(frames[j].data)) await once(proc.stdin,'drain');
  }
  proc.stdin.end();if((await finish)[0]!==0)throw Error('Encoding '+name);
  const info=probe(file(name));
  if (+info.streams[0].nb_frames!==frames.at(-1).slot+1 || info.streams[0].width!==viewport.width || info.streams[0].height!==viewport.height) throw Error('Invalid frames '+name);
  return info;
};
const values = gaps => {
  const a=[...gaps].sort((a,b)=>a-b);
  return { n:a.length, max:+(a.at(-1)||0).toFixed(2), p95:+(a[Math.floor(.95*(a.length-1))]||0).toFixed(2), over100:a.filter(x=>x>100).length };
};
let total=0;
try {
 const p=await browser.newPage({viewport,deviceScaleFactor:1,offline:true,locale:'zh-CN'});
 p.setDefaultTimeout(20000);
 p.on('pageerror',e=>report.errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('Shader Error'))report.errors.push(m.text().slice(0,220))});
 p.on('request',r=>{if(/^https?:/.test(r.url()))report.errors.push(r.url().slice(0,120))});
 await p.goto(pathToFileURL(resolve(source)).href);
 await p.locator('[data-vessel="beakerA"]').waitFor();
 const pick = p.getByLabel('选择实验场景');
 const choose=async id=>{
   if (await pick.inputValue()===id) await pick.selectOption('');
   await pick.selectOption(id);
 };
 const wait=ms=>p.waitForTimeout(ms);
 const runStep=p.locator('.run-reaction');
 const waitDone=async()=>{
   await p.locator('.operation-overlay').waitFor({state:'hidden',timeout:25000});
   await p.waitForFunction(()=>!document.querySelector('.run-reaction')?.textContent.includes('观察实验现象'),null,{timeout:20000});
   await p.locator('.decision-view').first().waitFor();
 };
 const btn=name=>p.getByRole('button',{name,exact:true});
 const shot=async(name,ms=1000)=>{await p.mouse.move(2,2);await wait(ms);await p.screenshot({path:file(name+'.png')})};
 await shot('free',2050);
 const ids=await pick.locator('option').evaluateAll(os=>os.map(o=>o.value).filter(Boolean));
 if(ids.length!==12)throw Error('Expected twelve experiments, got '+JSON.stringify(ids));
 await choose('thermal-gas-cascade');await btn('近看容器').click();await shot('thermal',1350);
 for (const w of [360,390,768,1024,1440]) {
   await p.setViewportSize({width:w,height:w===1440?900:844});await wait(850);
   const info=await p.evaluate(()=>{
    const r=document.querySelector('canvas').getBoundingClientRect();const a=document.querySelector('.run-reaction').getBoundingClientRect();
    const panel=document.querySelector('.side-panel');
    return {w:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,canvas:[r.width,r.height],actionBottom:a.bottom,inside:panel.scrollWidth-panel.clientWidth,visible:innerWidth<=900||a.bottom<=Math.min(innerHeight,panel.getBoundingClientRect().bottom)+1};
   });
   report.layouts.push(info);if(info.overflow>1||info.canvas[0]<225||info.canvas[1]<130||!info.visible)report.errors.push('layout '+JSON.stringify(info));
   if(w===390)await shot('mobile',350);
 }
 await btn('接口剖视').click();await shot('bore',1450);await btn('返回装置').click();await wait(1150);
 await choose('blue-hydroxide');await p.getByLabel('柔和暖灰白').click();await shot('warm',1200);await p.locator('.theme-toggle').click();await shot('dark',970);await p.getByLabel('冷调浅灰白').click();await shot('cool',850);
 // Warm the shader programs, preserving the actual experiment clock during capture.
 for(const id of ['blue-hydroxide','copper-concentrated-nitric','thermal-gas-cascade']){
  await choose(id);await wait(900);await runStep.click();await wait(740);await waitDone();await wait(470);
 }
 const cdp=await p.context().newCDPSession(p);
 for(const [index,id] of ids.entries()) {
  const saved = String(index+1).padStart(2,'0')+'-'+id;
  if(reuseDir && fs.existsSync(join(reuseDir,'audit.json')) && fs.existsSync(join(reuseDir,saved+'.json'))) {
    const previous=JSON.parse(fs.readFileSync(join(reuseDir,'audit.json'),'utf8'));
    const earlier=JSON.parse(fs.readFileSync(join(reuseDir,saved+'.json'),'utf8'));
    if(previous.sourceHash===sourceHash && !previous.errors.length && earlier.id===id &&
       earlier.sha256===hash(join(reuseDir,saved+'.mp4')) && earlier.actions.length && earlier.actions.every(a=>a.capture.max<90)) {
      for(const name of fs.readdirSync(reuseDir).filter(n=>n===saved+'.mp4'||(n.startsWith(id+'-')&&n.endsWith('.png'))))
        fs.copyFileSync(join(reuseDir,name),file(name),fs.constants.COPYFILE_EXCL);
      earlier.start=+(total/fps).toFixed(3); total+=earlier.frameCount;
      report.chapters.push(earlier);write(saved+'.json',earlier);continue;
    }
  }
  await choose(id);await btn('近看容器').click();await p.mouse.move(2,2);await wait(1550);
  const count=await p.locator('.scenario-step').count();
  const label=await p.locator('.experiment-panel h2').innerText();
  const title=String(index+1).padStart(2,'0')+'-'+id;
  if(!/^[a-z0-9-]+$/.test(title)||count<1)throw Error('Unexpected title or missing steps');
  const frames=[], times=[], actions=[];let first=0,active=true;
  const actionBox=await runStep.boundingBox();
  const panelBox=await p.locator('.side-panel').boundingBox();
  if(!actionBox||!panelBox||actionBox.y+actionBox.height>panelBox.y+panelBox.height+1)report.errors.push('first action below fold '+id);
  const now=()=>Math.max(0,(frames.at(-1)?.slot||0)/fps);
  const receive=({sessionId,metadata,data})=>{
    cdp.send('Page.screencastFrameAck',{sessionId}).catch(e=>{if(active)report.errors.push(e.message)});
    if(!active||!metadata.timestamp)return;
    const t=metadata.timestamp;if(!first)first=t;
    if(times.length&&t<times.at(-1))return;
    times.push(t);
    const slot=Math.round((t-first)*fps);
    if(slot<=(frames.at(-1)?.slot??-1))return;
    frames.push({slot,data:Buffer.from(data,'base64')});
  };
  cdp.on('Page.screencastFrame',receive);
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:viewport.width,maxHeight:viewport.height,everyNthFrame:1});
  await wait(1100);
  for(let i=0;i<count;i++) {
    await runStep.scrollIntoViewIfNeeded();await wait(200);
    const operation=(await runStep.innerText()).trim();
    await p.evaluate(()=>{const gaps=[];window.__measured=gaps;window.__record=true;let prev=performance.now();function sample(){const at=performance.now();gaps.push(at-prev);prev=at;if(window.__record)requestAnimationFrame(sample)}requestAnimationFrame(sample)});
    const start=now();await runStep.click();await p.mouse.move(2,2);
    await p.locator('.operation-overlay').waitFor({state:'visible',timeout:6000});await waitDone();
    const end=now();const raf=await p.evaluate(()=>{window.__record=false;return window.__measured});
    const result=(await p.locator('.decision-view').first().innerText()).trim();
    if(!result || await p.locator('.decision-view.is-unknown,.model-load-error').count())throw Error('Missing outcome '+id);
    if (end <= start || raf.length < 2) throw Error('Missing animation '+id+' '+operation);
    actions.push({operation,start,end,result,raf:values(raf)});await wait(1350);
  }
  active=false;await cdp.send('Page.stopScreencast');cdp.off('Page.screencastFrame',receive);
  const gaps=times.slice(1).map((t,i)=>({a:times[i]-first,b:t-first,ms:(t-times[i])*1000}));
  for(const act of actions){act.capture=values(gaps.filter(g=>g.b>act.start&&g.a<act.end).map(g=>g.ms));act.held=frames.slice(1).reduce((s,f,i)=>s+Math.max(0,Math.min(f.slot,Math.floor(act.end*fps)+1)-Math.max(frames[i].slot+1,Math.ceil(act.start*fps))),0)}
  if (!frames.length) throw Error('no frame data for '+id);
  const info=await encode(frames,title+'.mp4');const frameCount=+info.streams[0].nb_frames;
  const chapter={label,id,title,start:+(total/fps).toFixed(3),actions,frameCount,held:frameCount-frames.length,gaps:values(gaps.map(x=>x.ms)),sha256:hash(file(title+'.mp4'))};
  report.chapters.push(chapter);write(title+'.json',chapter);total+=frameCount;
  const frame=(sec,name)=>run('ffmpeg',['-n','-loglevel','error','-ss',sec.toFixed(3),'-i',file(title+'.mp4'),'-frames:v','1','-update','1',file(name+'.png')]);
  for(const [i,a]of actions.entries()) {
    frame(a.start+(a.end-a.start)*(id==='thermal-gas-cascade'?.58:.56),id+'-'+(i+1)+'-during');frame(a.end+.62,id+'-'+(i+1)+'-after');
  }
  console.log(id,actions.length,frameCount,chapter.held);
 }
 const list=report.chapters.map(c=>"file '"+c.title+".mp4'").join('\n');
 fs.writeFileSync(file('clips.txt'),list+'\n',{flag:'wx'});
 run('ffmpeg',['-loglevel','error','-n','-f','concat','-safe','0','-i',file('clips.txt'),'-c','copy','-movflags','+faststart',file('all-experiments.mp4')]);
 report.movie=probe(file('all-experiments.mp4'));
 if(+report.movie.streams[0].nb_frames!==total||Math.abs(+report.movie.format.duration-total/fps)>.2||hash(source)!==sourceHash)throw Error('Movie validation failed');
 run('ffmpeg',['-xerror','-loglevel','error','-i',file('all-experiments.mp4'),'-f','null','-']);
 report.movieHash=hash(file('all-experiments.mp4'));
}finally{await browser.close();write('audit.json',report)}
if(report.errors.length)throw Error(report.errors.slice(0,3).join(' '));
