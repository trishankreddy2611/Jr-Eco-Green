"use strict";
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
(async()=>{
  const input=process.argv[2];
  if (!input) throw new Error("Usage: npm run verify -- https://your-deployed-api-origin");
  const u=new URL(input);
  if(u.protocol!=="https:"||u.username||u.password||u.pathname!=="/"||u.search||u.hash||["127.0.0.1","localhost","[::1]"].includes(u.hostname)) throw new Error("A real HTTPS API origin is required.");
  async function request(path,options={}){
    // A redirect could lead to the wrong service; TLS is verified by Node.
    const response=await fetch(u.origin+path,{...options,redirect:"error",signal:AbortSignal.timeout(path==="/api/health"?120000:20000)});
    return response;
  }
  const health=await request("/api/health");
  assert.equal(health.status,200);
  assert.deepEqual(await health.json(),{ok:true,service:"jr-eco-green",mode:"android-api-only"});
  assert.equal((await request("/")).status,404);
  assert.equal((await request("/contact.html")).status,404);
  assert.equal((await request("/api/enquiries")).status,405);
  const preflight=await request("/api/enquiries",{method:"OPTIONS",headers:{Origin:"https://localhost","Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"content-type,idempotency-key"}});
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"),"https://localhost");
  assert.equal(preflight.headers.get("Access-Control-Allow-Credentials"),null);
  const invalid=await request("/api/enquiries",{method:"POST",headers:{Origin:"https://localhost","Content-Type":"application/json","Idempotency-Key":randomUUID()},body:"{}"});
  assert.equal(invalid.status,400);
  assert.equal((await invalid.json()).ok,false);
  const foreign=await request("/api/enquiries",{method:"OPTIONS",headers:{Origin:"https://untrusted.example","Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"content-type,idempotency-key"}});
  assert.equal(foreign.status,403);
  console.log("HTTPS certificate, API identity, no public website, private reads, allowed/denied origins and validation verified. No enquiry data created.");
})().catch(e=>{console.error("Production verification failed:",e.message);process.exitCode=1;});
