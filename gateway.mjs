import http from 'node:http';
import https from 'node:https';
import {pathToFileURL} from 'node:url';
import twilio from 'twilio';
import {voiceXml,ollamaClassifier} from './desk.mjs';
import {attachRelayTransport} from './relay-transport.mjs';
const approvedEnvs=['it-IT','en-US'];
const forbidden=res=>reply(res,403,'text/plain; charset=utf-8','Forbidden');
function reply(res,code,contentType,body){
 res.writeHead(code,{'content-type':contentType,'cache-control':'no-store','x-content-type-options':'nosniff'});
 res.end(body);
}
export function gatewayConfig({publicOrigin,authToken,accountSid,locale='it-IT'}){
 const u=new URL(publicOrigin);
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.pathname!=='/'||u.search||u.hash) throw new TypeError('Expected a clean HTTPS origin using port 443');
 if(typeof authToken!=='string'||authToken.length<32||authToken!==authToken.trim()) throw new TypeError('A dedicated Twilio auth token is required');
 if(!/^AC[\da-f]{32}$/i.test(accountSid??'')) throw new TypeError('A dedicated Twilio Account SID is required');
 if(!approvedEnvs.includes(locale)) throw new TypeError('Unsupported initial locale');
 return {origin:u.origin,relayUrl:'wss://'+u.host+'/relay',authToken,accountSid,locale};
}
function signed(req,config,url,params){
 if(req.headers.origin) return false;
 const signature=req.headers['x-twilio-signature'];
 if(typeof signature!=='string'||!/^[A-Za-z0-9+/]{27}=$/.test(signature)) return false;
 try{return twilio.validateRequest(config.authToken,signature,url,params)}catch{return false}
}
const MAX_FORM=8192;
function decodeForm(raw){
 const pairs=new URLSearchParams(raw);
 if([...pairs.keys()].length>48) return;
 const params=Object.create(null);
 for(const [key,value] of pairs){
  // This voice-only route expects one value per form field.
  if(!/^[A-Za-z][A-Za-z0-9_]{0,80}$/.test(key)||Object.hasOwn(params,key)) return;
  params[key]=value;
 }
 return params;
}
export function createGateway(options,{classify,tls}={}){
 const config=gatewayConfig(options);
 const handle=async(req,res)=>{
  try{
   if(req.method!=='POST'||req.url!=='/voice') return reply(res,404,'text/plain; charset=utf-8','Not found');
   if(req.headers.origin||!req.headers['x-twilio-signature']) return forbidden(res);
   if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded') return reply(res,415,'text/plain; charset=utf-8','Expected form data');
   if(Number(req.headers['content-length']??0)>MAX_FORM) return reply(res,413,'text/plain; charset=utf-8','Request too large');
   let size=0; const chunks=[];
   const bodyRead=await new Promise(resolve=>{
    req.on('data',chunk=>{
     size+=chunk.length;
     if(size>MAX_FORM){req.pause();res.setHeader('connection','close');resolve(false)}
     else chunks.push(chunk);
    });
    req.once('end',()=>resolve(true)); req.once('close',()=>resolve(false));req.once('error',()=>resolve(false));
   });
   if(!bodyRead) return reply(res,413,'text/plain; charset=utf-8','Request too large');
   const params=decodeForm(Buffer.concat(chunks).toString('utf8'));
   if(!params) return reply(res,400,'text/plain; charset=utf-8','Invalid form');
   if(params.AccountSid!==config.accountSid||!signed(req,config,config.origin+'/voice',params)) return forbidden(res);
   return reply(res,200,'application/xml; charset=utf-8',voiceXml(config.relayUrl,config.locale));
  }catch{if(!res.headersSent) reply(res,500,'text/plain; charset=utf-8','Gateway error')}
 };
 const service=tls?https.createServer(tls,handle):http.createServer(handle);
 service.headersTimeout=5000;service.requestTimeout=10000;
 attachRelayTransport(service,{classify,authorize:req=>signed(req,config,config.relayUrl,{})});
 return service;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const {SAMO_PUBLIC_HTTPS_ORIGIN:publicOrigin,TWILIO_AUTH_TOKEN:authToken,TWILIO_ACCOUNT_SID:accountSid,SAMO_VOICE_LOCALE:locale,SAMO_OLLAMA_MODEL:model,PORT='8878'}=process.env;
  const port=Number(PORT);
  if(!Number.isInteger(port)||port<1||port>65535) throw new TypeError('Invalid port');
  const service=createGateway({publicOrigin,authToken,accountSid,locale},{classify:model?ollamaClassifier(model):undefined});
  service.once('error',()=>{console.error('Voice gateway could not bind to loopback');process.exitCode=1;});
  service.listen(port,'127.0.0.1',()=>console.log('Signed voice gateway ready on loopback port '+port));
 }catch{console.error('Voice gateway configuration is missing or invalid; nothing started');process.exitCode=1;}
}

