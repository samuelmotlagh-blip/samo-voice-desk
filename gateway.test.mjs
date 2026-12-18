import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import https from 'node:https';
import WebSocket from 'ws';
import {createGateway,gatewayConfig} from './gateway.mjs';
const config={publicOrigin:'https://voice.example.invalid',authToken:'synthetic-fixture-not-a-real-credential-2026',accountSid:'AC'+'a'.repeat(32)};
const webhook={AccountSid:config.accountSid,CallSid:'CA'+'b'.repeat(32),From:'+15550000000',To:'+15550000001'};
const sig=(url,params={})=>createHmac('sha1',config.authToken).update(url+Object.entries(params).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+v).join('')).digest('base64');
const headers=(values)=>({'content-type':'application/x-www-form-urlencoded',...values});
async function launch(t,options={}){
 const service=createGateway(config,options);service.listen(0,'127.0.0.1');await once(service,'listening');
 t.after(()=>new Promise(resolve=>service.close(resolve)));return service.address().port;
}
function wsTurn(url,headers,options={}){
 return new Promise((resolve,reject)=>{
  const conn=new WebSocket(url,{headers,...options});
  conn.once('error',reject);
  conn.once('open',()=>{
   conn.send(JSON.stringify({type:'setup',customParameters:{locale:'it-IT'}}));
   conn.send(JSON.stringify({type:'prompt',voicePrompt:'orari',last:true}));
  });
  conn.once('message',data=>{
   conn.once('close',()=>resolve(JSON.parse(data.toString('utf8'))));conn.close();
  });
 });
}
test('gateway fails closed without explicit dedicated HTTPS configuration',()=>{
 assert.throws(()=>gatewayConfig({}));
 assert.throws(()=>gatewayConfig({...config,publicOrigin:'http://voice.example.invalid'}));
 assert.throws(()=>gatewayConfig({...config,publicOrigin:'https://voice.example.invalid/voice'}));
 assert.throws(()=>gatewayConfig({...config,publicOrigin:'https://voice.example.invalid:8878'}));
 assert.throws(()=>gatewayConfig({...config,accountSid:'fake'}));
});
test('private voice adapter validates exact signed endpoint and returns clean TwiML',async t=>{
 const port=await launch(t),base='http://127.0.0.1:'+port;
 const call=(extra={})=>fetch(base+'/voice',{method:'POST',headers:headers({'x-twilio-signature':sig(config.publicOrigin+'/voice',webhook),...extra}),body:new URLSearchParams(webhook)});
 const r=await call({'x-forwarded-host':'not-the-configured-origin.invalid'});
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
 const xml=await r.text();assert.match(xml,/wss:\/\/voice\.example\.invalid\/relay/);assert.doesNotMatch(xml,/not-the-configured-origin|15550000000/);
 assert.equal((await fetch(base+'/voice',{method:'POST',headers:headers({}),body:new URLSearchParams(webhook)})).status,403);
 assert.equal((await call({'x-twilio-signature':sig(config.publicOrigin+'/relay',webhook)})).status,403);
 assert.equal((await call({origin:'https://example.invalid'})).status,403);
 assert.equal((await fetch(base+'/replay',{method:'POST'})).status,404);
});
test('differently scoped synthetic account, altered field, and ambiguous form are rejected',async t=>{
 const port=await launch(t),url='http://127.0.0.1:'+port+'/voice';
 const signed=config.publicOrigin+'/voice';
 const send=(fields,signature)=>fetch(url,{method:'POST',headers:headers({'x-twilio-signature':signature}),body:fields});
 const other={...webhook,AccountSid:'AC'+'c'.repeat(32)};
 assert.equal((await send(new URLSearchParams(other),sig(signed,other))).status,403);
 assert.equal((await send(new URLSearchParams({...webhook,To:'+15550000009'}),sig(signed,webhook))).status,403);
 assert.equal((await send(new URLSearchParams({...webhook}).toString()+'&From=duplicate',sig(signed,webhook))).status,400);
});
test('only signed WebSocket handshake reaches a realistic ConversationRelay turn',async t=>{
 const port=await launch(t),url='ws://127.0.0.1:'+port+'/relay';
 await assert.rejects(wsTurn(url,{}),/403/);
 const result=await wsTurn(url,{'X-Twilio-Signature':sig('wss://voice.example.invalid/relay')});
 assert.equal(result.type,'text');assert.equal(result.last,true);assert.match(result.token,/diciassette/);
});
test('encrypted HTTPS and WSS synthetic fixture', {skip:!process.env.SAMO_TEST_CERT||!process.env.SAMO_TEST_KEY},async t=>{
 const cert=await readFile(process.env.SAMO_TEST_CERT),key=await readFile(process.env.SAMO_TEST_KEY);
 const port=await launch(t,{tls:{cert,key}});
 const requestBody=new URLSearchParams(webhook).toString();
 const xml=await new Promise((resolve,reject)=>{
  const r=https.request({hostname:'127.0.0.1',port,servername:'localhost',path:'/voice',method:'POST',ca:cert,headers:headers({'content-length':Buffer.byteLength(requestBody),'x-twilio-signature':sig(config.publicOrigin+'/voice',webhook)})},res=>{
   assert.equal(res.statusCode,200);res.setEncoding('utf8');let content='';res.on('data',v=>content+=v);res.on('end',()=>resolve(content));
  });r.on('error',reject);r.end(requestBody);
 });
 assert.match(xml,/wss:\/\/voice\.example\.invalid\/relay/);
 const ws=await wsTurn('wss://127.0.0.1:'+port+'/relay',{'X-Twilio-Signature':sig('wss://voice.example.invalid/relay')},{ca:cert,servername:'localhost'});
 assert.match(ws.token,/diciassette/);
});

