/* Runs the Studio engine off the main thread, so saving and text analysis never freeze the window. */
self.window=self;
importScripts('../vendor/pdf-lib.min.js','../vendor/fontkit.umd.min.js','../data/liberation-fonts.js','content.js','engine.js');
const E=StudioEngine(PDFLib,fontkit,StudioContent,self.__LF_DATA),src={},img={};
const full=i=>Object.assign({},i,{sources:src,images:img});
const F={
  addSource(id,b){src[id]=b;E.forget(id);},dropSource(id){delete src[id];E.forget(id);},addImage(id,b){img[id]={bytes:b};},
  build:i=>E.build(full(i)),analyze:(id,n,all)=>E.analyze({sources:src},id,n,all),
  async info(id){const r=await E.info({sources:src},id);Object.assign(img,r.images);return r;}
};
let q=Promise.resolve();
self.onmessage=e=>{const {id,fn,args}=e.data;q=q.then(async()=>{try{const r=await F[fn](...args);self.postMessage({id,r},r&&r.bytes?[r.bytes.buffer]:[]);}catch(x){self.postMessage({id,err:{message:String(x&&x.message||x),name:x&&x.name}});}});};
