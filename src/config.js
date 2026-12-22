"use strict";
const path=require("node:path");
const fs=require("node:fs");
function loadEnvFile(){
  const file=path.join(__dirname,"..",".env");
  if(fs.existsSync(file)) process.loadEnvFile(file);
}
function readConfig(env=process.env){
  const raw=env.SUPABASE_URL;
  let origin;
  try{
    const u=new URL(raw);
    // Only send the backend secret to the project's HTTPS Supabase domain.
    if(u.protocol!=="https:" || !/^[a-z0-9]+\.supabase\.co$/.test(u.hostname) ||
        u.port || u.username || u.password || u.pathname!=="/" || u.search || u.hash) throw Error();
    origin=u.origin;
  }catch{throw new Error("SUPABASE_URL must be the HTTPS project URL from the Supabase dashboard.");}
  const key=env.SUPABASE_SECRET_KEY;
  if(typeof key!=="string" || !/^sb_secret_[A-Za-z0-9_-]{16,}$/.test(key)) throw new Error("Set a Supabase server secret key in Render environment variables.");
  const port=Number(env.PORT||3000);
  if(!Number.isInteger(port)||port<1||port>65535) throw new Error("Invalid PORT.");
  const trustProxyHops=Number(env.TRUST_PROXY_HOPS||0);
  if(!Number.isInteger(trustProxyHops)||trustProxyHops<0||trustProxyHops>10) throw new Error("Invalid TRUST_PROXY_HOPS.");
  return {host:env.HOST||"127.0.0.1",port,trustProxyHops,appOnly:true,appClientEnabled:true,emailEnabled:false,supabaseOrigin:origin,supabaseSecret:key};
}
module.exports={loadEnvFile,readConfig};
