const locales = ['it-IT', 'en-US'];
const text = {
 'it-IT': {
  start:'Benvenuto alla reception dimostrativa SAMO. È una simulazione: non fornire dati personali o sanitari. Per passare all’inglese premi 2. Vuoi sapere gli orari, provare un appuntamento fittizio o simulare il passaggio a un operatore?',
  privacy:'Per la tua privacy non usare nomi, contatti o dettagli sanitari. Questa è una demo con dati fittizi.',
  hours:'Nella simulazione la reception è aperta dal lunedì al venerdì, dalle nove alle diciassette.',
  slots:'Due orari fittizi: martedì alle dieci oppure giovedì alle quindici. Quale vuoi provare?',
  slot0:'Hai selezionato martedì alle dieci nella demo. Nessuna prenotazione reale è stata effettuata.',
  slot1:'Hai selezionato giovedì alle quindici nella demo. Nessuna prenotazione reale è stata effettuata.',
  handoff:'Hai raggiunto il passaggio dimostrativo a un operatore. Questa demo non trasferisce chiamate reali.',
  bye:'Grazie per aver provato la demo SAMO. Arrivederci.',
  fallback:'Posso aiutarti con gli orari, un appuntamento fittizio o il passaggio simulato a un operatore.'
 },
 'en-US': {
  start:'Welcome to the SAMO demo front desk. This is a simulation. Do not share personal or health information. Press 1 to switch to Italian. You can ask about hours, try a mock appointment, or simulate a handoff.',
  privacy:'For your privacy, do not share names, contact details, or health information. The demo only uses fictional data.',
  hours:'In this simulation, the front desk is open Monday to Friday, nine to five.',
  slots:'Two mock options: Tuesday at ten or Thursday at three in the afternoon. Which would you like to try?',
  slot0:'You selected Tuesday at ten in the demo. No real appointment was booked.',
  slot1:'You selected Thursday at three in the demo. No real appointment was booked.',
  handoff:'You reached the simulated handoff. This demo does not transfer real calls.',
  bye:'Thanks for trying the SAMO demo. Goodbye.',
  fallback:'I can help with hours, a mock appointment, or a simulated handoff.'
 }
};
const safeIntents = new Set(['hours','slots','handoff','bye','fallback']);
export const language = value => locales.includes(value) ? value : 'it-IT';
export const greeting = lang => text[language(lang)].start;
const clean = str => str.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();
const pii = /[@]|\d{3}|(?:\d[ .()+-]{0,3}){5}|\b(?:i am called|my name is|mi chiamo|email|address|indirizzo|date of birth|codice fiscale|medication|diagnosis|prescription|sintomi|diagnosi|farmaco|dolore|symptoms|pain)\b/i;
export function createDesk({locale='it-IT', classify}={}) {
 let lang=language(locale), pending=false, closed=false;
 const say=(key, changed=false, end=false)=>({text:text[lang][key], lang, changed, end});
 function swap(next) {const changed=lang!==next; lang=next; pending=false; return say('start',changed)}
 return {get lang(){return lang}, key(digit){
  if(closed) return;
  if(digit==='1') return swap('it-IT');
  if(digit==='2') return swap('en-US');
 }, async prompt(raw){
  if(closed || typeof raw!=='string') return;
  const s=clean(raw);
  if(!s || s.length>240 || pii.test(s)) return say('privacy');
  if(/^(?:english|in english|parliamo inglese|inglese)[.!?]?$/.test(s)) return swap('en-US');
  if(/^(?:italian|in italian|italiano|in italiano)[.!?]?$/.test(s)) return swap('it-IT');
  if(pending) {
   if(/\b(?:tuesday|martedi)\b/.test(s)&&!/\b(?:thursday|giovedi)\b/.test(s)){pending=false; return say('slot0')}
   if(/\b(?:thursday|giovedi)\b/.test(s)&&!/\b(?:tuesday|martedi)\b/.test(s)){pending=false; return say('slot1')}
   if(/\b(?:cancel|annulla|neither|nessuno)\b/.test(s)){pending=false; return say('fallback')}
  }
  let intent=/\b(?:operator|human|operatore|person)\b/.test(s)?'handoff':
   /\b(?:hours|orari|apertura|open|closing)\b/.test(s)?'hours':
   /\b(?:book|booking|appointment|prenota|prenotare|appuntamento|slot|disponibilita)\b/.test(s)?'slots':
   /^(?:bye|goodbye|arrivederci)[.!?]?$/.test(s)?'bye':null;
  if(!intent && classify){
   try { const result=await classify(s,lang); if(safeIntents.has(result)) intent=result; } catch {}
  }
  if(intent==='slots') pending=true;
  if(intent==='handoff') pending=false;
  if(intent==='bye') {closed=true; return say('bye',false,true)}
  return say(intent??'fallback');
 }};
}
const esc = s => String(s).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&apos;','"':'&quot;'}[c]));
export function voiceXml(relayUrl, locale='it-IT') {
 const url=new URL(relayUrl);
 if(url.protocol!=='wss:' || url.username || url.password || url.hash) throw new TypeError('Use a clean WSS relay URL');
 const lang=language(locale);
 return '<?xml version="1.0" encoding="UTF-8"?><Response><Connect><ConversationRelay url="'+esc(url.href)+'" language="'+lang+'" welcomeGreeting="'+esc(greeting(lang))+'" dtmfDetection="true"><Language code="it-IT"/><Language code="en-US"/><Parameter name="locale" value="'+lang+'"/></ConversationRelay></Connect></Response>';
}
export function createRelay(options={}) {
 let desk, queue=Promise.resolve(), ending=false;
 async function apply(msg){
  if(!msg || typeof msg!=='object' || ending) return [];
  if(msg.type==='setup' && !desk){desk=createDesk({...options,locale:msg.customParameters?.locale??options.locale}); return []}
  if(!desk) return [];
  const reply=msg.type==='prompt' && msg.last===true?await desk.prompt(msg.voicePrompt):
   msg.type==='dtmf'?desk.key(msg.digit):null;
  if(!reply) return [];
  const out=[];
  if(reply.changed) out.push({type:'language',ttsLanguage:reply.lang,transcriptionLanguage:reply.lang});
  out.push({type:'text',token:reply.text,last:true,interruptible:true});
  // Let the Twilio gateway wait for final speech and close its connection. The adapter rejects extra turns after goodbye.
  if(reply.end) ending=true;
  return out;
 }
 return msg => {
  const turn=queue.then(()=>apply(msg)); queue=turn.catch(()=>{}); return turn;
 };
}
export function ollamaClassifier(model, {fetchImpl=fetch}={}) {
 if(typeof model!=='string' || !/^[a-z0-9._:/-]{1,100}$/i.test(model)) throw new TypeError('Invalid local model name');
 return async (utterance,lang)=>{
  const response=await fetchImpl('http://127.0.0.1:11434/api/chat',{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(1800),
  body:JSON.stringify({model,stream:false,format:{type:'object',properties:{intent:{type:'string',enum:[...safeIntents]}},required:['intent'],additionalProperties:false},options:{temperature:0,num_predict:24},messages:[{role:'system',content:'Classify a fictional bilingual receptionist request. Return only the allowed intent, never an answer. Unknown, clinical, financial, or real bookings should map to fallback.'},{role:'user',content:lang+' '+utterance}]})});
  if(!response.ok) return 'fallback';
  return JSON.parse((await response.json()).message.content).intent;
 };
}

