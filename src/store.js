"use strict";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function openStore(config, transport=fetch){
  async function request(path,options={}){
    try{
      const response=await transport(config.supabaseOrigin+path,{
        ...options,
        redirect:"error",
        signal:AbortSignal.timeout(12000),
        headers:{"apikey":config.supabaseSecret,"User-Agent":"JR-ECO-GREEN-Backend/1.0","Accept":"application/json",...(options.headers||{})}
      });
      if(!response.ok) throw Error("Database request failed");
      return await response.json();
    }catch{
      // Do not pass provider response body, keys, personal details or stack to logs.
      throw Object.assign(new Error("Database unavailable"),{code:"DATABASE_UNAVAILABLE"});
    }
  }
  return {
    async check(){
      const result=await request("/rest/v1/jr_enquiries?select=id&limit=0");
      if(!Array.isArray(result)) throw new Error("Unexpected database health response.");
    },
    async add(value,requestKey){
      const data=await request("/rest/v1/rpc/jr_submit_enquiry",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({p_request_key:requestKey,p_name:value.name,p_mobile:value.mobile,p_email:value.email,p_message:value.message})
      });
      if(data?.conflict===true)return {conflict:true};
      if(typeof data?.created!=="boolean"||!UUID.test(data?.id||"")){
        throw Object.assign(new Error("Unexpected database response"),{code:"DATABASE_UNAVAILABLE"});
      }
      return {created:data.created,enquiry:{id:data.id}};
    }
  };
}
module.exports={openStore};
