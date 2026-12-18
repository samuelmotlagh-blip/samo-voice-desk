import { WebSocketServer } from 'ws';
import { createRelay } from './desk.mjs';
function reject(socket,status){socket.end('HTTP/1.1 '+status+'\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')}
export function attachRelayTransport(service,{authorize,classify}){
 const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false});
 service.on('upgrade',(req,socket,head)=>{
  if(req.url!=='/relay') return reject(socket,'404 Not Found');
  if(!authorize(req)) return reject(socket,'403 Forbidden');
  if(wss.clients.size>=12) return reject(socket,'503 Service Unavailable');
  wss.handleUpgrade(req,socket,head,connection=>wss.emit('connection',connection));
 });
 wss.on('connection',connection=>{
  const relay=createRelay({classify});
  let messages=0;
  const timer=setTimeout(()=>connection.close(1000,'demo session timed out'),120000);
  timer.unref();
  connection.on('close',()=>clearTimeout(timer));
  connection.on('error',()=>{});
  connection.on('message',async(data,binary)=>{
   if(binary||++messages>40) return connection.close(1008,'invalid frame or session limit');
   let event; try{event=JSON.parse(data.toString('utf8'))}catch{return connection.close(1007,'expected JSON')};
   try{
    const responses=await relay(event);
    for(const response of responses) if(connection.readyState===1) connection.send(JSON.stringify(response));
   }catch{connection.close(1011,'relay failed')}
  });
 });
 return wss;
}

