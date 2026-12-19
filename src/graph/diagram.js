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
.diagram svg{display:block;max-width:none}
.diagram g[role]{cursor:pointer}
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
  let scale=1,drawing,model,chosen,revision=0,adapter;
  function size(value){
    if(!drawing)return;
    scale=Math.max(.08,Math.min(3,value));
    drawing.setAttribute("width",model.width*scale);
    drawing.setAttribute("height",model.height*scale);
  }
  button(nav,"−",()=>size(scale/1.25)).setAttribute("aria-label","Zoom out");
  button(nav,"+",()=>size(scale*1.25)).setAttribute("aria-label","Zoom in");
  button(nav,"Fit",()=>{if(model)size(Math.min(pane.clientWidth/model.width,pane.clientHeight/model.height));});
  button(nav,"100%",()=>size(1));
  const groups=new Map();
  function choose(n,center){
    if(chosen)groups.get(chosen).setAttribute("aria-pressed","false");
    chosen=n;
    groups.get(n).setAttribute("aria-pressed","true");
    detail.replaceChildren();
    element(detail,"h3",n.label);
    element(detail,"p",[n.kind,n.description].filter(Boolean).join(" · "));
    for(const e of model.edges){
      const outgoing=String(e.from)===String(n.id);
      if(!outgoing&&String(e.to)!==String(n.id))continue;
      const other=model.nodes.find(m=>String(m.id)===String(outgoing?e.to:e.from));
      button(detail,[outgoing?"→":"←",e.label,other.label].filter(Boolean).join(" "),()=>choose(other,true));
    }
    if(center)pane.scrollTo(n.x*scale-pane.clientWidth/2,n.y*scale-pane.clientHeight/2);
    aside.scrollTop=detail.offsetTop-editor.offsetTop;
    for(const [i,b] of Array.from(list.children).entries())b.setAttribute("aria-pressed",String(model.nodes[i]===n));
  }
  function filter(){
    const query=search.value.trim().toLowerCase();
    Array.from(list.children).forEach(b=>{b.style.display=b.textContent.toLowerCase().includes(query)?"":"none";});
    aside.scrollTop=list.offsetTop-editor.offsetTop;
  }
  search.oninput=filter;
  search.onkeydown=e=>{if(e.key==="Enter")Array.from(list.children).find(b=>!b.style.display)?.click();};
  function render(data){
    model=layoutDiagram(data);
    pane.replaceChildren();list.replaceChildren();detail.replaceChildren();
    groups.clear();chosen=null;search.value="";
    drawing=element(pane,"svg",null,{viewBox:[0,0,model.width,model.height].join(" "),role:"group","aria-label":title+" graph"});
    const marker=element(element(drawing,"defs"),"marker",null,{id:"arrow",orient:"auto",markerWidth:7,markerHeight:7,refX:7,refY:3.5});
    element(marker,"path",null,{d:"M0 0 L7 3.5 L0 7Z",fill:"#42677f"});
    for(const edge of model.edges){
      element(drawing,"polyline",null,{points:edge.points.map(p=>p.x+","+p.y).join(" "),fill:"none",stroke:"#42677f","stroke-width":2,"marker-end":"url(#arrow)"});
      if(edge.label)element(drawing,"text",clip(String(edge.label),15),{x:edge.x,y:edge.y+4,"text-anchor":"middle",fill:"#28475d",stroke:"#f3f6fa","stroke-width":5,"paint-order":"stroke","font-size":13});
    }
    for(const n of model.nodes){
      const label=String(n.label||n.id);
      const g=element(drawing,"g",null,{role:"button",tabindex:0,"aria-label":label,"aria-pressed":false,transform:"translate("+n.x+" "+n.y+")"});
      groups.set(n,g);
      element(g,"title",label);
      element(g,"rect",null,{x:-100,y:-45,width:200,height:90,rx:12,fill:"white",stroke:"#91aabe"});
      element(g,"text",clip(String(n.kind||title),22),{x:-85,y:-20,fill:"#066e60","font-size":12});
      for(const [i,line] of cardLines(label).entries()){
        const t=element(g,"text",line,{x:-85,y:5+i*20,fill:"#142e44","font-weight":600});
        if(t.getComputedTextLength()>170){t.setAttribute("textLength",170);t.setAttribute("lengthAdjust","spacingAndGlyphs");}
      }
      g.onclick=()=>choose(n,false);
      g.onkeydown=e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();choose(n,false);}};
      button(list,label,()=>choose(n,true));
    }
    size(Math.min(1,Math.max(.86,pane.clientWidth/model.width)));
    pane.scrollTo(0,0);aside.scrollTop=0;
    status.textContent=model.nodes.length?model.nodes.length+" cards · "+model.edges.length+" connections":data.empty||"No cards in this document.";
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
