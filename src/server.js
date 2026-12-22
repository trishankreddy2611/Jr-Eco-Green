"use strict";
const http=require("node:http");
const {loadEnvFile,readConfig}=require("./config");
const {openStore}=require("./store");
const {createApp}=require("./app");
async function main(){
  loadEnvFile();
  const config=readConfig();
  const store=openStore(config);
  await store.check();
  const app=createApp({store,config});
  const server=http.createServer(app);
  server.requestTimeout=30000;
  server.headersTimeout=10000;
  await new Promise((resolve,reject)=>{
    server.once("error",reject);
    server.listen(config.port,config.host,resolve);
  });
  console.log("JR ECO GREEN Android-only API listening. Private Supabase storage connected; email disabled.");
  let closing=false;
  function stop(){
    if(closing)return;closing=true;
    server.close(()=>process.exit(0));
  }
  process.once("SIGTERM",stop);
  process.once("SIGINT",stop);
}
main().catch(error=>{
  console.error("JR ECO GREEN could not start: "+error.message);
  process.exitCode=1;
});
