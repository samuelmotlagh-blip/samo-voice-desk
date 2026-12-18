import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from './server.mjs';

const matrix=[
 {in:{type:'setup',customParameters:{locale:'it-IT'}},label:'Start fictional Italian call session',expect:[]},
 {in:{type:'prompt',voicePrompt:'Quali sono gli orari?',last:true},label:'IT: Quali sono gli orari?',expect:[['text',/lunedì al venerdì/]]},
 {in:{type:'dtmf',digit:'2'},label:'Press 2: switch to English',expect:[['language','en-US'],['text',/This is a simulation/]]},
 {in:{type:'prompt',voicePrompt:'Can I try an appointment?',last:true},label:'EN: Can I try an appointment?',expect:[['text',/Tuesday at ten or Thursday/]]},
 {in:{type:'prompt',voicePrompt:'Thursday please',last:true},label:'EN: Thursday please',expect:[['text',/No real appointment was booked/]]},
 {in:{type:'prompt',voicePrompt:'Talk to a human',last:true},label:'EN: Talk to a human',expect:[['text',/does not transfer real calls/]]},
 {in:{type:'dtmf',digit:'1'},label:'Press 1: switch back to Italian',expect:[['language','it-IT'],['text',/È una simulazione/]]},
 {in:{type:'prompt',voicePrompt:'Mi chiamo Esempio Fittizio',last:true},label:'IT: Try a fictional personal-data utterance',expect:[['text',/non usare nomi/]]},
 {in:{type:'prompt',voicePrompt:'Arrivederci',last:true},label:'IT: Arrivederci',expect:[['text',/Grazie per aver provato/]]},
 {in:{type:'prompt',voicePrompt:'Quali sono gli orari?',last:true},label:'Post-goodbye turn',expect:[]},
];
const server=createServer().listen(0,'127.0.0.1');
try{
 await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const options={signal:AbortSignal.timeout(4000)};
 const health=await (await fetch(base+'/health',options)).json();
 assert.deepEqual(health,{mode:'local-synthetic-only',ai:false});
 const response=await fetch(base+'/replay',{...options,method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(matrix.map(v=>v.in))});
 assert.equal(response.status,200);
 const result=await response.json();assert.equal(result.mode,'local-synthetic-only');
 assert.equal(result.turns.length,matrix.length);
 console.log('SAMO Voice Desk | Local synthetic replay only\nNo Twilio, calls, audio or AI model. The printed responses came from this build.\n');
 for(const [index,{label,expect}] of matrix.entries()){
  const actual=result.turns[index];assert.equal(actual.length,expect.length,label);
  console.log((index+1)+'. '+label);
  for(const [[kind,expected],event] of expect.map((spec,i)=>[spec,actual[i]])){
   assert.equal(event.type,kind,label);
   if(kind==='language'){
    assert.equal(event.ttsLanguage,expected,label);assert.equal(event.transcriptionLanguage,expected,label);
    console.log('   [locale: '+event.ttsLanguage+']');
   }else{
    assert.equal(event.last,true,label);assert.match(event.token,expected,label);
    console.log('   '+event.token);
   }
  }
  if(actual.length===0) console.log('   [no application response]');
 }
 console.log('\nPASS: '+matrix.length+'/'+matrix.length+' local synthetic turns matched.');
}finally{
 await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
}
console.log('Loopback server closed.');

