import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { attachRelayTransport } from './relay-transport.mjs';
import { createRelay, voiceXml, ollamaClassifier } from './desk.mjs';
function send(res,status,type,body){res.writeHead(status,{'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff'});res.end(body)}
const localHost = value => /^(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$/.test(value??'');
export function createServer({classify}={}){
 const service=http.createServer(async(req,res)=>{
  try {
   if(!localHost(req.headers.host)||req.headers.origin) return send(res,403,'application/json','{"error":"loopback-client-only"}');
   // Local replay only. No Twilio authentication, public host, transcript retention, or booking API.
   const url=new URL(req.url,'http://127.0.0.1');
   const json=(status,obj)=>send(res,status,'application/json; charset=utf-8',JSON.stringify(obj));
   if(req.method==='GET'&&url.pathname==='/health') return json(200,{mode:'local-synthetic-only',ai:!!classify});
   if(req.method==='POST'&&url.pathname==='/voice-preview') return send(res,200,'application/xml; charset=utf-8',voiceXml('wss://example.invalid/relay',url.searchParams.get('locale')));
   if(req.method!=='POST'||url.pathname!=='/replay') return json(404,{error:'not-found'});
   if(!req.headers['content-type']?.startsWith('application/json')) return json(415,{error:'use-json'});
   if(Number(req.headers['content-length']??0)>8192) return json(413,{error:'too-large'});
   const chunks=[]; let size=0;
   for await (const chunk of req){ size+=chunk.length; if(size>8192) return json(413,{error:'too-large'}); chunks.push(chunk); }
   let events;
   try{events=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return json(400,{error:'invalid-json'})}
   if(!Array.isArray(events)||events.length>20) return json(400,{error:'expected-up-to-20-events'});
   const relay=createRelay({classify});
   const turns=[]; for(const event of events) turns.push(await relay(event));
   return json(200,{turns,mode:'local-synthetic-only'});
  } catch { if(!res.headersSent) send(res,500,'application/json','{"error":"replay-failed"}'); }
 });
 attachRelayTransport(service,{classify,authorize:req=>localHost(req.headers.host)&&!req.headers.origin});
 return service;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 const model=process.env.SAMO_OLLAMA_MODEL;
 const port=Number(process.env.PORT??8877);
 createServer({classify:model?ollamaClassifier(model):undefined}).listen(port,'127.0.0.1',()=>console.log('Synthetic relay replay ready on loopback port '+port));
}


