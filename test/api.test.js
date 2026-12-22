"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const http=require("node:http");
const {readConfig}=require("../src/config");
const {createApp}=require("../src/app");
const {openStore}=require("../src/store");
const env={SUPABASE_URL:"https://testproject.supabase.co",SUPABASE_SECRET_KEY:"sb_secret_synthetic_test_only_key"};
const sample={name:"Test Customer",mobile:"9999999999",email:"test@example.test",message:"Synthetic QA check"};
test("configuration is fail closed, HTTPS project only, server secret only",()=>{
  assert.throws(()=>readConfig({}),/SUPABASE_URL/);
  assert.throws(()=>readConfig({...env,SUPABASE_URL:"http://testproject.supabase.co"}));
  assert.throws(()=>readConfig({...env,SUPABASE_URL:"https://testproject.supabase.co.attacker.example"}));
  assert.throws(()=>readConfig({...env,SUPABASE_SECRET_KEY:"sb_publishable_test"}));
  const c=readConfig(env);
  assert.equal(c.supabaseOrigin,env.SUPABASE_URL);
  assert.equal(c.emailEnabled,false);
});
async function fixture(t){
  const config=readConfig(env),records=new Map(),calls=[];
  let fail=false,malformed=false;
  const store=openStore(config,async(url,options)=>{
    calls.push({url,options});
    assert.ok(url.startsWith(env.SUPABASE_URL+"/rest/v1/"));
    assert.equal(options.headers.apikey,env.SUPABASE_SECRET_KEY);
    assert.equal(options.redirect,"error");
    if(fail)return new Response("private provider error", {status:500});
    if(url.endsWith("jr_enquiries?select=id&limit=0"))return Response.json([]);
    assert.ok(url.endsWith("/rpc/jr_submit_enquiry"));
    const p=JSON.parse(options.body);
    const k=p.p_request_key;
    if(malformed)return Response.json({created:true,id:"not-a-reference"});
    const row=records.get(k);
    if(row) return Response.json(JSON.stringify(row.p)===JSON.stringify(p)?{id:row.id,created:false}:{conflict:true});
    const id=randomUUID();
    records.set(k,{p,id});
    return Response.json({id,created:true});
  });
  await store.check();
  const app=createApp({store,config,rateLimitOptions:{max:100},logger:{error(){}}});
  const server=http.createServer(app);
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base="http://127.0.0.1:"+server.address().port;
  function submit(body=sample,key=randomUUID(),other={}){
    return fetch(base+"/api/enquiries",{method:"POST",headers:{Origin:"https://localhost","Content-Type":"application/json","Idempotency-Key":key,...other},body:JSON.stringify(body)});
  }
  return {base,records,calls,submit,setFail:()=>fail=true,setMalformed:()=>malformed=true};
}
test("API only: no public website, source files, private reads or SMTP",async t=>{
  const f=await fixture(t);
  const r=await fetch(f.base+"/api/health");
  assert.deepEqual(await r.json(),{ok:true,service:"jr-eco-green",mode:"android-api-only"});
  for(const path of ["/","/contact.html","/src/config.js","/.env","/supabase/migrations/001_jr_enquiries.sql","/api/enquiries/other"])assert.equal((await fetch(f.base+path)).status,404);
  assert.equal((await fetch(f.base+"/api/enquiries")).status,405);
});
test("CORS and required origin: only exact app preflight accepted",async t=>{
  const f=await fixture(t);
  const request={method:"OPTIONS",headers:{Origin:"https://localhost","Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"content-type,idempotency-key"}};
  let r=await fetch(f.base+"/api/enquiries",request);
  assert.equal(r.status,204);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"),"https://localhost");
  assert.equal(r.headers.get("Access-Control-Allow-Credentials"),null);
  r=await fetch(f.base+"/api/enquiries",{...request,headers:{...request.headers,Origin:"https://evil.example"}});
  assert.equal(r.status,403);
  assert.equal((await f.submit(sample,randomUUID(),{Origin:"https://evil.example"})).status,403);
  assert.equal(f.records.size,0);
});
test("async commit, retries and conflict behavior",async t=>{
  const f=await fixture(t),key=randomUUID();
  let r=await f.submit(sample,key);
  assert.equal(r.status,201);const first=await r.json();
  assert.equal(f.records.get(key).id,first.id);
  r=await f.submit(sample,key);
  assert.equal(r.status,200);assert.equal((await r.json()).id,first.id);
  assert.equal(f.records.size,1);
  assert.equal((await f.submit({...sample,message:"different"},key)).status,409);
  assert.equal(f.records.size,1);
});
test("invalid form never reaches database; upstream errors never claim success",async t=>{
  const f=await fixture(t);
  assert.equal((await f.submit({...sample,email:"invalid"})).status,400);
  assert.equal((await f.submit(sample,"bad")).status,400);
  assert.equal(f.calls.length,1);
  f.setFail();
  let r=await f.submit();
  assert.equal(r.status,503);
  assert.equal((await r.json()).ok,false);
  assert.equal(f.records.size,0);
});
test("malformed database response never claims success",async t=>{
  const f=await fixture(t);f.setMalformed();
  const r=await f.submit();
  assert.equal(r.status,503);
  assert.equal((await r.json()).ok,false);
});
