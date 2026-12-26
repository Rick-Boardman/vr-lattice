import assert from "node:assert/strict";
import {chromium} from "playwright";
import {frames} from "@rb/halo/testing/hud-pointing.mjs";
import {serve} from "./serve.mjs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {mkdir} from "node:fs/promises";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const {server,origin}=await serve(root);
const browser=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800},colorScheme:"dark"});const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("response",r=>{if(r.status()>=400)errors.push(r.status()+" "+new URL(r.url()).pathname);});
 await page.goto(origin+"/examples/graph/");
 await page.waitForFunction(()=>!!globalThis.__latticeExample);
 await page.waitForTimeout(1200);
 const stats=await page.evaluate(()=>({nodes:globalThis.__latticeExample.graph.nodes.length,edges:globalThis.__latticeExample.graph.edges.length,calls:globalThis.__latticeExample.ctx.renderer.info.render.calls}));
 if(stats.nodes!==3||stats.edges!==2||stats.calls<1)throw new Error("Graph did not render");
 await mkdir(path.join(root,"dist/shots"),{recursive:true});
 async function assertScenePixels(target, expected) {
  // Sample several open areas of the composited viewport, not the Three.js state.
  for (const [x,y] of [[640,160],[32,600],[1248,600]]) {
   const png=await target.screenshot({clip:{x,y,width:1,height:1}});
   const rgba=await target.evaluate(async url=>{
    const img=new Image(); img.src=url; await img.decode();
    const c=new OffscreenCanvas(1,1).getContext("2d"); c.drawImage(img,0,0);
    return [...c.getImageData(0,0,1,1).data];
   },"data:image/png;base64,"+png.toString("base64"));
   assert.deepEqual(rgba,[...expected,255],`Scene background pixel (${x},${y})`);
  }
 }
 const freshLight=await browser.newPage({viewport:{width:1280,height:800},colorScheme:"light"});
 await freshLight.goto(origin+"/examples/graph/");
 await freshLight.waitForFunction(()=>globalThis.__latticeExample?.ctx.renderer.info.render.calls>0);
 const lightState=await freshLight.evaluate(()=>{const c=globalThis.__latticeExample.ctx;return [c.panelTheme,c.scene.background.getHex(),c.scene.fog.color.getHex()];});
 assert.deepEqual(lightState,["light",0xe7edf5,0xe7edf5]);
 await assertScenePixels(freshLight,[231,237,245]);
 const compatibility=await freshLight.evaluate(async()=>{
  const [{createGraphSceneContext},THREE]=await Promise.all([import("/src/graph/index.js"),import("three")]);
  const colors=c=>[c.scene.background.getHex(),c.scene.fog?.color.getHex()??null,c.scene.fog?.near??null,c.scene.fog?.far??null];
  const opts={background:0x08131d,fogColor:0x0a0e27,fogNear:23,fogFar:102};
  const boot=(theme,scene)=>createGraphSceneContext({THREE,canvas:document.createElement("canvas"),hud:{theme},scene});
  const custom=boot({key:"business",titleBarColor:0x506070},opts);
  const defaultContext=boot(undefined,opts);
  const noFog=boot("light",{...opts,fog:false});
  try {
   const before=colors(custom),legacy=colors(defaultContext);
   custom.setPanelTheme("light"); noFog.setPanelTheme("dark");
   return {before,legacy,optedIn:colors(custom),noFog:colors(noFog)};
  } finally { custom.dispose(); defaultContext.dispose(); noFog.dispose(); }
 });
 const legacy=[0x08131d,0x0a0e27,23,102];
 assert.deepEqual(compatibility,{before:legacy,legacy,optedIn:[0xe7edf5,0xe7edf5,23,102],noFog:[0x0a1320,null,null,null]});
 await freshLight.close();
 await assertScenePixels(page,[10,19,32]);
 const snapshot = () => page.evaluate(() => {
  const ex = globalThis.__latticeExample, {ctx} = ex, hud = ctx.hudSystem.hud;
  const windows = Object.entries(hud.ui.windows).filter(([,w]) => w.y >= 0).map(([key,w]) => ({key,x:w.x,y:w.y,w:w.w,h:w.collapsed?28:w.h,collapsed:w.collapsed}));
  ctx.camera.updateWorldMatrix(true,false);
  const nodes = [...ex.meshes].map(([id,mesh]) => {
   const p = mesh.position.clone().project(ctx.camera);
   return {id,x:(p.x+1)*hud.layoutW/2,y:(1-p.y)*hud.layoutH/2,z:p.z};
  });
  return {width:hud.layoutW,height:hud.layoutH,windows,nodes,area:ex.getGraphViewport(),selected:ex.getSelectedId(),yaw:ctx.look.getYaw(),pitch:ctx.look.getPitch(),roll:ctx.look.state.roll,position:ctx.rig.player.position.toArray()};
 });
 function checkLayout(state,label) {
  for(const w of state.windows) assert(w.x>=0 && w.y>=0 && w.x+w.w<=state.width+1 && w.y+w.h<=state.height+1, `${label}: ${w.key} outside viewport`);
  for(let i=0;i<state.windows.length;i++) for(let j=i+1;j<state.windows.length;j++) {
   const a=state.windows[i],b=state.windows[j];
   assert(!(a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y),`${label}: ${a.key} overlaps ${b.key}`);
  }
  for(const n of state.nodes) {
   assert(n.z>-1 && n.z<1 && n.x>=state.area.x && n.x<=state.area.x+state.area.w && n.y>=state.area.y && n.y<=state.area.y+state.area.h,`${label}: ${n.id} not framed`);
   assert(!state.windows.some(w=>n.x>=w.x&&n.x<=w.x+w.w&&n.y>=w.y&&n.y<=w.y+w.h),`${label}: ${n.id} obscured`);
  }
  console.log(`PASS ${label}: panels in bounds, no overlaps, graph visible`);
 }
 async function clickToolbar(index) {
  // Wait for the desktop HUD to follow the camera even on slow software renderers.
  await frames(page,2);
  const w=(await snapshot()).windows.find(w=>w.key==="hotbar");
  await page.mouse.click(w.x+w.w*(index+0.5)/4,w.y+w.h/2);
  await frames(page,3);
 }
 let state=await snapshot();
 checkLayout(state,"desktop");
 assert(!state.windows.find(w=>w.key==="help").collapsed,"Desktop Help should be open");
 assert(!state.windows.some(w=>["debug","chat","status","selection"].includes(w.key)),"Unexpected startup panels");
 assert.deepEqual(await page.evaluate(()=>globalThis.__latticeExample.labels.map(l=>l.userData.textMesh.text)),["Input","Transform","Output"]);
 await page.screenshot({path:path.join(root,"dist/shots/graph.png")});
 let node=state.nodes.find(n=>n.id==="transform");
 const initialPose=state;
 await page.mouse.move(node.x,node.y);
 await page.mouse.down({button:"right"});
 await page.mouse.move(node.x+85,node.y+45,{steps:5});
 await page.mouse.up({button:"right"});
 await frames(page,2);
 const pan=await snapshot();
 assert(pan.position[0]<initialPose.position[0] && pan.position[1]>initialPose.position[1]);
 assert.deepEqual([pan.yaw,pan.pitch,pan.roll,pan.selected,pan.position[2]],
   [initialPose.yaw,initialPose.pitch,initialPose.roll,initialPose.selected,initialPose.position[2]]);
 await page.mouse.wheel(0,-100);
 await frames(page,3);
 const zoom=await snapshot();
 assert(zoom.position[2]<pan.position[2]);
 assert.deepEqual(zoom.position.slice(0,2),pan.position.slice(0,2));
 await page.keyboard.press("Home");
 await frames(page,2);
 assert((await snapshot()).position.every((v,i)=>Math.abs(v-initialPose.position[i])<1e-9),"Home restores the fitted camera");
 await page.mouse.click(node.x,node.y);
 await page.waitForTimeout(100);
 state=await snapshot();
 assert.equal(state.selected,"transform");
 assert(state.windows.some(w=>w.key==="selection"));
 assert(await page.evaluate(()=>globalThis.__latticeExample.ctx.hudSystem.hud.ui.data.selectionLines.some(l=>l.text==="1 incoming / 1 outgoing")));
 checkLayout(state,"selected node");
 await page.screenshot({path:path.join(root,"dist/shots/graph-selected.png")});
 await page.screenshot({path:path.join(root,"dist/shots/graph-dark.png")});
 const switching = await page.evaluate(() => {
  const {ctx}=globalThis.__latticeExample, {hud}=ctx.hudSystem;
  const win=hud.ui.windows.selection;
  const position=()=>[win.x,win.y,win.w,win.h,win.scrollTop,win.collapsed];
  const before=position(); const order=[...hud.ui.order];
  const darkTitle=win.titleBarColor;
  ctx.setPanelTheme("light");
  return {before,after:position(),order,afterOrder:[...hud.ui.order],same:hud.ui.windows.selection===win,
   darkTitle,lightTitle:win.titleBarColor,scene:ctx.scene.background.getHex(),fog:ctx.scene.fog.color.getHex()};
 });
 assert(switching.same);
 assert.deepEqual(switching.before,switching.after);
 assert.deepEqual(switching.order,switching.afterOrder);
 assert.notEqual(switching.darkTitle,switching.lightTitle);
 assert.equal(switching.scene,0xe7edf5);
 assert.equal(switching.fog,0xe7edf5);
 assert.equal((await snapshot()).selected,"transform");
 await page.waitForTimeout(350);
 await assertScenePixels(page,[231,237,245]);
 await page.screenshot({path:path.join(root,"dist/shots/graph-light.png")});
 await page.evaluate(()=>globalThis.__latticeExample.ctx.setPanelTheme("dark"));
 await assertScenePixels(page,[10,19,32]);
 console.log("PASS legacy dark world overridden at Light startup and live switching");
 // A drag must rotate without acting as a click that changes selection.
 await page.mouse.move(650,550);await page.mouse.down();await page.mouse.move(710,575,{steps:4});await page.mouse.up();
 assert.equal((await snapshot()).selected,"transform");
 const turned=await snapshot();assert.notEqual(turned.yaw,0);
 await page.evaluate(()=>globalThis.__latticeExample.ctx.rig.player.position.x+=100);
 await clickToolbar(0);
 state=await snapshot();
 assert.equal(state.yaw,turned.yaw,"Fit must preserve the view angle");
 checkLayout(state,"Fit graph after moving away");
 await page.evaluate(()=>{const c=globalThis.__latticeExample.ctx;c.navigation.autoWalk=true;c.look.state.roll=0.5;c.look.applyLook();});
 await clickToolbar(1);
 state=await snapshot();
 assert(Math.abs(state.yaw)<1e-10);assert(Math.abs(state.pitch)<1e-10);assert(Math.abs(state.roll)<1e-10);
 assert.equal(await page.evaluate(()=>globalThis.__latticeExample.ctx.navigation.autoWalk),false);
 checkLayout(state,"Reset view");
 await clickToolbar(2);assert((await snapshot()).windows.find(w=>w.key==="help").collapsed);
 await clickToolbar(2);assert(!(await snapshot()).windows.find(w=>w.key==="help").collapsed);
 await clickToolbar(3);
 state=await snapshot();assert(state.windows.some(w=>w.key==="debug")&&state.windows.some(w=>w.key==="chat"));
 checkLayout(state,"desktop diagnostics");
 await clickToolbar(3);assert(!(await snapshot()).windows.some(w=>["debug","chat"].includes(w.key)));
 await page.setViewportSize({width:1280,height:390});await page.waitForTimeout(150);
 await clickToolbar(3);checkLayout(await snapshot(),"short desktop diagnostics");await clickToolbar(3);
 for(const viewport of [{width:390,height:844},{width:844,height:390},{width:320,height:568}]) {
  await page.setViewportSize(viewport);await page.waitForTimeout(150);
  state=await snapshot();checkLayout(state,`${viewport.width}x${viewport.height}`);
  assert(state.windows.find(w=>w.key==="help").collapsed);
  await clickToolbar(2);checkLayout(await snapshot(),"narrow Help expanded");
  await clickToolbar(3);checkLayout(await snapshot(),"narrow diagnostics");
  if(viewport.width===390)await page.screenshot({path:path.join(root,"dist/shots/graph-tools-mobile.png")});
  await clickToolbar(3);
  if(viewport.width===390)await page.screenshot({path:path.join(root,"dist/shots/graph-mobile.png")});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 }
 // Verify native touch selection in its own context, without mouse compatibility assumptions.
 const touch=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const phone=await touch.newPage();await phone.goto(origin+"/examples/graph/");
 await phone.waitForFunction(()=>!!globalThis.__latticeExample);
 await phone.waitForTimeout(150);
 node=await phone.evaluate(()=>{const {ctx,meshes}=globalThis.__latticeExample;const p=meshes.get("input").position.clone().project(ctx.camera);return {x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2};});
 await phone.touchscreen.tap(node.x,node.y);
 await phone.waitForFunction(()=>globalThis.__latticeExample.getSelectedId()==="input");
 await touch.close();
 await page.setViewportSize({width:1280,height:800});
 // Use the example import map without activating a second, 3D keyboard controller.
 await page.route("**/examples/graph/main.js",route=>route.fulfill({contentType:"text/javascript",body:""}));
 await page.goto(origin+"/examples/graph/?renderer=svg");
 await page.evaluate(async()=>{
   const {startDiagram}=await import("/src/graph/diagram.js");
   await startDiagram({title:"Test",source:async()=>({
     list:()=>[],load:()=>({nodes:[{id:"a",label:"First"},{id:"b",label:"Last"}],edges:[{from:"a",to:"b",label:"next"}]})
   })});
 });
 const card=page.locator(".diagram g[role=button]").first();
 const line=page.locator(".diagram polyline");
 const pane=await page.locator(".diagram article").boundingBox();
 const before=await card.boundingBox(),route=await line.getAttribute("points");
 const drag=async(x,y,dx,dy,button="left")=>{
   await page.mouse.move(x,y);await page.mouse.down({button});
   await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up({button});
 };
 await drag(before.x+40,before.y+40,45,75);
 const moved=await card.boundingBox();
 assert.ok(Math.abs(moved.y+moved.height/2-before.y-before.height/2-75)<1);
 assert.notEqual(await line.getAttribute("points"),route);
 await drag(pane.x+10,pane.y+10,32,41,"right");
 const panned=await card.boundingBox();
 assert.ok(Math.abs(panned.x+panned.width/2-before.x-before.width/2-77)<1);
 await page.mouse.move(panned.x+panned.width/2,panned.y+panned.height/2);
 await page.mouse.wheel(0,-180);
 await page.waitForFunction(w=>document.querySelector(".diagram g[role]").getBoundingClientRect().width>w,before.width);
 const zoomed=await card.boundingBox();
 assert.ok(Math.abs(zoomed.x+zoomed.width/2-panned.x-panned.width/2)<1);
 await card.press("ArrowDown");
 assert.ok((await card.boundingBox()).y>zoomed.y);
 await page.getByText("Reset layout",{exact:true}).click();
 assert.equal(await line.getAttribute("points"),route);
 const view=()=>page.locator(".diagram svg").getAttribute("viewBox");
 const pos=()=>card.getAttribute("transform");
 const start=await pos(),at=await card.boundingBox();
 await drag(at.x+40,at.y+40,28,18,"right");
 assert.equal(await pos(),start);
 assert.ok(Math.abs((await card.boundingBox()).x-at.x-28)<1);
 assert.equal(await page.locator(".actions").count(),0);
 await card.click({button:"right"});
 await page.getByText("Center card").waitFor();
 await page.keyboard.press("Escape");
 await drag(pane.x+5,pane.y+5,-28,-18,"middle");
 assert.ok(Math.abs((await card.boundingBox()).x-at.x)<1);
 const fitted=await view();
 await drag(pane.x+3,pane.y+3,pane.width-6,pane.height-6);
 assert.equal(await view(),fitted);
 const pressed=()=>page.locator(".diagram g[aria-pressed=true]").count();
 assert.equal(await pressed(),2);
 await card.click({modifiers:["Shift"]});
 assert.equal(await pressed(),1);
 await card.click({modifiers:["Shift"]});
 const last=page.locator(".diagram g[role=button]").last(),lastAt=await last.boundingBox();
 await drag(at.x+40,at.y+40,20,10);
 assert.ok(Math.abs((await last.boundingBox()).x-lastAt.x-20)<1);
 await page.keyboard.press("Control+z");
 assert.ok(Math.abs((await last.boundingBox()).x-lastAt.x)<1);
 await page.keyboard.press("Control+Shift+z");
 assert.ok(Math.abs((await last.boundingBox()).x-lastAt.x-20)<1);
 const clip=await page.evaluate(()=>{
   const clipboardData=new DataTransfer();
   document.activeElement.dispatchEvent(new ClipboardEvent("copy",{clipboardData,bubbles:true,cancelable:true}));
   return clipboardData.getData("text/plain");
 });
 assert.equal(clip.split("\n").length,2);
 const cdp=await page.context().newCDPSession(page);
 const fingers=(type,...points)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))});
 const cardBox=await card.boundingBox(),fixed=await pos();
 const cx=cardBox.x+cardBox.width/2,cy=cardBox.y+cardBox.height/2;
 await fingers("touchStart",[cx-40,cy],[cx+40,cy]);
 await fingers("touchMove",[cx-60+25,cy+18],[cx+60+25,cy+18]);
 await fingers("touchEnd");
 const enlarged=await card.boundingBox();
 assert.equal(await pos(),fixed);
 assert.ok(Math.abs(enlarged.width/cardBox.width-1.5)<.02);
 assert.ok(Math.abs(enlarged.x+enlarged.width/2-cx-25)<2);
 assert.ok(Math.abs(enlarged.y+enlarged.height/2-cy-18)<2);
 await page.keyboard.press("Escape");
 assert.equal(await pressed(),0);
 await page.keyboard.press("x");
 await page.waitForTimeout(100);
 assert.notEqual(await view(),fitted);
 await page.keyboard.press("s");
 await page.keyboard.press("Home");
 const stable=await view();
 await page.getByLabel("Find card").pressSequentially("wasdtgx");
 assert.equal(await view(),stable);
 if(errors.length)throw new Error(errors.join("\n"));
 console.log("PASS graph: rendering, labels, selection, Fit, Reset, Help, diagnostics, resize and touch",stats);
}finally{await browser.close();server.close();}
