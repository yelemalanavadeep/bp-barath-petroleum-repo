// Data layer. SUPABASE is the only source of truth. This module keeps an in-memory READ CACHE that is hydrated from Supabase (RLS-filtered)
// and kept fresh by Realtime. Every write is an Edge Function call; the cache is refreshed from the confirmed server state afterwards.
// Nothing business-related is stored in localStorage.
import {supabase,fn,ApiError} from './api';import * as Auth from './auth.js';import {calcTx} from './money.js';
export type Role='OWNER'|'MANAGER'|'EMPLOYEE'|'ACCOUNTANT'|'ADMIN';
export type Fuel=string;
export interface User{id:string;uid?:string;name:string;role:Role;shift:string;active:boolean;hash:string;title:string;phone:string;nozzle?:string;mustChange?:boolean;removed?:boolean;loginDeleted?:boolean;perms?:string[];mfaRequired?:boolean;aal?:string}
export interface Tx{id:string;ts:string;empId:string;vehicle:string;reg:string;fuel:Fuel;nozzle:string;mode:'amount'|'litres';rate:number;litres:number;amount:number;pay:string;dispLitres?:number;notes:string;key?:string;calcVersion?:string}
export interface RateChange{fuel:Fuel;prev:number;next:number;by:string;ts:string;effective:string}
export interface Att{empId:string;date:string;in:string;out:string;status?:string;breaks?:{s:string;e:string}[]}
export interface Delivery{id:string;ts:string;supplier:string;ref:string;fuel:Fuel;qty:number;price:number;invoice:string;notes:string;by:string}
export interface Dip{ts:string;fuel:Fuel;expected:number;actual:number;by:string}
export interface Audit{ts:string;user:string;action:string;module:string;prev?:string;next?:string}
export interface DB{users:User[];rates:Record<Fuel,number>;rateHistory:RateChange[];txs:Tx[];att:Att[];deliveries:Delivery[];dips:Dip[];audit:Audit[];opening:Record<Fuel,number>}
export const VEHICLES:string[]=['Bike','Scooter','Car','SUV','Auto Rickshaw','Van','Lorry / Truck','Bus','Tractor','Other'];
export const PAYMENTS:string[]=['Cash','UPI','Card','Authorized Credit'];
export const NOZZLES:{id:string;disp:string;fuel:Fuel}[]=[];
export const EXP_CATS=['Employee Salaries','Electricity','Equipment Maintenance','Generator Expenses','Cleaning','Repairs','Other Expenses'];
let db:DB=empty();
function empty():DB{const d:any={users:[],rates:{},rateHistory:[],txs:[],att:[],deliveries:[],dips:[],audit:[],opening:{},attCorr:[],shiftHist:[],nozzleReadings:[],recon:[],corrections:[],expenses:[],
 settings:{name:'BHARATH PETROLEUM',owner:'',phone:'',address:'',lowStock:2500,notify:{stock:true,mismatch:true,corrections:true},pageSize:25,shiftTimes:{Morning:'06:00-14:00',Afternoon:'14:00-22:00',Night:'22:00-06:00'}}};return d}
export const get=():DB=>db;const A=()=>db as any;
export const ext=()=>A();export const settings=()=>A().settings;
export const dayKey=(d:Date)=>{const z=new Date(d.getTime()-d.getTimezoneOffset()*60000);return z.toISOString().slice(0,10)};
export const calc=calcTx;
// ---------------------------------------------------------------- subscriptions / status
const subs=new Set<()=>void>();let ver=0;
export const subscribe=(f:()=>void)=>{subs.add(f);return()=>{subs.delete(f)}};
const emit=()=>{ver++;subs.forEach(f=>f())};export const version=()=>ver;
export interface Toast{type:'ok'|'err';msg:string}
const tsubs=new Set<(t:Toast)=>void>();export const onToast=(f:(t:Toast)=>void)=>{tsubs.add(f);return()=>{tsubs.delete(f)}};
const toast=(type:'ok'|'err',msg:string)=>tsubs.forEach(f=>f({type,msg}));
export const sync={live:false,lastSync:0,error:''};
// ---------------------------------------------------------------- session
let cur:User|null=null;export const session=():User|null=>cur;
export const can=(u:User|null|undefined,perm:string)=>!!u&&!!u.perms&&u.perms.includes(perm);
export const canAny=(u:User|null|undefined,perms:string[])=>perms.some(p=>can(u,p));
const TITLE:Record<string,string>={EMPLOYEE:'Fuel Attendant',MANAGER:'Manager',ACCOUNTANT:'Accountant',OWNER:'Owner',ADMIN:'Administrator'};
export function setSession(u:any){cur=null;if(!u)return;cur={id:u.userId||u.id,uid:u.uid||u.id,name:u.name,role:u.role,shift:'-',active:true,hash:'',title:TITLE[u.role]||u.role,phone:u.phone||'',perms:u.permissions||[],mfaRequired:!!u.mfaRequired,aal:u.aal};decorate()}
function decorate(){if(!cur)return;const t=db.users.find(x=>x.uid===cur!.uid);if(t){cur.shift=t.shift;cur.nozzle=t.nozzle;cur.phone=t.phone||cur.phone}}
export async function bootstrapSession():Promise<User|null>{const u=await Auth.me();setSession(u);return cur}
export const logout=async()=>{cur=null;stopRealtime();db=empty();await Auth.logout();emit()};
// ---------------------------------------------------------------- loading from Supabase
const num=(x:any)=>x===null||x===undefined?0:+x;
const pad=(n:number,w:number)=>String(n).padStart(w,'0');
const numOf=(id:string)=>{const n=parseInt(String(id).replace(/\D/g,''),10);if(!Number.isFinite(n))throw new Error('Invalid record.');return n};
const hm=(s:string|null)=>s||'';
const j2s=(v:any)=>v===null||v===undefined?undefined:typeof v==='string'?v:JSON.stringify(v);
async function all(table:string,select:string,col:string,asc=true,max=100000):Promise<any[]>{
 const out:any[]=[];for(let from=0;from<max;from+=1000){const {data,error}=await supabase.from(table).select(select).order(col,{ascending:asc}).range(from,from+999);if(error)throw error;out.push(...(data||[]));if(!data||data.length<1000)break}return out}
let codeOf=new Map<string,string>();const code=(id:string|null)=>id?(codeOf.get(id)||(cur&&id===cur.uid?cur.id:'-')):'-';
const LOADERS:Record<string,()=>Promise<void>>={
 async users(){const r=await all('profiles','id,user_code,full_name,role,status,phone,employee_profiles(shift,nozzle,phone)','created_at');
  codeOf=new Map(r.map((p:any)=>[p.id,p.user_code]));
  db.users=r.filter((p:any)=>p.role!=='ADMIN').map((p:any)=>{const e=Array.isArray(p.employee_profiles)?p.employee_profiles[0]:p.employee_profiles;
   return{id:p.user_code,uid:p.id,name:p.full_name,role:p.role,shift:e?.shift||(p.role==='EMPLOYEE'?'Morning':'-'),nozzle:e?.nozzle||undefined,active:p.status==='ACTIVE',hash:'',title:TITLE[p.role]||p.role,phone:e?.phone||p.phone||'',removed:p.status==='REMOVED',loginDeleted:p.status==='LOGIN_DELETED'}});
  if(cur&&!codeOf.has(cur.uid!))codeOf.set(cur.uid!,cur.id);decorate()},
 async rates(){const [ft,fr]=await Promise.all([all('fuel_types','code,opening_litres','code'),all('fuel_rates','id,fuel_code,rate,prev_rate,effective_from,updated_by,created_at','id')]);
  const now=Date.now(),rates:Record<string,number>={},opening:Record<string,number>={},best:Record<string,any>={};
  ft.forEach((f:any)=>{rates[f.code]=0;opening[f.code]=num(f.opening_litres)});
  fr.forEach((r:any)=>{if(new Date(r.effective_from).getTime()<=now){const b=best[r.fuel_code];if(!b||r.effective_from>b.effective_from||(r.effective_from===b.effective_from&&r.id>b.id))best[r.fuel_code]=r}});
  Object.entries(best).forEach(([k,r]:any)=>{rates[k]=num(r.rate)});
  db.rates=rates;db.opening=opening;db.rateHistory=fr.slice().reverse().map((r:any)=>({fuel:r.fuel_code,prev:num(r.prev_rate),next:num(r.rate),by:code(r.updated_by),ts:r.created_at,effective:r.effective_from}))},
 async nozzles(){const r=await all('nozzles','id,dispenser,fuel_code,active','id');NOZZLES.splice(0,NOZZLES.length,...r.filter((n:any)=>n.active).map((n:any)=>({id:n.id,disp:n.dispenser,fuel:n.fuel_code})))},
 async settings(){const {data,error}=await supabase.from('app_settings').select('key,value');if(error)throw error;const s=A().settings;
  (data||[]).forEach((r:any)=>{if(r.key==='business')Object.assign(s,r.value);else if(r.key==='vehicles'){s.vehicles=r.value;VEHICLES.splice(0,VEHICLES.length,...r.value)}else if(r.key==='payments'){s.payments=r.value;PAYMENTS.splice(0,PAYMENTS.length,...r.value)}else s[r.key]=r.value})},
 async txs(){const r=await all('transactions','id,txn_no,idempotency_key,employee_id,fuel_code,rate,entered_mode,litres,amount,calc_version,payment_method,nozzle_id,dispenser_litres,vehicle_type,registration,notes,created_at','txn_no');
  db.txs=r.map((t:any)=>({id:'TXN-'+pad(t.txn_no,6),ts:t.created_at,empId:code(t.employee_id),vehicle:t.vehicle_type||'',reg:t.registration||'',fuel:t.fuel_code,nozzle:t.nozzle_id||'',mode:t.entered_mode,rate:num(t.rate),litres:num(t.litres),amount:num(t.amount),pay:t.payment_method,dispLitres:t.dispenser_litres===null?undefined:num(t.dispenser_litres),notes:t.notes||'',key:t.idempotency_key,calcVersion:t.calc_version}));
  A()._txById=new Map(r.map((t:any)=>[t.id,t.txn_no]))},
 async corr(){const r=await all('corrections','id,transaction_id,requested_by,reason,requested_change,status,note,reviewed_by,created_at','id',false);const m:Map<string,number>=A()._txById||new Map();
  const T=(s:string)=>s[0]+s.slice(1).toLowerCase();
  A().corrections=r.map((c:any)=>({id:'COR-'+pad(c.id,3),txId:m.has(c.transaction_id)?'TXN-'+pad(m.get(c.transaction_id)!,6):'-',empId:code(c.requested_by),reason:c.reason,requested:c.requested_change,status:T(c.status),note:c.note||'',reviewer:c.reviewed_by?code(c.reviewed_by):undefined,ts:c.created_at}))},
 async att(){const r=await all('attendance','employee_id,work_date,clock_in,clock_out,status,attendance_breaks(started,ended,id)','work_date');
  db.att=r.map((a:any)=>({empId:code(a.employee_id),date:a.work_date,in:hm(a.clock_in),out:hm(a.clock_out),status:a.status||undefined,breaks:(a.attendance_breaks||[]).sort((x:any,y:any)=>x.id-y.id).map((b:any)=>({s:b.started,e:b.ended||''}))}))},
 async attCorr(){const r=await all('attendance_corrections','id,employee_id,work_date,clock_in,clock_out,reason,status,reviewed_by,created_at','id',false);
  A().attCorr=r.map((c:any)=>({id:'ATC-'+pad(c.id,3),empId:code(c.employee_id),date:c.work_date,in:c.clock_in,out:c.clock_out||'',reason:c.reason,status:c.status,reviewer:c.reviewed_by?code(c.reviewed_by):undefined,ts:c.created_at}))},
 async shift(){const r=await all('shift_history','employee_id,from_shift,to_shift,nozzle,assigned_by,created_at','id',false);
  A().shiftHist=r.map((h:any)=>({empId:code(h.employee_id),from:h.from_shift,to:h.to_shift,nozzle:h.nozzle,by:code(h.assigned_by),ts:h.created_at}))},
 async deliv(){const r=await all('fuel_deliveries','id,fuel_code,supplier,ref,quantity,price,invoice,notes,created_by,created_at','id',false);
  db.deliveries=r.map((d:any)=>({id:'DEL-'+pad(d.id,3),ts:d.created_at,supplier:d.supplier,ref:d.ref||'',fuel:d.fuel_code,qty:num(d.quantity),price:num(d.price),invoice:d.invoice||'',notes:d.notes||'',by:code(d.created_by)}))},
 async dips(){const r=await all('tank_dips','fuel_code,expected,actual,created_by,created_at','id',false);db.dips=r.map((d:any)=>({ts:d.created_at,fuel:d.fuel_code,expected:num(d.expected),actual:num(d.actual),by:code(d.created_by)}))},
 async readings(){const r=await all('nozzle_readings','nozzle_id,read_date,shift,employee_code,opening,closing,litres,created_by,created_at','id',false);
  A().nozzleReadings=r.map((n:any)=>({nozzle:n.nozzle_id,date:n.read_date,shift:n.shift,emp:n.employee_code||'',open:num(n.opening),close:num(n.closing),litres:num(n.litres),by:code(n.created_by),ts:n.created_at}))},
 async recon(){const r=await all('shift_reconciliations','id,employee_id,shift_date,expected,actual,diff,status,notes,review_note,reviewed_by,created_at','id',false);
  A().recon=r.map((x:any)=>({id:'REC-'+pad(x.id,3),empId:code(x.employee_id),date:x.shift_date,expected:x.expected,actual:x.actual,diff:num(x.diff),status:x.status,notes:x.notes||'',reviewNote:x.review_note||'',reviewer:x.reviewed_by?code(x.reviewed_by):undefined,ts:x.created_at}))},
 async exp(){const r=await all('expenses','id,title,category,amount,expense_date,payment,description,receipt_name,receipt_data,created_by','id',false);
  A().expenses=r.map((e:any)=>({id:'EXP-'+pad(e.id,3),title:e.title,category:e.category,amount:num(e.amount),date:e.expense_date,pay:e.payment||'Cash',description:e.description||'',receipt:e.receipt_data||undefined,receiptName:e.receipt_name||undefined,by:code(e.created_by)}))},
 async audit(){const {data,error}=await supabase.from('audit_log').select('user_code,action,module,prev,next,created_at').order('id',{ascending:false}).limit(500);if(error)throw error;
  db.audit=(data||[]).map((a:any)=>({ts:a.created_at,user:a.user_code||'-',action:a.action,module:a.module,prev:j2s(a.prev),next:j2s(a.next)}))}};
const ORDER=['users','rates','nozzles','settings','txs','corr','att','attCorr','shift','deliv','dips','readings','recon','exp','audit'];
const TABLE_GROUP:Record<string,string[]>={employee_profiles:['users'],fuel_rates:['rates'],fuel_types:['rates'],nozzles:['nozzles'],app_settings:['settings'],transactions:['txs','corr'],corrections:['corr'],attendance:['att'],attendance_breaks:['att'],attendance_corrections:['attCorr'],shift_history:['shift','users'],fuel_deliveries:['deliv'],tank_dips:['dips'],nozzle_readings:['readings'],shift_reconciliations:['recon'],expenses:['exp'],audit_log:['audit']};
/** Reloads the named groups from Supabase (RLS-filtered). Users/rates load first because other groups map ids to User IDs. */
export async function refresh(groups:string[]=ORDER){
 const g=ORDER.filter(x=>groups.includes(x));const first=g.filter(x=>x==='users');const rest=g.filter(x=>x!=='users');
 try{for(const k of first)await LOADERS[k]();await Promise.all(rest.filter(k=>k!=='txs'&&k!=='corr').map(k=>LOADERS[k]()));
  if(rest.includes('txs'))await LOADERS.txs();if(rest.includes('corr'))await LOADERS.corr();
  sync.lastSync=Date.now();sync.error='';emit()}
 catch(e:any){sync.error=e?.message||'Could not load data.';emit();throw new ApiError(sync.error,'LOAD')}}
export const syncRates=async()=>{try{await refresh(['rates']);return true}catch{return false}};
/** Initial hydrate after sign-in: users first (to map ids), then everything else. Throws on failure so the UI can offer Retry. */
export async function hydrate(){await refresh(ORDER);startRealtime()}
// ---------------------------------------------------------------- realtime
let chan:any=null,pend=new Set<string>(),tmr:any=null,poll:any=null,boundWin=false;
const flush=()=>{const g=[...pend];pend=new Set();tmr=null;refresh(g).catch(()=>{})};
function startRealtime(){stopRealtime();
 let c=supabase.channel('bp-live');
 Object.keys(TABLE_GROUP).forEach(t=>{c=c.on('postgres_changes',{event:'*',schema:'public',table:t},()=>{TABLE_GROUP[t].forEach(x=>pend.add(x));if(!tmr)tmr=setTimeout(flush,250)})});
 let first=true;
 chan=c.subscribe((st:string)=>{const was=sync.live;sync.live=st==='SUBSCRIBED';if(sync.live&&!first&&!was)refresh().catch(()=>{});if(st==='SUBSCRIBED')first=false;emit()});
 poll=setInterval(()=>{if(cur)refresh(sync.live?['users']:undefined).catch(()=>{})},sync.live?60000:30000);   // fallback when the realtime socket is down
 if(!boundWin){boundWin=true;window.addEventListener('online',()=>{if(cur)refresh().catch(()=>{})});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cur)refresh().catch(()=>{})})}}
function stopRealtime(){if(chan){supabase.removeChannel(chan);chan=null}if(poll){clearInterval(poll);poll=null}if(tmr){clearTimeout(tmr);tmr=null}pend=new Set();sync.live=false}
// ---------------------------------------------------------------- reads
export function listTxs(u:User):Tx[]{return u.role==='EMPLOYEE'?db.txs.filter(t=>t.empId===u.id):db.txs}
export function listAtt(u:User):Att[]{return u.role==='EMPLOYEE'?db.att.filter(a=>a.empId===u.id):db.att}
export function stock(f:Fuel){const sold=db.txs.filter(t=>t.fuel===f).reduce((s,t)=>s+t.litres,0),rec=db.deliveries.filter(d=>d.fuel===f).reduce((s,d)=>s+d.qty,0),o=db.opening[f]||0;return{opening:o,received:rec,sold,expected:o+rec-sold}}
export function expectedFor(empId:string,date:string){const t=db.txs.filter(x=>x.empId===empId&&dayKey(new Date(x.ts))===date);const s=(p:string)=>+t.filter(x=>x.pay===p).reduce((a,x)=>a+x.amount,0).toFixed(2);return{Cash:s('Cash'),UPI:s('UPI'),Card:s('Card'),Credit:s('Authorized Credit')}}
export const fuels=()=>Object.keys(db.rates);
export const sellableFuels=()=>Object.keys(db.rates).filter(f=>NOZZLES.some(n=>n.fuel===f));
// ---------------------------------------------------------------- writes (server-validated; cache refreshed from confirmed state)
async function op(action:string,body:Record<string,any>,groups:string[],okMsg?:string){
 try{await fn('business-ops',{action,...body});await refresh(groups).catch(()=>{});if(okMsg)toast('ok',okMsg)}
 catch(e:any){toast('err',e.message);throw e}}
export async function addTx(u:User,i:{vehicle:string;reg:string;fuel:Fuel;nozzle:string;mode:'amount'|'litres';value:number;pay:string;dispLitres?:number;notes:string;key?:string}):Promise<Tx>{
 try{const key=i.key||crypto.randomUUID();
  // NOTE: no rate is sent. The server uses the latest verified rate and the key makes a retry harmless (no duplicate sale).
  const r=await fn('transactions',{key,fuel:i.fuel,mode:i.mode,value:i.value,payment:i.pay,nozzle:i.nozzle,dispLitres:i.dispLitres,vehicle:i.vehicle,reg:i.reg,notes:i.notes},{retry:true});
  await refresh(['txs','rates','audit']).catch(()=>{});const t=db.txs.find(x=>x.id===r.id);toast('ok','Transaction saved');
  return t||{id:r.id,ts:r.tx.created_at,empId:u.id,vehicle:i.vehicle,reg:i.reg.toUpperCase(),fuel:i.fuel,nozzle:i.nozzle,mode:i.mode,rate:num(r.tx.rate),litres:num(r.tx.litres),amount:num(r.tx.amount),pay:i.pay,notes:i.notes,key,calcVersion:r.tx.calc_version}}
 catch(e:any){toast('err',e.message);throw e}}
export async function setRateCentral(_u:User,fuel:Fuel,next:number){
 if(!(next>0&&next<1000))throw new Error('Enter a valid rate between 0 and 1000.');
 try{await fn('fuel-rates',{action:'set',fuel,rate:next});await refresh(['rates','audit']);toast('ok',fuel+' rate updated for all users')}catch(e:any){toast('err',e.message);throw e}}
export const clock=(_u:User,kind:'in'|'out')=>op('clock',{kind},['att','audit'],kind==='in'?'Clocked in':'Clocked out');
export const startBreak=(_u:User)=>op('break',{kind:'start'},['att','audit'],'Break started');
export const endBreak=(_u:User)=>op('break',{kind:'end'},['att','audit'],'Break ended');
export const markAtt=(_u:User,empId:string,date:string,status:string)=>op('mark-attendance',{emp:empId,date,status},['att','audit'],'Attendance saved');
export const requestAttCorr=(_u:User,date:string,i:string,o:string,reason:string)=>op('request-attendance-correction',{date,in:i,out:o,reason},['attCorr','audit'],'Request submitted');
export const reviewAttCorr=(_u:User,id:string,status:string)=>op('review-attendance-correction',{id:numOf(id),status},['attCorr','att','audit'],'Review saved');
export const assign=(_u:User,empId:string,shift:string,nozzle:string)=>op('assign',{emp:empId,shift,nozzle},['users','shift','audit'],'Assignment saved');
export const addDelivery=(_u:User,d:Omit<Delivery,'id'|'ts'|'by'>)=>op('add-delivery',{fuel:d.fuel,supplier:d.supplier,ref:d.ref,qty:d.qty,price:d.price,invoice:d.invoice,notes:d.notes},['deliv','audit'],'Delivery recorded');
export const addDip=(_u:User,fuel:Fuel,actual:number)=>op('add-dip',{fuel,actual},['dips','audit'],'Reconciliation saved');
export const addReading=(_u:User,r:{nozzle:string;date:string;shift:string;open:number;close:number;emp:string})=>op('add-reading',r,['readings','audit'],'Reading saved');
export const submitShift=(_u:User,a:{Cash:number;UPI:number;Card:number},notes:string)=>op('submit-shift',{cash:a.Cash,upi:a.UPI,card:a.Card,notes},['recon','audit'],'Shift closing submitted');
export const reviewRecon=(_u:User,id:string,status:string,note:string)=>op('review-recon',{id:numOf(id),status,note},['recon','audit'],'Review saved');
export const saveExpense=(_u:User,e:any)=>op('save-expense',{id:e.id?numOf(e.id):undefined,title:e.title,category:e.category,amount:e.amount,date:e.date,pay:e.pay,description:e.description,receiptName:e.receiptName,receipt:e.receipt},['exp','audit'],'Expense saved');
export const requestCorrection=(_u:User,txId:string,reason:string,requested:string)=>op('request-correction',{txnNo:numOf(txId),reason,requested},['corr','audit'],'Request submitted');
export const reviewCorrection=(_u:User,id:string,status:string,note:string)=>op('review-correction',{id:numOf(id),status:status.toUpperCase(),note},['corr','audit'],'Review saved');
export const saveSettings=(_u:User,s:any)=>op('save-settings',{values:{business:{name:String(s.name).trim(),owner:String(s.owner).trim(),phone:String(s.phone||''),address:String(s.address||''),lowStock:+s.lowStock}}},['settings','audit'],'Settings saved');
export const saveLists=(_u:User,v:string[],p:string[])=>op('save-settings',{values:{vehicles:v.map(x=>x.trim()).filter(Boolean),payments:p.map(x=>x.trim()).filter(Boolean)}},['settings','audit'],'Lists saved');
export const savePrefs=(_u:User,n:any,ps:number,st:any)=>op('save-settings',{values:{notify:n,pageSize:ps,shiftTimes:st}},['settings','audit'],'Preferences saved');
export const addNozzle=(_u:User,id:string,disp:string,fuel:string)=>op('add-nozzle',{id,disp,fuel},['nozzles','audit'],'Nozzle added');
export async function addFuel(_u:User,name:string,rate:number,nozzle:string,disp:string){
 try{await fn('fuel-rates',{action:'add-fuel',name,rate,nozzle,disp});await refresh(['rates','nozzles','audit']);toast('ok','Fuel added')}catch(e:any){toast('err',e.message);throw e}}
export async function toggleUser(_u:User,id:string){const t=db.users.find(x=>x.id===id);if(!t||!t.uid)throw new Error('Cannot change this account.');
 try{await fn('admin-accounts',{action:'set-status',profileId:t.uid,status:t.active?'DISABLED':'ACTIVE'});await refresh(['users']);toast('ok',t.active?'Account deactivated':'Account activated')}catch(e:any){toast('err',e.message);throw e}}
// Business records are append-only in the central database, so a browser can no longer wipe them. Use Supabase backups/point-in-time recovery.
export async function resetDemo(_u:User):Promise<void>{throw new Error('Erasing business records is disabled in the online system (records are append-only). Contact your platform administrator.')}
