/* Studio: connects the page to the engine (Worker when possible, same thread on file://). */
(function(){
  const S=window.Studio=window.Studio||{};
  let w=null,n=0,local=null;const wait=new Map();
  function start(){
    if(w||local)return;
    if(location.protocol!=='file:'){try{
      w=new Worker('js/editor/worker.js');
      w.onmessage=e=>{const p=wait.get(e.data.id);if(!p)return;wait.delete(e.data.id);e.data.err?p[1](Object.assign(new Error(e.data.err.message),{name:e.data.err.name||'Error'})):p[0](e.data.r);};
      w.onerror=e=>{const m=new Error('The PDF engine stopped: '+(e.message||'unknown error'));wait.forEach(p=>p[1](m));wait.clear();};
      return;}catch(e){w=null;}}
    const E=StudioEngine(PDFLib,fontkit,StudioContent,window.__LF_DATA),src={},img={};
    local={addSource(id,b){src[id]=b;E.forget(id);},dropSource(id){delete src[id];E.forget(id);},addImage(id,b){img[id]={bytes:b};},build:i=>E.build({...i,sources:src,images:img}),analyze:(id,k,all)=>E.analyze({sources:src},id,k,all),async info(id){const r=await E.info({sources:src},id);Object.assign(img,r.images);return r;}};
  }
  S.call=function(fn,...args){start();if(local)return Promise.resolve().then(()=>local[fn](...args));const id=++n;return new Promise((a,b)=>{wait.set(id,[a,b]);w.postMessage({id,fn,args});});};
  S.lay=StudioEngine(PDFLib,fontkit,StudioContent,window.__LF_DATA);
})();
