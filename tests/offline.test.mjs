import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
import vm from "node:vm";
const source=fileURLToPath(new URL("../",import.meta.url));
const build=resolve(process.env.COURSMURIEL_BUILD_DIR||join(source,"_site"));
const script=readFileSync(join(build,"service-worker.js"),"utf8");
const catalogue=JSON.parse(readFileSync(join(build,"catalogue.json"),"utf8"));
const base="https://fixture.invalid/CoursMuriel/";
function setup({failInstall=false}={}){
 const events={},stores=new Map([["coursmuriel-v2",new Map([["old",new Response("old")]])]]),requests=[];
 let offline=false,claimed=false,waiting=false;
 const key=r=>typeof r==="string"?r:r.url;
 const cacheFor=name=>{if(!stores.has(name))stores.set(name,new Map());const cache=stores.get(name);return {
   match:async r=>cache.get(key(r)),
   put:async(r,v)=>{cache.set(key(r),v);},
   addAll:async rs=>{
     if(failInstall)throw Error("simulated failure");
     const entries=await Promise.all(rs.map(async r=>[key(r),await fakeFetch(r)]));
     for(const [k,v] of entries)cache.set(k,v);
   }
 }};
 const fakeFetch=async request=>{
   const url=key(request);requests.push(url);
   assert.ok(url.startsWith(base),"unexpected external request: "+url);
   if(offline)throw Error("offline fixture");
   if(url===base+"catalogue.json")return Response.json(catalogue);
   return new Response(url);
 };
 const self={registration:{scope:base},addEventListener:(name,fn)=>events[name]=fn,skipWaiting:async()=>{waiting=true;},clients:{claim:async()=>{claimed=true;}}};
 vm.runInNewContext(script,{self,caches:{open:async n=>cacheFor(n),keys:async()=>[...stores.keys()],delete:async n=>stores.delete(n)},fetch:fakeFetch,URL,Request,Set});
 return {stores,requests,get claimed(){return claimed;},get waiting(){return waiting;},goOffline(){offline=true;},
   install:()=>new Promise((resolve,reject)=>events.install({waitUntil:p=>p.then(resolve,reject)})),
   activate:()=>new Promise((resolve,reject)=>events.activate({waitUntil:p=>p.then(resolve,reject)})),
   fetch:request=>{let response;events.fetch({request,respondWith:p=>{response=p;}});return response;}
 };
}
const assets=[...catalogue.files.map(f=>new URL(f.download_url,base).href),...(catalogue.images||[]).map(f=>new URL(f.url,base).href)];
test("catalogue URLs are local, existing PBNs",()=>{
 assert.equal(catalogue.schema,2);assert.ok(assets.length>0);
 const listed=new Set();
 for(const f of catalogue.files){
   const url=new URL(f.download_url,base);
   assert.ok(url.href.startsWith(base));assert.equal(decodeURIComponent(url.pathname.slice(new URL(base).pathname.length)),f.folder+"/"+f.name);
   const file=f.folder+"/"+f.name;
   assert.ok(!listed.has(file),"duplicate "+file);listed.add(file);
   assert.deepEqual(readFileSync(join(build,file)),readFileSync(join(source,file)));
 }
 const expected=readdirSync(source,{withFileTypes:true}).filter(d=>d.isDirectory()&&!d.name.startsWith(".")&&d.name!=="Docs"&&d.name!=="_site"&&d.name!=="node_modules"&&d.name!=="vendor").flatMap(d=>readdirSync(join(source,d.name),{withFileTypes:true}).filter(f=>f.isFile()&&/\.pbn$/i.test(f.name)).map(f=>d.name+"/"+f.name)).sort();
 assert.deepEqual([...listed].sort(),expected);
 for(const image of catalogue.images||[]){
   const url=new URL(image.url,base);assert.ok(url.href.startsWith(base));
   assert.equal(decodeURIComponent(url.pathname.slice(new URL(base).pathname.length)),"Docs/"+image.name);
   assert.deepEqual(readFileSync(join(build,"Docs",image.name)),readFileSync(join(source,"Docs",image.name)));
 }
 assert.deepEqual(readFileSync(join(build,"config.json")),readFileSync(join(source,"config.json")));
 assert.match(script,/const CACHE = 'coursmuriel-v[0-9a-f]{10,40}';/);
 if(process.env.EXPECTED_COURSMURIEL_REVISION)assert.ok(script.includes("coursmuriel-v"+process.env.EXPECTED_COURSMURIEL_REVISION));
});
test("complete install caches all PBNs, then offline first course and deep link work",async()=>{
 const x=setup();await x.install();assert.equal(x.waiting,true);
 await x.activate();assert.equal(x.claimed,true);assert.equal(x.stores.has("coursmuriel-v2"),false);
 x.goOffline();
 for(const url of [...assets,base+"config.json",base+"catalogue.json",base,base+"index.html"]){
   const res=await x.fetch({url,method:"GET",mode:"cors"});assert.ok(res.ok);
 }
 const deep=await x.fetch({url:base+"?cours=2",method:"GET",mode:"navigate"});
 assert.equal(await deep.text(),base);
 assert.equal(x.fetch({url:"https://bridge-training.com/",method:"GET"}),undefined);
});
test("interrupted install preserves active old generation and is not activated",async()=>{
 const x=setup({failInstall:true});await assert.rejects(x.install(),/simulated failure/);
 assert.equal(x.waiting,false);assert.deepEqual([...x.stores.keys()],["coursmuriel-v2"]);
});
test("never opened: offline unavailable, no false partial success",async()=>{
 const x=setup();x.goOffline();await assert.rejects(x.install(),/offline/);
 assert.equal(x.waiting,false);assert.equal(x.claimed,false);
});
