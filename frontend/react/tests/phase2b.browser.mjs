// Run from frontend/react with Node 24 and installed Microsoft Edge.
import { createServer } from 'node:http';
import { build } from 'vite';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
let files;
const base='/vehicle-rental-app';
const frontend=createServer((req,res)=>{
 const file = req.url.split('?')[0].slice(base.length+1) || 'index.html';
 const key=files.has(file)?file:'index.html';
 const type=key.endsWith('.js')?'text/javascript':key.endsWith('.css')?'text/css':'text/html';
 res.writeHead(200,{'Content-Type':type});res.end(files.get(key));
});
const vehicle={id:7,name:'Baseline Fleet Car',brand:'Mock',model:'Car',category:'Car',color:'White',transmission:'automatic',fuel_type:'petrol',seats:4,manufacturing_year:2025,price_per_day:'999.99',is_available:true,status:'available'};
const booking={id:42,customer_id:3,vehicle_id:7,start_date:'2099-01-01T00:00:00',end_date:'2099-01-04T00:00:00',created_at:'2098-12-01T00:00:00',price_per_day:'234.56',total_amount:'703.68',number_of_days:3,status:'pending'};
const token=role=>'a.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+1200,role})).toString('base64url')+'.b';
let catalogError = false;
let slowStarted = false;
let holdQuote = false;
let quoteMode = 'available';
let postMode = 'success';
let quotePrice = '234.56';
let postCount = 0;
let posted;
const queryHistory = [];
const api=createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const send=(status,data)=> {
   res.writeHead(status,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS'});
   res.end(JSON.stringify(data));
 };
 if(req.method==='OPTIONS') return send(204,null);
 if(url.pathname==='/api/vehicles') {
   const params=Object.fromEntries(url.searchParams);
   queryHistory.push(params);
   const page=Number(params.page);
   const payload=(items,total,total_pages)=>({items,page,page_size:12,total,total_pages});
   if(catalogError) return send(503,{detail:'Mock catalog unavailable'});
   if(params.search==='slow') {
     slowStarted=true;return setTimeout(()=>send(200,payload([{...vehicle,name:'Obsolete Fleet Car'}],1,1)),650);
   }
   if(params.search==='empty') return send(200,payload([],0,0));
   if(params.search==='compact') return send(200,payload([{...vehicle,name:page===2?'Page Two Compact':'Page One Compact'}],13,2));
   return send(200,payload([vehicle],1,1));
 }
 if(url.pathname==='/api/vehicles/7') return send(200,vehicle);
 if(url.pathname==='/api/vehicles/7/quote') {
   const quote={vehicle_id:7,pickup_date:url.searchParams.get('pickup_date'),return_date:url.searchParams.get('return_date'),available:quoteMode==='available',number_of_days:3,price_per_day:quotePrice,currency:'LKR',total_amount:quotePrice==='234.56'?'703.68':'750.00'};
   if(holdQuote) return setTimeout(()=>send(200,quote),400);
   return send(200,quote);
 }
 if(url.pathname==='/api/bookings' && req.method==='POST') {
   postCount++;
   let body='';
   req.on('data',chunk=>body+=chunk);
   req.on('end',()=>{
     posted=JSON.parse(body);
     if(postMode==='price') {quotePrice='250.00';return send(409,{detail:'The daily price has changed. Review the updated quote.'});}
     if(postMode==='ambiguous') return send(502,{detail:'Mock gateway failure'});
     return setTimeout(()=>send(201,{...booking,price_per_day:posted.quoted_price_per_day}),250);
   });
   return;
 }
 if(url.pathname==='/api/bookings/my/42') return send(200,booking);
 return send(404,{detail:'Mock route missing'});
});
const listen=(server,port)=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
let edge, socket, stage='mock servers';
try{
 await listen(api,0);
 const fixtureUrl = 'http://127.0.0.1:' + api.address().port + '/api';
 const outputs = await build({
   configLoader:'runner', logLevel:'silent',
   define:{'import.meta.env.VITE_API_BASE_URL': JSON.stringify(fixtureUrl)},
   build:{write:false,emptyOutDir:false,copyPublicDir:false},
 });
 files = new Map((Array.isArray(outputs)?outputs:[outputs]).flatMap(o=>o.output).map(o=>[o.fileName,o.code ?? o.source]));
 await listen(frontend,0);
 const origin='http://127.0.0.1:'+frontend.address().port+base;
 stage='headless Edge';
 const edgeExecutable = process.env.RENTAL_TEST_EDGE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
 edge=spawn(edgeExecutable,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+mkdtempSync(join(tmpdir(),'rental-phase2a-edge-')),'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
 const browserUrl=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('Edge DevTools unavailable')),35000);
  edge.once('error',reject);edge.once('exit',()=>reject(new Error('Edge exited')));
  edge.stderr.on('data',buffer=>{const match=String(buffer).match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timer);resolve(match[1]);}});
 });
 const port=new URL(browserUrl).port;
 const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
 let seq = 0;
 const pending = new Map();
 socket.addEventListener('message', ({ data }) => {
   const message = JSON.parse(data);
   const request = pending.get(message.id);
   if (!request) return;
   pending.delete(message.id);
   if (message.error) request.reject(new Error(message.error.message));
   else request.resolve(message.result);
 });
 const call = (method, params = {}) => new Promise((resolve, reject) => {
   const id = ++seq;
   pending.set(id, { resolve, reject });
   socket.send(JSON.stringify({ id, method, params }));
 });
 await call('Runtime.enable');
 socket.addEventListener('message',({data})=>{const m=JSON.parse(data);if(m.method==='Runtime.exceptionThrown')console.log('Browser runtime:',m.params.exceptionDetails.exception?.description?.split('\n')[0]);});
 const read=async expression=>{
  const r=await call('Runtime.evaluate',{expression,returnByValue:true});
  if(r.exceptionDetails) throw new Error('Browser expression failed');
  return r.result.value;
 };
 const wait=async expression=>{
  const until=Date.now()+6500;
  while(Date.now()<until){try{if(await read(expression))return;}catch{}await new Promise(r=>setTimeout(r,70));}
  throw new Error('Timed out: '+expression);
 };
 const content=t=>'document.body?.innerText.includes('+JSON.stringify(t)+')';
 const go=async path=>{await call('Page.navigate',{url:origin+path});await wait('location.pathname === '+JSON.stringify(base+path));};
 const type=async (selector,value)=>read('(()=>{const el=document.querySelector('+JSON.stringify(selector)+');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,'+JSON.stringify(value)+');el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));return true;})()');
 const click=async text=>read('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==='+JSON.stringify(text)+').click()');
 const submit=async selector=>read('document.querySelector('+JSON.stringify(selector)+').closest("form").requestSubmit()');

 stage='browser session';
 await go('/login');await wait('Boolean(document.querySelector("#email"))');
 await read('localStorage.setItem("token",'+JSON.stringify(token('customer'))+');localStorage.setItem("role","customer")');
 stage='catalog date range, stable sort request, pagination and reset';
 await go('/vehicles');await wait(content('Baseline Fleet Car'));
 const lastQuery=()=>queryHistory.at(-1);
 const select=async (selector,value)=>read('(()=>{const el=document.querySelector('+JSON.stringify(selector)+');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set.call(el,'+JSON.stringify(value)+');el.dispatchEvent(new Event("change",{bubbles:true}));return true;})()');
 await type('#vehicle-search','compact');
 await type('#vehicle-pickup-date','2099-01-02');await type('#vehicle-return-date','2099-01-04');
 await select('#vehicle-sort','price_asc');await submit('#vehicle-search');await wait(content('Page One Compact'));
 assert.deepEqual(lastQuery(),{search:'compact',pickup_date:'2099-01-02',return_date:'2099-01-04',sort:'price_asc',page:'1',page_size:'12'});
 await click('Next page');await wait(content('Page Two Compact'));
 assert.equal(lastQuery().pickup_date,'2099-01-02');assert.equal(lastQuery().page,'2');
 assert.equal(await read('document.querySelector("#vehicle-search").value'),'compact');
 await click('Previous page');await wait(content('Page One Compact'));
 await click('Next page');await wait(content('Page Two Compact'));
 await select('#vehicle-sort','price_desc');await submit('#vehicle-search');await wait(content('Page One Compact'));
 assert.equal(lastQuery().page,'1');assert.equal(lastQuery().sort,'price_desc');
 await read('Array.from(document.querySelectorAll("a")).find(a=>a.textContent.includes("Explore vehicle")).click()');
 await wait(content('LKR 703.68'));
 assert.equal(await read('document.querySelector("#start_date").value'),'2099-01-02');
 assert.equal(await read('document.querySelector("#end_date").value'),'2099-01-04');
 stage='catalog stale response, both reset controls and retry';
 await go('/vehicles');await wait(content('Baseline Fleet Car'));
 await type('#vehicle-search','slow');await submit('#vehicle-search');
 for(let i=0;i<30&&!slowStarted;i++)await new Promise(r=>setTimeout(r,30));
 assert.equal(slowStarted,true);
 await click('Reset filters');await wait(content('Baseline Fleet Car'));await new Promise(r=>setTimeout(r,700));
 assert.equal(await read(content('Obsolete Fleet Car')),false);
 assert.deepEqual(lastQuery(),{sort:'newest',page:'1',page_size:'12'});
 await type('#vehicle-search','empty');await submit('#vehicle-search');await wait('document.querySelectorAll(".vehicles-empty-state button").length === 1');
 await read('document.querySelector(".vehicles-empty-state button").click()');await wait(content('Baseline Fleet Car'));
 catalogError=true;await go('/vehicles');await wait(content('Mock catalog unavailable'));
 catalogError=false;await read('document.querySelector(".vehicles-error-box button").click()');await wait(content('Baseline Fleet Car'));
 stage='quote invalidation, price change and blocked dates';
 await go('/vehicles/7');await wait('Boolean(document.querySelector("#start_date"))');
 const disabled='document.querySelector(".detail-booking-form button[type=submit]").disabled';
 assert.equal(await read(disabled),true);
 await type('#start_date','2099-01-02');await type('#end_date','2099-01-04');
 await wait(content('LKR 703.68'));assert.equal(await read(disabled),false);
 holdQuote=true;quoteMode='unavailable';await type('#end_date','2099-01-05');
 await wait(content('Checking rental availability...'));assert.equal(await read(disabled),true);
 await wait(content('Unavailable for these dates'));assert.equal(await read(disabled),true);
 quoteMode='available';holdQuote=false;await type('#end_date','2099-01-06');await wait(content('LKR 703.68'));
 postMode='price';await submit('#start_date');await wait(content('price has changed'));
 await wait(content('LKR 750.00'));assert.equal(await read('document.querySelector("#end_date").value'),'2099-01-06');
 assert.equal(posted.quoted_price_per_day,'234.56');
 stage='success, double submission and working View Booking';
 postMode='success';
 await read('(()=>{const f=document.querySelector(".detail-booking-form");f.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));f.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));return true;})()');
 await wait(content('Request #42 is pending confirmation'));
 assert.equal(postCount,2);assert.equal(posted.quoted_price_per_day,'250.00');
 await read('Array.from(document.querySelectorAll("a")).find(a=>a.textContent.includes("View Booking")).click()');
 await wait('location.pathname.endsWith("/my-bookings/42")');await wait(content('234.56'));
 stage='ambiguous booking failure';
 postMode='ambiguous';
 await go('/vehicles/7');await wait('Boolean(document.querySelector("#start_date"))');
 await type('#start_date','2099-01-02');await type('#end_date','2099-01-04');await wait(content('LKR 750.00'));
 await submit('#start_date');await wait(content('Booking status unknown'));
 await new Promise(r=>setTimeout(r,650));
 assert.equal(postCount,3);assert.equal(await read(disabled),true);
 assert.equal(await read('document.querySelector("#end_date").value'),'2099-01-04');
 assert.ok(await read(content('Check My Bookings')));
 console.log('Browser passed: date and sort query, preserved pagination filters, both resets, response race, empty and retry states, date-prefilled details, quote invalidation and reprice, unavailable quote, duplicate submit guard, pending reference and View Booking, and ambiguous failure without retry.');
 } catch (error) {
   console.error('Browser check failed at ' + stage + ': ' + error.message);
   process.exitCode = 1;
 } finally {
   socket?.close();
   edge?.kill();
   frontend.closeAllConnections();
   api.closeAllConnections();
   frontend.close();
   api.close();
 }


