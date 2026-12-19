// SPDX-License-Identifier: Apache-2.0
import dagre from "@dagrejs/dagre";

// Use private layout keys so user identifiers never become DOM ids or object keys.
export function layoutDiagram({nodes,edges,direction}){
  const graph=new dagre.graphlib.Graph({multigraph:true});
  graph.setGraph({rankdir:["BT","TB","LR","RL"].includes(direction)?direction:"LR",
    marginx:32,marginy:32,nodesep:32,ranksep:78});
  const keys=new Map();
  nodes.forEach((node,i)=>{
    const id=String(node.id);
    if(node.id==null||keys.has(id))throw Error("Missing or duplicate card "+id);
    keys.set(id,String(i));
    graph.setNode(String(i),{width:200,height:90});
  });
  edges.forEach(({from,to,label},i)=>{
    const a=keys.get(String(from)),b=keys.get(String(to));
    if(a===undefined||b===undefined)throw Error("Unknown endpoint "+from+" → "+to);
    graph.setEdge(a,b,label?{width:120,height:20,labelpos:"c"}:{},String(i));
  });
  if(nodes.length)dagre.layout(graph);
  return {width:graph.graph().width||280,height:graph.graph().height||150,
    nodes:nodes.map((node,i)=>({...node,...graph.node(String(i))})),
    edges:edges.map((edge,i)=>({...edge,...graph.edge(keys.get(String(edge.from)),keys.get(String(edge.to)),String(i))}))};
}

const css=`
.diagram{position:fixed;inset:0;background:#f3f6fa;color:#172f45;font:15px/1.4 system-ui;display:flex;flex-direction:column;touch-action:auto;text-align:left}
.diagram *{box-sizing:border-box;color-scheme:light}
.diagram header,.diagram nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 14px;background:white;border-bottom:1px solid #d6dfe6}
.diagram header{background:#113348;color:white}
.diagram header strong{font-size:19px;margin-right:auto}
.diagram header :is(select,a,button){color:#113348;border-color:transparent}
.diagram header a{background:#a5f1d8;text-decoration:none;font-weight:600}
.diagram :is(input,select,button,a,textarea){font:inherit;color:inherit;padding:8px 12px;border-radius:7px;border:1px solid #bbcbd7;background:white;min-width:0;max-width:100%}
.diagram :is(button,a,select){cursor:pointer;min-height:40px}
.diagram select{flex:1;max-width:360px}
.diagram input{width:155px}
.diagram button:hover,.diagram button[aria-pressed=true]{background:#d5f4ec}
.diagram section{display:grid;grid-template-columns:minmax(0,1fr) 300px;flex:1;min-height:0}
.diagram article,.diagram aside{overflow:auto;touch-action:pan-x pan-y pinch-zoom}
.diagram article{background:radial-gradient(#c7d3df 1px,transparent 1px) 0 0/18px 18px}
.diagram aside{padding:14px;background:white;border-left:1px solid #d6dfe6;overflow-wrap:anywhere}
.diagram aside button{display:block;width:100%;text-align:left;margin:5px 0}
.diagram aside input{width:100%;margin-bottom:6px}
.diagram aside>div:last-child:before{content:"Cards";display:block;margin:8px 0;font-weight:600;color:#007665}
.diagram aside h3{margin:0}
.diagram textarea{width:100%;height:180px;font:14px/1.5 monospace}
.diagram article{overflow:hidden;touch-action:none;user-select:none;cursor:crosshair}
.diagram .actions{position:fixed;display:grid;background:white;padding:5px;gap:4px;box-shadow:0 3px 16px #152d4655;border-radius:8px;z-index:20}
.diagram svg{display:block;width:100%;height:100%;touch-action:none}
.diagram g[role]{cursor:grab}
.diagram article.moving,.diagram article.moving g[role]{cursor:grabbing}
.diagram g[role]:is(:hover,:focus,[aria-pressed=true]) rect{stroke:#007665;stroke-width:3;fill:#e0faf3}
.diagram [role=status]{padding:6px 14px;overflow-wrap:anywhere;max-height:18vh;overflow:auto}
.diagram :focus-visible{outline:3px solid #1464bb;outline-offset:1px}
@media(max-width:720px){.diagram section{grid-template-columns:100%;grid-template-rows:minmax(0,1fr) 34%}.diagram header,.diagram nav{padding:6px;gap:4px}.diagram aside{padding:8px}.diagram input{width:116px}.diagram header strong{font-size:16px}}
@media(max-height:480px){.diagram section{grid-template-columns:minmax(0,1fr) 36%;grid-template-rows:100%}}
`;

function element(parent,tag,text,attrs={}){
  const node=tag==="svg"||parent instanceof SVGElement?
    document.createElementNS("http://www.w3.org/2000/svg",tag):document.createElement(tag);
  if(text!=null)node.textContent=text;
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
  parent.append(node);
  return node;
}
function button(parent,label,action){
  const node=element(parent,"button",label,{type:"button"});
  node.onclick=action;
  return node;
}
function clip(s,n){return s.length>n?s.slice(0,n-1)+"…":s;}
export function cardLines(text){
  const label=text.trim().replace(/\s+/g," ");
  if(label.length<=20)return [label];
  const space=label.lastIndexOf(" ",20);
  const cut=space>0?space:20;
  return [label.slice(0,cut),clip(label.slice(cut).trim(),20)];
}

/** Start the normal scene or the standalone document view before any GL imports. */
export async function startDiagram({title,scene,source}){
  const url=new URL(location.href);
  const svg=["svg","html"].includes(url.searchParams.get("renderer"));
  url.searchParams.set("renderer",svg?"3d":"svg");
  if(!svg){
    // A child window needs its original parent or opener to read host data.
    const hosted=window.parent!==window||!!window.opener;
    const link=element(document.body,"a","HTML / SVG",{href:url.href,target:hosted?"_self":"_blank",rel:"noopener",
      title:"Open saved documents. Save changes first."});
    if(hosted)link.onclick=()=>window.confirm("Switch to the saved diagram? Save any changes before leaving this view.");
    link.style.cssText="position:fixed;right:12px;bottom:12px;z-index:12;padding:9px 13px;border:1px solid #abc9cf;border-radius:9px;background:#102c40;color:white;font:600 14px system-ui";
    return scene();
  }
  const {createKeyboardTravel}=await import("@rb/halo/src/input/travel.js");
  const {bindSurfaceDrag}=await import("@rb/halo/src/navigation/surface-navigation.js");
  document.querySelector("canvas#c")?.remove();
  const root=element(document.body,"main",null,{class:"diagram"});
  element(root,"style",css);
  const header=element(root,"header");
  element(header,"strong",title);
  const select=element(header,"select",null,{"aria-label":"Document"});
  const refresh=button(header,"Refresh",()=>reload(select.value));
  const spatial=element(header,"a","3D / VR",{href:url.href});
  const nav=element(root,"nav");
  const search=element(nav,"input",null,{type:"search",placeholder:"Find card","aria-label":"Find card"});
  const section=element(root,"section");
  const pane=element(section,"article",null,{tabindex:0,"aria-label":"Scrollable diagram"});
  const aside=element(section,"aside");
  const editor=element(aside,"div"),detail=element(aside,"div"),list=element(aside,"div");
  const status=element(root,"div","Loading…",{role:"status"});
  let scale=1,drawing,model,revision=0,adapter;
  let left=0,top=0,drag=null,positions;
  const layouts=new Map(),groups=new Map(),cards=new Map(),routes=new Map();
  function camera(){
    if(!drawing)return;
    drawing.setAttribute("viewBox",[left,top,pane.clientWidth/scale,pane.clientHeight/scale].join(" "));
    pane.style.backgroundPosition=(-left*scale)+"px "+(-top*scale)+"px";
  }
  new ResizeObserver(camera).observe(pane);
  function size(value,x=pane.clientWidth/2,y=pane.clientHeight/2){
    if(!drawing)return;
    const next=Math.max(.04,Math.min(4,value));
    left+=x*(1/scale-1/next);
    top+=y*(1/scale-1/next);
    scale=next;
    camera();
  }
  function fit(){
    if(!drawing)return;
    let x=0,y=0,right=model.width,bottom=model.height;
    for(const n of model.nodes){
      x=Math.min(x,n.x-132);y=Math.min(y,n.y-77);
      right=Math.max(right,n.x+132);bottom=Math.max(bottom,n.y+77);
    }
    scale=Math.max(.001,Math.min(2,pane.clientWidth/(right-x),pane.clientHeight/(bottom-y)));
    left=(x+right-pane.clientWidth/scale)/2;
    top=(y+bottom-pane.clientHeight/scale)/2;
    camera();
  }
  button(nav,"−",()=>size(scale/1.25)).setAttribute("aria-label","Zoom out");
  button(nav,"+",()=>size(scale*1.25)).setAttribute("aria-label","Zoom in");
  button(nav,"Fit",fit);
  button(nav,"100%",()=>size(1));
  const past=[],future=[];
  const undo=button(nav,"Undo",()=>restore(past,future));
  const redo=button(nav,"Redo",()=>restore(future,past));
  function historyButtons(){
    undo.disabled=!past.length;
    redo.disabled=!future.length;
  }
  historyButtons();
  function remember(before){
    past.push(before);
    future.length=0;
    historyButtons();
  }
  function restore(from,to){
    if(!from.length||drag||touches.size)return;
    to.push(new Map(positions));
    const layout=from.pop();
    for(const n of model.nodes){
      const p=layout.get(n.id);
      move(n,p?.x??n.homeX,p?.y??n.homeY);
    }
    positions.clear();
    for(const [id,p] of layout)positions.set(id,p);
    historyButtons();
  }
  button(nav,"Reset layout",()=>{
    if(!model||drag||touches.size)return;
    if(positions.size)remember(new Map(positions));
    for(const n of model.nodes)move(n,n.homeX,n.homeY);
    positions.clear();
    fit();
  });
  pane.addEventListener("wheel",event=>{
    if(!drawing)return;
    event.preventDefault();
    if(drag)return;
    travel.stopZoom();
    const rect=pane.getBoundingClientRect();
    const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?rect.height:1);
    size(scale*Math.exp(-delta*.0018),event.clientX-rect.left,event.clientY-rect.top);
  },{passive:false});

  function move(n,x,y){
    n.x=x;n.y=y;
    positions.set(n.id,{x,y});
    groups.get(n).setAttribute("transform","translate("+x+" "+y+")");
    for(const update of routes.get(n))update();
  }
  const selected=new Set();
  const travel=createKeyboardTravel({manualPress:true,zoom:true,enabled:()=>!!drawing&&!drag&&!menu&&!touches.size});
  let menu,frame;
  function tick(dt=.016){
    frame=null;
    const {x,y}=travel.read(),zoom=travel.readZoom();
    if(!x&&!y&&!zoom)return;
    left+=x*400*dt/scale;top-=y*400*dt/scale;
    if(zoom){
      size(scale*Math.exp(zoom*dt));
      if(scale===4||scale===.04)travel.stopZoom();
    }else camera();
    const now=performance.now();
    frame=requestAnimationFrame(()=>tick(Math.min(.06,(performance.now()-now)/1000)));
  }
  function closeMenu(){
    menu?.remove();menu=null;
  }
  function actions(node,x,y){
    closeMenu();
    menu=element(root,"div",null,{class:"actions",role:"group","aria-label":"Diagram actions"});
    function action(label,run){
      button(menu,label,()=>{closeMenu();pane.focus();run();});
    }
    if(node)action("Center card",()=>choose(node,true));
    action("Fit diagram",fit);
    action("Clear selection",()=>choose(null));
    menu.style.left=Math.max(0,Math.min(x,innerWidth-menu.offsetWidth))+"px";
    menu.style.top=Math.max(0,Math.min(y,innerHeight-menu.offsetHeight))+"px";
    menu.firstChild.focus();
  }
  for(const type of ["pointerdown","focusin"])document.addEventListener(type,e=>{
    if(menu&&!menu.contains(e.target))closeMenu();
  },true);
  // A second contact takes ownership of the view. Roll back any tentative
  // card move and ignore the remaining finger until both have lifted.
  const touches=new Map();
  let pinch=null;
  function pair(){
    const [a,b]=touches.values();
    const r=pane.getBoundingClientRect();
    return {x:(a.x+b.x)/2-r.left,y:(a.y+b.y)/2-r.top,
      span:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  pane.onpointerdown=e=>{
    if(drawing&&e.pointerType==="touch"){
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(touches.size>1||pinch){
        e.preventDefault();
        if(drag)finish(true,true);
        pane.setPointerCapture(e.pointerId);
        if(touches.size===2)pinch=pair();
        return;
      }
    }
    if(drag||!drawing||![0,1,2].includes(e.button)||!e.isPrimary)return;
    travel.reset();
    const node=cards.get(e.target.closest("g[role=button]"));
    const mode=e.button===1?"middle":e.button===2?"pan":
      node&&!e.shiftKey?"move":e.pointerType==="touch"?"pan":"box";
    e.preventDefault();
    (node&&e.button===0?groups.get(node):pane).focus({preventScroll:true});
    pane.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,mode,node,button:e.button,extend:e.shiftKey,
      x:e.clientX,y:e.clientY,u:left,v:top};
    pane.classList.add("moving");
  };
  // Halo owns secondary-button and touch panning, including the drag threshold.
  const surface=bindSurfaceDrag({element:pane,touchPan:true,threshold:4,
    enabled:e=>drag?.mode==="pan"&&drag.id===e.pointerId,
    pan(dx,dy){drag.moved=true;left-=dx/scale;top-=dy/scale;camera();}
  });
  pane.onpointermove=e=>{
    if(touches.has(e.pointerId)){
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pinch){
        if(touches.size!==2)return;
        const next=pair();
        left+=(pinch.x-next.x)/scale;
        top+=(pinch.y-next.y)/scale;
        size(scale*next.span/pinch.span,next.x,next.y);
        pinch=next;
        return;
      }
    }
    if(!drag||drag.id!==e.pointerId||drag.mode==="pan")return;
    const dx=(e.clientX-drag.x)/scale,dy=(e.clientY-drag.y)/scale;
    if(!drag.moved&&Math.hypot(dx,dy)*scale<4)return;
    drag.moved=true;
    if(drag.mode==="middle"){left=drag.u-dx;top=drag.v-dy;camera();return;}
    if(drag.mode==="move"){
      drag.before??=new Map(positions);
      drag.origins??=Array.from(selected.has(drag.node)?selected:[drag.node],n=>[n,n.x,n.y]);
      for(const [n,x,y] of drag.origins)move(n,x+dx,y+dy);
      return;
    }
    const bounds=pane.getBoundingClientRect();
    const x=left+(Math.min(drag.x,e.clientX)-bounds.left)/scale;
    const y=top+(Math.min(drag.y,e.clientY)-bounds.top)/scale;
    drag.box??=element(drawing,"rect",null,{stroke:"#007665",fill:"#00766522","pointer-events":"none"});
    const width=Math.abs(dx),height=Math.abs(dy);
    for(const [key,value] of Object.entries({x,y,width,height}))drag.box.setAttribute(key,value);
    drag.hits=model.nodes.filter(n=>n.x+100>=x&&n.x-100<=x+width&&n.y+45>=y&&n.y-45<=y+height);
  };
  function finish(cancel,retainCapture=false){
    if(!drag)return;
    const d=drag;
    drag=null;surface.cancel();d.box?.remove();
    pane.classList.remove("moving");
    if(!retainCapture&&pane.hasPointerCapture(d.id))pane.releasePointerCapture(d.id);
    if(!cancel&&d.before)remember(d.before);
    if(cancel){
      for(const [n,x,y] of d.origins??[])move(n,x,y);
      if(d.before)for(const [n] of d.origins)if(!d.before.has(n.id))positions.delete(n.id);
      left=d.u;top=d.v;camera();
    }else if(d.hits){
      if(!d.extend)selected.clear();
      for(const n of d.hits)selected.add(n);
      showSelection();
    }else if(!d.moved&&d.button===2)actions(d.node,d.x,d.y);
    else if(!d.moved&&d.button===0)choose(d.node,false,d.extend);
    else if(d.origins&&!selected.has(d.node))choose(d.node);
  }
  pane.onpointerup=pane.onpointercancel=pane.onlostpointercapture=e=>{
    if(touches.delete(e.pointerId)){
      if(!touches.size)pinch=null;
      else if(touches.size===2)pinch=pair();
    }
    if(e.pointerId===drag?.id)finish(e.type!=="pointerup");
  };
  function cancelInput(){
    touches.clear();pinch=null;finish(true);closeMenu();travel.reset();
  }
  window.addEventListener("blur",cancelInput);
  pane.addEventListener("copy",e=>{
    if(!selected.size||!e.clipboardData||window.getSelection()?.toString())return;
    e.clipboardData.setData("text/plain",Array.from(selected,n=>n.label||n.id).join("\n"));
    e.preventDefault();
  });
  window.addEventListener("keydown",e=>{
    if(!drawing||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||
      e.target.closest?.("input,textarea,select,[contenteditable=true]"))return;
    if(e.key==="Escape"){
      e.preventDefault();travel.reset();
      if(menu){closeMenu();pane.focus();}
      else if(drag)finish(true);
      else choose(null);
      return;
    }
    if(drag||touches.size||menu)return;
    if(e.key==="Home"){e.preventDefault();travel.reset();fit();return;}
    travel.press(e);
    if(e.defaultPrevented&&!e.repeat){
      if(frame)cancelAnimationFrame(frame);
      tick();
    }
  });
  pane.onkeydown=e=>{
    if(drag||touches.size)return;
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&["KeyZ","KeyY"].includes(e.code)){
      e.preventDefault();
      (e.shiftKey||e.code==="KeyY"?redo:undo).click();
      return;
    }
    if(e.key==="ContextMenu"||e.shiftKey&&e.key==="F10"){
      e.preventDefault();
      const rect=e.target.getBoundingClientRect();
      actions(cards.get(e.target),rect.left+rect.width/2,rect.top+rect.height/2);
      return;
    }
    const step=e.shiftKey?32:8;
    const delta={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowDown:[0,step],ArrowUp:[0,-step]}[e.key];
    if(!delta)return;
    e.preventDefault();
    const n=cards.get(e.target);
    if(n){
      remember(new Map(positions));
      for(const item of selected.has(n)?selected:[n])move(item,item.x+delta[0],item.y+delta[1]);
    }
    else{left+=delta[0]/scale;top+=delta[1]/scale;camera();}
  };
  function choose(n,center=false,extend=false){
    if(!extend)selected.clear();
    if(n){
      if(extend&&selected.has(n))selected.delete(n);
      else selected.add(n);
    }
    showSelection(center);
  }
  function showSelection(center=false){
    for(const [i,node] of model.nodes.entries()){
      const pressed=String(selected.has(node));
      groups.get(node).setAttribute("aria-pressed",pressed);
      list.children[i].setAttribute("aria-pressed",pressed);
    }
    const n=Array.from(selected).at(-1);
    detail.replaceChildren();
    if(!n)return;
    if(selected.size>1)element(detail,"p",selected.size+" cards selected");
    element(detail,"h3",n.label);
    element(detail,"p",[n.kind,n.description].filter(Boolean).join(" · "));
    for(const e of model.edges){
      const outgoing=String(e.from)===String(n.id);
      if(!outgoing&&String(e.to)!==String(n.id))continue;
      const other=model.nodes.find(m=>String(m.id)===String(outgoing?e.to:e.from));
      button(detail,[outgoing?"→":"←",e.label,other.label].filter(Boolean).join(" "),()=>choose(other,true));
    }
    if(center){left=n.x-pane.clientWidth/(2*scale);top=n.y-pane.clientHeight/(2*scale);camera();}
    aside.scrollTop=detail.offsetTop-editor.offsetTop;
  }
  function filter(){
    const query=search.value.trim().toLowerCase();
    Array.from(list.children).forEach(b=>{b.style.display=b.textContent.toLowerCase().includes(query)?"":"none";});
    aside.scrollTop=list.offsetTop-editor.offsetTop;
  }
  search.oninput=filter;
  search.onkeydown=e=>{if(e.key==="Enter")Array.from(list.children).find(b=>!b.style.display)?.click();};
  function render(data){
    cancelInput();selected.clear();past.length=future.length=0;historyButtons();
    model=layoutDiagram(data);
    pane.replaceChildren();list.replaceChildren();detail.replaceChildren();
    drag=null;pane.classList.remove("moving");
    groups.clear();cards.clear();routes.clear();search.value="";
    // Only keep manual positions in this open view, scoped to the selected document.
    positions=layouts.get(select.value)??new Map();
    layouts.set(select.value,positions);
    const byId=new Map();
    for(const n of model.nodes){
      byId.set(String(n.id),n);
      n.homeX=n.x;n.homeY=n.y;
      Object.assign(n,positions.get(n.id));
      routes.set(n,[]);
    }
    drawing=element(pane,"svg",null,{viewBox:[0,0,model.width,model.height].join(" "),role:"group","aria-label":title+" graph"});
    const marker=element(element(drawing,"defs"),"marker",null,{id:"arrow",orient:"auto",markerWidth:7,markerHeight:7,refX:7,refY:3.5});
    element(marker,"path",null,{d:"M0 0 L7 3.5 L0 7Z",fill:"#42677f"});
    for(const edge of model.edges){
      const line=element(drawing,"polyline",null,{points:edge.points.map(p=>p.x+","+p.y).join(" "),fill:"none",stroke:"#42677f","stroke-width":2,"marker-end":"url(#arrow)"});
      const label=edge.label&&element(drawing,"text",clip(String(edge.label),15),{x:edge.x,y:edge.y+4,"text-anchor":"middle",fill:"#28475d",stroke:"#f3f6fa","stroke-width":5,"paint-order":"stroke","font-size":13});
      const a=byId.get(String(edge.from)),b=byId.get(String(edge.to));
      function update(){
        // Translate self loops. Interpolate route offsets for parallel and bent links.
        const dx=a.x-a.homeX,dy=a.y-a.homeY,ex=b.x-b.homeX,ey=b.y-b.homeY;
        const points=edge.points.map(({x,y},i)=>{
          const t=i/(edge.points.length-1);
          return {x:x+dx*(1-t)+ex*t,y:y+dy*(1-t)+ey*t};
        });
        if(a!==b){
          for(const [index,card,next] of [[0,a,points[1]],[points.length-1,b,points.at(-2)]]){
            const x=next.x-card.x,y=next.y-card.y;
            const k=Math.max(Math.abs(x)/100,Math.abs(y)/45)||1;
            points[index]={x:card.x+x/k,y:card.y+y/k};
          }
        }
        line.setAttribute("points",points.map(p=>p.x+","+p.y).join(" "));
        if(label)label.setAttribute("transform","translate("+(dx+ex)/2+" "+(dy+ey)/2+")");
      }
      routes.get(a).push(update);
      if(a!==b)routes.get(b).push(update);
      update();
    }
    for(const n of model.nodes){
      const label=String(n.label||n.id);
      const g=element(drawing,"g",null,{role:"button",tabindex:0,"aria-label":label,"aria-pressed":false,transform:"translate("+n.x+" "+n.y+")"});
      groups.set(n,g);cards.set(g,n);
      element(g,"title",label);
      element(g,"rect",null,{x:-100,y:-45,width:200,height:90,rx:12,fill:"white",stroke:"#91aabe"});
      element(g,"text",clip(String(n.kind||title),22),{x:-85,y:-20,fill:"#066e60","font-size":12});
      for(const [i,line] of cardLines(label).entries()){
        const t=element(g,"text",line,{x:-85,y:5+i*20,fill:"#142e44","font-weight":600});
        if(t.getComputedTextLength()>170){t.setAttribute("textLength",170);t.setAttribute("lengthAdjust","spacingAndGlyphs");}
      }
      g.onclick=e=>{if(!e.detail)choose(n,false,e.shiftKey);};
      g.onkeydown=e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();choose(n,false,e.shiftKey);}};
      button(list,label,()=>choose(n,true));
    }
    scale=Math.min(1,Math.max(.86,pane.clientWidth/model.width));
    left=Math.min(0,(model.width-pane.clientWidth/scale)/2);
    top=Math.min(0,(model.height-pane.clientHeight/scale)/2);
    camera();aside.scrollTop=0;
    status.textContent=model.nodes.length?model.nodes.length+" cards · "+model.edges.length+" connections · Drag cards to move · Right-drag to pan · Drag blank space to select · Pinch to zoom · Two fingers to pan · Wheel to zoom":data.empty||"No cards in this document.";
  }
  async function reload(id){
    const current=++revision;
    status.textContent="Loading…";
    select.disabled=refresh.disabled=true;
    try{
      adapter??=await source();
      const docs=await adapter.list();
      const key=String(id||adapter.initial||docs[0]?.id||"");
      if(current!==revision)return;
      select.replaceChildren();
      for(const doc of docs)element(select,"option",doc.name||doc.title||doc.id,{value:doc.id});
      if(key&&!docs.some(d=>String(d.id)===key))element(select,"option",key,{value:key});
      select.value=key;
      const data=await adapter.load(key);
      if(current!==revision)return;
      if(!key&&!docs.length)element(select,"option",data.nodes.length?"Example · unsaved":"No documents",{value:""});
      if(adapter.param&&key)url.searchParams.set(adapter.param,key);
      spatial.href=url.href;
      editor.replaceChildren();
      render(data);
      adapter.edit?.({editor,render,data,button,element,status,reload});
    }catch(error){
      if(current!==revision)return;
      cancelInput();drawing=model=null;past.length=future.length=0;historyButtons();
      pane.replaceChildren();editor.replaceChildren();detail.replaceChildren();list.replaceChildren();
      status.textContent="Unable to load diagram. "+error.message;
      console.error("[diagram]",error);
    }finally{
      if(current===revision)select.disabled=refresh.disabled=false;
    }
  }
  select.onchange=()=>reload(select.value);
  await reload();
  return {refresh:()=>reload(select.value)};
}
