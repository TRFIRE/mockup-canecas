
window.__BASE_IMAGE="./canecas-base.jpg";
window.__CLEAN_IMAGE="./canecas-limpas.webp";
window.__MASK_IMAGE="./mascara-canecas.png";
window.__PRESET_SCENES={"1": "./scenes/cenario-01.webp", "3": "./scenes/cenario-03.webp", "4": "./scenes/cenario-04.webp", "5": "./scenes/cenario-05.webp"};
'use strict';
const $=id=>document.getElementById(id);
const result=$('result'), rc=result.getContext('2d',{willReadFrequently:true});
const edit=$('edit'), ec=edit.getContext('2d',{willReadFrequently:true}), editor=$('editor');
const layerEditor=$('layerEditor'), layerCanvas=$('layerCanvas'), lc=layerCanvas.getContext('2d',{willReadFrequently:true});
const W=1260,H=570,RW=result.width,RH=result.height;
const LW=layerCanvas.width,LH=layerCanvas.height;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
let base=null, cleanBase=null, mugMask=null, pendingInstall=null, toastTimer;
let artSource=null, artDraft=null, artSaved=null, artApplied=false;
let bgImage=null, bgDraft=null, bgSaved=null;
let bgCustomImage=null, bgCustomSaved=null, activeBgKind='none';
let logoImage=null, logoDraft=null, logoSaved=null;
let layerMode=null;
let renderCache=null;

const presetScenes=window.__PRESET_SCENES || {
  2:'./scenes/scene02_natal_arvore.webp',
  3:'./scenes/scene03_natal_sala.webp',
  4:'./scenes/scene04_cozinha_clara.webp',
  5:'./scenes/scene05_natal_bokeh.webp',
  6:'./scenes/scene06_natal_dourado.webp',
  7:'./scenes/scene07_cozinha_bege.webp',
  8:'./scenes/scene08_estudio_suave.webp',
  9:'./scenes/scene09_festas_quente.webp',
  10:'./scenes/scene10_cafe_caseiro.webp'
};
const presetCache={};

function toast(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3500)}
function loadImage(url){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=url})}
async function fileToCanvas(file,maxSize=3200){const url=URL.createObjectURL(file);try{const img=await loadImage(url);const scale=Math.min(1,maxSize/Math.max(img.naturalWidth||1,img.naturalHeight||1));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c}finally{URL.revokeObjectURL(url)}}
function anyContent(){return artApplied||!!bgSaved||!!logoSaved}
function updateButtons(){
  $('adjust').disabled=!artSource;
  $('bgAdjust').disabled=!bgImage;
  $('bgClear').disabled=!bgImage;
  $('logoAdjust').disabled=!logoImage;
  $('logoClear').disabled=!logoImage;
  $('logoOpacity').disabled=!logoImage;
  for(const id of ['save','share','clear']) $(id).disabled=!anyContent();
  if(artApplied && (bgSaved||logoSaved)) $('status').textContent='Mockup atualizado';
  else if(artApplied) $('status').textContent='Arte aplicada';
  else if(bgSaved||logoSaved) $('status').textContent='Elementos extras ativos';
  else $('status').textContent='Sem conteúdo';
  if(logoSaved){ $('logoOpacity').value=logoSaved.opacity; $('logoOpacityText').textContent=Math.round(logoSaved.opacity*100)+'%'; }
  else { $('logoOpacity').value=0.9; $('logoOpacityText').textContent='90%'; }
}
const ready=Promise.all([loadImage(window.__BASE_IMAGE || 'canecas-base.jpg'),loadImage(window.__CLEAN_IMAGE || 'canecas-limpas.webp'),loadImage(window.__MASK_IMAGE || 'mascara-canecas.png')]).then(([img,clean,mask])=>{rc.drawImage(img,0,0,RW,RH);base=rc.getImageData(0,0,RW,RH);const c=document.createElement('canvas');c.width=RW;c.height=RH;const x=c.getContext('2d');x.drawImage(clean,0,0,RW,RH);cleanBase=x.getImageData(0,0,RW,RH);mugMask=mask;renderFinal();return true}).catch(()=>{toast('Não foi possível carregar a base.');return false});

function artDimensions(mode='fit'){const k=mode==='fill'?Math.max(W/artSource.width,H/artSource.height):Math.min(W/artSource.width,H/artSource.height);return {bw:artSource.width*k,bh:artSource.height*k,z:1,x:W/2,y:H/2,swap:false}}
function layerDimensions(img,mode='fit',canvasW=RW,canvasH=RH){const k=mode==='fill'?Math.max(canvasW/img.width,canvasH/img.height):Math.min(canvasW/img.width,canvasH/img.height);return {bw:img.width*k,bh:img.height*k,z:1,x:canvasW/2,y:canvasH/2,opacity:0.9}}
function drawLayerOn(ctx,img,state){const {bw,bh,z,x,y}=state;ctx.globalAlpha=state.opacity ?? 1;ctx.drawImage(img,x-bw*z/2,y-bh*z/2,bw*z,bh*z);ctx.globalAlpha=1}

function paintArtEditor(){if(!artSource||!artDraft)return;ec.fillStyle='#fff';ec.fillRect(0,0,W,H);drawLayerOn(ec,artSource,{...artDraft,opacity:1});$('zoom').value=artDraft.z;$('zoomText').textContent=Math.round(artDraft.z*100)+'%'}
function openArtEditor(state){artDraft={...state};$('swap').checked=artDraft.swap;paintArtEditor();if(!editor.open)editor.showModal()}
function artZoomTo(z,cx=W/2,cy=H/2){z=clamp(z,.4,4);const r=z/artDraft.z;artDraft.x=cx+(artDraft.x-cx)*r;artDraft.y=cy+(artDraft.y-cy)*r;artDraft.z=z;paintArtEditor()}

function currentBasePreview(mode=layerMode){const c=document.createElement('canvas'); c.width=RW;c.height=RH; const cx=c.getContext('2d'); compose(cx,renderArtScene(!!((mode==='bg'?bgDraft:bgSaved)&&bgImage)),mode==='bg'?bgDraft:bgSaved,mode!=='logo'); return c;}
function openLayerEditor(mode){
  layerMode=mode;
  const isBg=mode==='bg';
  const img=isBg?bgImage:logoImage;
  const state=isBg?(bgSaved||bgDraft||layerDimensions(bgImage,'fill',RW,RH)):(logoSaved||logoDraft||layerDimensions(logoImage,'fit',RW,RH));
  if(!img) return;
  if(isBg){
    bgDraft={...state};
    $('layerTitle').textContent='Ajustar fundo';
    $('layerSubtitle').textContent='Posição e tamanho do cenário';
    $('layerHint').textContent='Arraste com um dedo. Use dois dedos para ampliar ou diminuir o cenário.';
    $('layerOpacityWrap').hidden=true;
  }else{
    logoDraft={...state};
    $('layerTitle').textContent='Posicionar logomarca';
    $('layerSubtitle').textContent='Logo PNG sobre o mockup';
    $('layerHint').textContent='Arraste com um dedo. Use dois dedos para ampliar ou diminuir a logo.';
    $('layerOpacityWrap').hidden=false;
    $('layerOpacity').value=(logoDraft.opacity??0.9);
    $('layerOpacityText').textContent=Math.round((logoDraft.opacity??0.9)*100)+'%';
  }
  paintLayerEditor();
  if(!layerEditor.open) layerEditor.showModal();
}
function paintLayerEditor(){
  lc.clearRect(0,0,LW,LH);
  const scaleX=LW/RW, scaleY=LH/RH;
  const preview=currentBasePreview();
  lc.drawImage(preview,0,0,LW,LH);
  if(layerMode==='logo' && logoImage && logoDraft){
    drawLayerOn(lc,logoImage,{...logoDraft,x:logoDraft.x*scaleX,y:logoDraft.y*scaleY,bw:logoDraft.bw*scaleX,bh:logoDraft.bh*scaleY});
    const w=logoDraft.bw*logoDraft.z*scaleX,h=logoDraft.bh*logoDraft.z*scaleY,x=logoDraft.x*scaleX-w/2,y=logoDraft.y*scaleY-h/2;
    lc.strokeStyle='rgba(169,12,96,.9)'; lc.setLineDash([9,6]); lc.lineWidth=2; lc.strokeRect(x,y,w,h); lc.setLineDash([]);
    $('layerZoom').value=logoDraft.z; $('layerZoomText').textContent=Math.round(logoDraft.z*100)+'%';
  }else if(layerMode==='bg' && bgDraft){
    $('layerZoom').value=bgDraft.z; $('layerZoomText').textContent=Math.round(bgDraft.z*100)+'%';
  }
}
function activeLayerState(){ return layerMode==='bg'?bgDraft:logoDraft }
function layerZoomTo(z,cx=RW/2,cy=RH/2){const state=activeLayerState(); if(!state) return; z=clamp(z,layerMode==='bg'?Math.max(RW/state.bw,RH/state.bh):.2,5);const r=z/state.z;state.x=cx+(state.x-cx)*r;state.y=cy+(state.y-cy)*r;state.z=z;paintLayerEditor()}

function setupGesture(canvas,getPoint,onChange,limitPointers=2){
 const pointers=new Map();
 canvas.addEventListener('pointerdown',e=>{if(limitPointers && pointers.size>=limitPointers)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,getPoint(e))});
 canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;e.preventDefault();const old=[...pointers.values()];pointers.set(e.pointerId,getPoint(e));const now=[...pointers.values()];onChange(old,now)});
 for(const name of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(name,e=>pointers.delete(e.pointerId));
}
function normPoint(e,canvas,w,h){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*w/r.width,y:(e.clientY-r.top)*h/r.height}}
setupGesture(edit,e=>normPoint(e,edit,W,H),(old,now)=>{if(!artDraft)return;if(now.length===1){artDraft.x+=now[0].x-old[0].x;artDraft.y+=now[0].y-old[0].y;paintArtEditor()}else{const dist=p=>Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);const mid=p=>({x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2});const a=mid(old),b=mid(now),z=clamp(artDraft.z*dist(now)/Math.max(1,dist(old)),.4,4),r=z/artDraft.z;artDraft.x=b.x+(artDraft.x-a.x)*r;artDraft.y=b.y+(artDraft.y-a.y)*r;artDraft.z=z;paintArtEditor()}});
setupGesture(layerCanvas,e=>normPoint(e,layerCanvas,RW,RH),(old,now)=>{const state=activeLayerState(); if(!state) return; if(now.length===1){state.x+=now[0].x-old[0].x;state.y+=now[0].y-old[0].y;paintLayerEditor()}else{const dist=p=>Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);const mid=p=>({x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2});const a=mid(old),b=mid(now),z=clamp(state.z*dist(now)/Math.max(1,dist(old)),.2,5),r=z/state.z;state.x=b.x+(state.x-a.x)*r;state.y=b.y+(state.y-a.y)*r;state.z=z;paintLayerEditor()}});
edit.addEventListener('wheel',e=>{e.preventDefault();const p=normPoint(e,edit,W,H);artZoomTo(artDraft.z*Math.exp(-e.deltaY*.0015),p.x,p.y)},{passive:false});
layerCanvas.addEventListener('wheel',e=>{e.preventDefault();const st=activeLayerState(); if(!st) return; const p=normPoint(e,layerCanvas,RW,RH);layerZoomTo(st.z*Math.exp(-e.deltaY*.0015),p.x,p.y)},{passive:false});

$('file').addEventListener('change',async e=>{
  const f=e.target.files[0]; e.target.value=''; if(!f) return;
  if(!f.type.startsWith('image/') && f.type){ toast('Escolha um arquivo de imagem.'); return; }
  try{ artSource=await fileToCanvas(f); openArtEditor(artDimensions('fill')); }catch{ toast('Não foi possível abrir a imagem. Tente PNG ou JPG.'); }
});
$('bgFile').addEventListener('change',async e=>{
  const f=e.target.files[0]; e.target.value=''; if(!f) return;
  if(!f.type.startsWith('image/') && f.type){ toast('Escolha um arquivo de imagem.'); return; }
  try{
    scenarioRequest++;bgCustomImage=await fileToCanvas(f,3200);
    bgImage=bgCustomImage;
    activeBgKind='custom';
    $('scenario').value='0';
    bgSaved=(bgCustomSaved && bgCustomSaved.baseW===bgImage.width && bgCustomSaved.baseH===bgImage.height)?{...bgCustomSaved}:layerDimensions(bgImage,'fill',RW,RH);
    bgSaved.baseW=bgImage.width; bgSaved.baseH=bgImage.height;
    renderFinal(); updateButtons(); toast('Cenário carregado. Se quiser, ajuste a posição e o tamanho.');
  }catch{ toast('Não foi possível abrir a imagem de fundo.'); }
});
$('logoFile').addEventListener('change',async e=>{
  const f=e.target.files[0]; e.target.value=''; if(!f) return;
  if(!f.type.startsWith('image/') && f.type){ toast('Escolha um arquivo de imagem.'); return; }
  try{
    logoImage=await fileToCanvas(f,2400);
    const dims=layerDimensions(logoImage,'fit',RW,RH), scale=.34;
    logoSaved={...dims,bw:dims.bw*scale,bh:dims.bh*scale,x:RW*0.78,y:RH*0.12,opacity:parseFloat($('logoOpacity').value||'0.9')};
    renderFinal(); updateButtons(); toast('Logomarca carregada.');
  }catch{ toast('Não foi possível abrir a logomarca.'); }
});

$('adjust').onclick=()=>{if(artSource)openArtEditor(artSaved||artDimensions())};
$('bgAdjust').onclick=()=>{if(bgImage)openLayerEditor('bg')};
$('logoAdjust').onclick=()=>{if(logoImage)openLayerEditor('logo')};
$('bgClear').onclick=()=>{scenarioRequest++;activePreset=2;$('scenario').value='2';activeBgKind='none';bgImage=null;bgSaved=null;bgDraft=null;renderFinal();updateButtons();toast('Cenário original restaurado.')};
$('logoClear').onclick=()=>{logoImage=null;logoSaved=null;logoDraft=null;renderFinal();updateButtons();toast('Logomarca removida.')};
$('logoOpacity').addEventListener('input',e=>{const v=parseFloat(e.target.value);$('logoOpacityText').textContent=Math.round(v*100)+'%'; if(logoSaved){logoSaved.opacity=v; renderFinal();} if(logoDraft){logoDraft.opacity=v; paintLayerEditor();}});

$('close').onclick=()=>editor.close();
$('swap').onchange=e=>{if(artDraft) artDraft.swap=e.target.checked};
$('zoom').oninput=e=>artZoomTo(Number(e.target.value));
$('minus').onclick=()=>artZoomTo(artDraft.z/1.15);
$('plus').onclick=()=>artZoomTo(artDraft.z*1.15);
$('fit').onclick=()=>{if(artSource){artDraft={...artDimensions(),swap:artDraft.swap};paintArtEditor()}};
$('fill').onclick=()=>{if(artSource){artDraft={...artDimensions('fill'),swap:artDraft.swap};paintArtEditor()}};
$('center').onclick=()=>{if(artDraft){artDraft.x=W/2;artDraft.y=H/2;paintArtEditor()}};
$('apply').onclick=async()=>{if(!artSource)return;const ok=await ready;if(!ok)return;artSaved={...artDraft};artApplied=true;renderFinal();updateButtons();editor.close();toast('Arte aplicada nas canecas!')};

$('layerClose').onclick=()=>layerEditor.close();
$('layerZoom').oninput=e=>layerZoomTo(Number(e.target.value));
$('layerMinus').onclick=()=>layerZoomTo(activeLayerState().z/1.15);
$('layerPlus').onclick=()=>layerZoomTo(activeLayerState().z*1.15);
$('layerFit').onclick=()=>{if(layerMode==='bg'&&bgImage){bgDraft={...layerDimensions(bgImage,'fit',RW,RH),opacity:bgDraft?.opacity??1};paintLayerEditor()}else if(layerMode==='logo'&&logoImage){const d=layerDimensions(logoImage,'fit',RW,RH);logoDraft={...d,bw:d.bw*.34,bh:d.bh*.34,opacity:logoDraft?.opacity??0.9};paintLayerEditor()}};
$('layerFill').onclick=()=>{if(layerMode==='bg'&&bgImage){bgDraft={...layerDimensions(bgImage,'fill',RW,RH),opacity:bgDraft?.opacity??1};paintLayerEditor()}else if(layerMode==='logo'&&logoImage){const d=layerDimensions(logoImage,'fill',RW,RH);logoDraft={...d,bw:d.bw*.18,bh:d.bh*.18,opacity:logoDraft?.opacity??0.9};paintLayerEditor()}};
$('layerCenter').onclick=()=>{const state=activeLayerState(); if(state){state.x=RW/2;state.y=RH/2;paintLayerEditor()}};
$('layerOpacity').oninput=e=>{const v=parseFloat(e.target.value);$('layerOpacityText').textContent=Math.round(v*100)+'%'; if(logoDraft){logoDraft.opacity=v; paintLayerEditor();}};
$('layerApply').onclick=()=>{
  if(layerMode==='bg'&&bgDraft){
    bgSaved={...bgDraft}; if(bgImage){bgSaved.baseW=bgImage.width; bgSaved.baseH=bgImage.height;} if(activeBgKind==='custom') bgCustomSaved={...bgSaved};
    renderFinal(); updateButtons(); layerEditor.close(); toast('Cenário ajustado.');
  }else if(layerMode==='logo'&&logoDraft){
    logoSaved={...logoDraft}; $('logoOpacity').value=logoSaved.opacity; $('logoOpacityText').textContent=Math.round(logoSaved.opacity*100)+'%';
    renderFinal(); updateButtons(); layerEditor.close(); toast('Logomarca posicionada.');
  }
};

// V6 cylindrical surface calibration
const mugs=[
 {left:129.2,right:440.2,topLeft:144.8,topRight:144.4,topDepth:13.1,bottomLeft:515.5,bottomRight:515.8,bottomDepth:29.0},
 {left:463.6,right:774.0,topLeft:143.8,topRight:144.0,topDepth:13.8,bottomLeft:515.8,bottomRight:515.0,bottomDepth:29.4}
];
function renderArtScene(clean=false){
 const sourceBase=clean&&cleanBase?cleanBase:base;
 const temp=document.createElement('canvas'); temp.width=RW; temp.height=RH; const tx=temp.getContext('2d',{willReadFrequently:true});
 if(sourceBase) tx.putImageData(sourceBase,0,0); else return temp;
 if(!artApplied||!artSaved||!artSource) return temp;
 ec.fillStyle='#fff'; ec.fillRect(0,0,W,H); drawLayerOn(ec,artSource,{...artSaved,opacity:1});
 const src=ec.getImageData(0,0,W,H).data;
 const out=tx.getImageData(0,0,RW,RH), dst=out.data;
 const aa=0.85;
 for(let m=0;m<mugs.length;m++){
   const g=mugs[m], half=(artSaved.swap?1-m:m), start=half*W/2, sw=W/2;
   const cx=(g.left+g.right)/2, rx=(g.right-g.left)/2;
   for(let x=Math.ceil(g.left*RW/900);x<g.right*RW/900;x++){
     const px=(x+.5)/(RW/900), nx=(px-cx)/rx; if(Math.abs(nx)>=1) continue;
     const front=Math.sqrt(Math.max(0,1-nx*nx)), f=(nx+1)/2;
     const t=g.topLeft*(1-f)+g.topRight*f+g.topDepth*front;
     const b=g.bottomLeft*(1-f)+g.bottomRight*f+g.bottomDepth*front;
     const u=(Math.asin(nx)+Math.PI/2)/Math.PI;
     const sx=start+u*(sw-1), ix=Math.floor(sx), fx=sx-ix, ix2=Math.min(ix+1,start+sw-1);
     const edgeX=clamp(Math.min(px-g.left,g.right-px)*(RW/900)/aa,0,1);
     for(let y=Math.max(0,Math.ceil(t*RH/675-.5));y<Math.min(RH,b*RH/675-.5);y++){
       const py=(y+.5)/(RH/675), v=(py-t)/(b-t); if(v<0||v>1) continue;
       const sy=v*(H-1), iy=Math.floor(sy), fy=sy-iy, iy2=Math.min(iy+1,H-1);
       const a=(iy*W+ix)*4, bb=(iy*W+ix2)*4, c=(iy2*W+ix)*4, d=(iy2*W+ix2)*4;
       const di=(y*RW+x)*4;
       const coverage=Math.min(edgeX,clamp(Math.min(py-t,b-py)*(RH/675)/aa,0,1));
       for(let k=0;k<3;k++){
         const ink=(src[a+k]*(1-fx)+src[bb+k]*fx)*(1-fy)+(src[c+k]*(1-fx)+src[d+k]*fx)*fy;
         const ceramic=sourceBase.data[di+k];
         const printed=ceramic*(ink/255)+2*(1-ink/255);
         dst[di+k]=ceramic+(printed-ceramic)*coverage;
       }
     }
   }
 }
 tx.putImageData(out,0,0); return temp;
}

function drawBackgroundLayer(ctx,state){
 if(!(state&&bgImage)) return false;
 const z=Math.max(state.z,RW/state.bw,RH/state.bh), w=state.bw*z, h=state.bh*z;
 const safe={...state,z,x:clamp(state.x,RW-w/2,w/2),y:clamp(state.y,RH-h/2,h/2),opacity:1};
 drawLayerOn(ctx,bgImage,safe);
 return true;
}
// Contact shadow and lateral cast shadow, independent of the mug matte.
function drawMugShadows(ctx){
 ctx.save();
 for(const x of [459,995]){
   ctx.save();ctx.translate(x+85,869);ctx.rotate(-.065);ctx.scale(1,.14);
   const g=ctx.createRadialGradient(0,0,20,0,0,300);g.addColorStop(0,'rgba(36,29,25,.23)');g.addColorStop(.55,'rgba(36,29,25,.12)');g.addColorStop(1,'rgba(36,29,25,0)');ctx.fillStyle=g;ctx.fillRect(-300,-300,600,600);ctx.restore();
   ctx.save();ctx.translate(x+8,872);ctx.scale(1,.035);const c=ctx.createRadialGradient(0,0,30,0,0,235);c.addColorStop(0,'rgba(32,26,24,.29)');c.addColorStop(.7,'rgba(32,26,24,.17)');c.addColorStop(1,'rgba(32,26,24,0)');ctx.fillStyle=c;ctx.fillRect(-235,-235,470,470);ctx.restore();
 }ctx.restore();
}
const mugLayer=document.createElement('canvas');mugLayer.width=RW;mugLayer.height=RH;const mx=mugLayer.getContext('2d');
function drawMugsCutout(ctx,scene){
 mx.clearRect(0,0,RW,RH);mx.drawImage(scene,0,0);
 mx.globalCompositeOperation='destination-in';mx.drawImage(mugMask,0,0,RW,RH);mx.globalCompositeOperation='source-over';
 ctx.drawImage(mugLayer,0,0);
}
function compose(ctx,scene,state,showLogo=true){
 ctx.clearRect(0,0,RW,RH);
 if(drawBackgroundLayer(ctx,state)){ drawMugShadows(ctx); drawMugsCutout(ctx,scene); }
 else { ctx.drawImage(scene,0,0); }
 if(showLogo&&logoSaved&&logoImage) drawLayerOn(ctx,logoImage,logoSaved);
}
function renderFinal(){ if(!base) return; renderCache=renderArtScene(!!(bgSaved&&bgImage)); compose(rc,renderCache,bgSaved); }

$('clear').onclick=()=>{$('scenario').value='1';artSource=null;artDraft=null;artSaved=null;artApplied=false;bgImage=null;bgDraft=null;bgSaved=null;bgCustomImage=null;bgCustomSaved=null;activeBgKind='none';logoImage=null;logoDraft=null;logoSaved=null;renderFinal();updateButtons();toast('Tudo foi limpo.');setScenario(1).catch(()=>toast('Não foi possível carregar o cenário.'))};
function png(){return new Promise(resolve=>result.toBlob(resolve,'image/png'))}
async function download(){const b=await png(); if(!b){toast('Não foi possível gerar o PNG.');return} const url=URL.createObjectURL(b); const a=document.createElement('a'); a.href=url; a.download='mockup-canecas-'+new Date().toISOString().slice(0,10)+'.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),10000); toast('Imagem gerada em PNG.')} 
$('save').onclick=download;
$('share').onclick=async()=>{const b=await png(); if(!b)return; const f=new File([b],'mockup-canecas.png',{type:'image/png'}); if(navigator.canShare?.({files:[f]})){ try{await navigator.share({files:[f],title:'Mockup Canecas'})}catch(e){ if(e.name!=='AbortError') toast('Não foi possível compartilhar. Use Salvar PNG.') } } else { await download() } };
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();pendingInstall=e;$('install').hidden=false});
$('install').onclick=async()=>{if(pendingInstall){await pendingInstall.prompt(); pendingInstall=null; $('install').hidden=true}};
window.addEventListener('appinstalled',()=>{$('install').hidden=true;toast('Aplicativo instalado!')});
if('serviceWorker' in navigator && window.isSecureContext && /^https?:$/.test(location.protocol)){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(err=>console.warn('Instalação offline indisponível:',err)))}

let activePreset=2, scenarioRequest=0;
async function setScenario(i){
 const request=++scenarioRequest; i=Number(i);
 if(i===2){ activePreset=2; activeBgKind='none'; bgImage=null; bgSaved=null; renderFinal(); updateButtons(); return; }
 if(i===0){
   if(!bgCustomImage){ $('scenario').value=String(activePreset); toast('Carregue uma imagem própria para usar o fundo personalizado.'); return; }
   activeBgKind='custom'; bgImage=bgCustomImage;
   bgSaved=(bgCustomSaved && bgCustomSaved.baseW===bgImage.width && bgCustomSaved.baseH===bgImage.height)?{...bgCustomSaved}:layerDimensions(bgImage,'fill',RW,RH);
   bgSaved.baseW=bgImage.width; bgSaved.baseH=bgImage.height;
   renderFinal(); updateButtons(); return;
 }
 if(!presetCache[i]) presetCache[i]=await loadImage(presetScenes[i]);
 if(request!==scenarioRequest) return; activePreset=i; activeBgKind='preset'; bgImage=presetCache[i]; bgSaved=layerDimensions(bgImage,'fill',RW,RH); renderFinal(); updateButtons();
}
$('scenario').addEventListener('change',e=>{setScenario(e.target.value).catch(()=>toast('Não foi possível carregar o cenário.'));});
updateButtons();


ready.then(ok=>{if(ok && scenarioRequest===0) return setScenario(1);}).catch(()=>toast('Não foi possível carregar o cenário inicial.'));
