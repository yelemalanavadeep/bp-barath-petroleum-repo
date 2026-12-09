import {useState,useEffect,useRef,useCallback} from 'react';import {Routes,Route,Navigate,NavLink,useLocation,useNavigate} from 'react-router-dom';
import {LayoutDashboard,Fuel,List,IndianRupee,Clock,Boxes,Users,LogOut,Car,Gauge,Scale,Receipt,FileEdit,FileText,Bell,Settings as Cog,KeyRound,ShieldCheck,Shield,RefreshCw} from 'lucide-react';
import * as D from './db';import {User,Toast,session,logout,canAny,settings} from './db';import {configured,whenExpired,supabase} from './api';import * as Auth from './auth.js';
import {Vehicles,Nozzles,Recon,Expenses,Corrections,Reports,Notifications,SettingsPage} from './pages2';
import {Login,Dashboard,NewTx,Txs,Rates,Stock,Employees} from './pages';
import {Attendance,Profile,ChangePassword} from './pages3';
import {AccountManagement} from './pages4';import {MigrationPage} from './migrate';import {AdminDashboard,MfaGate} from './admin';
export const Logo=()=><svg width="34" height="34" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#16a34a"/><path d="M20 7c6 8 9 12 9 17a9 9 0 0 1-18 0c0-5 3-9 9-17z" fill="#0f1b2d"/><path d="M15 25h10" stroke="#4ade80" strokeWidth="3" strokeLinecap="round"/></svg>;
// route -> permission(s) that unlock it (any-of). Permissions come from the server; the server re-checks every action regardless of what is shown here.
const NAV:[string,string,any,string[]|null][]=[
['/','Dashboard',LayoutDashboard,null],
['/new','New Transaction',Fuel,['tx.create']],
['/txs','Transactions',List,['tx.read_all','tx.read_own']],
['/rates','Fuel Rates',IndianRupee,['rate.change','tx.read_all']],
['/attendance','Attendance',Clock,['attendance.read_all','attendance.clock','attendance.read_own']],
['/stock','Fuel Stock',Boxes,['stock.read']],
['/employees','Employees',Users,['staff.read']],
['/vehicles','Vehicle Analytics',Car,['tx.read_all']],
['/nozzles','Dispensers & Nozzles',Gauge,['nozzle.reading']],
['/recon','Shift & Reconciliation',Scale,['recon.read_all','shift.close']],
['/expenses','Expenses',Receipt,['expense.read']],
['/corrections','Corrections',FileEdit,['correction.review','correction.request']],
['/reports','Reports',FileText,['tx.read_all']],
['/notifications','Notifications & Audit',Bell,null],
['/accounts','Account Management',ShieldCheck,['accounts.manage_staff']],
['/settings','Settings',Cog,['settings.manage']],
['/migration','Legacy Data Migration',FileText,['data.import']],
['/password','Change Password',KeyRound,null]];
const ADMIN_NAV:[string,string,any,string[]|null][]=[['/admin','Admin Dashboard',Shield,null],['/password','Change Password',KeyRound,null]];
type Phase='boot'|'login'|'mfa'|'loading'|'error'|'ready';
export default function App(){
 const [phase,setPhase]=useState<Phase>('boot'),[err,setErr]=useState(''),[,bump]=useState(0),[toast,setToast]=useState<Toast|null>(null),[u,setU]=useState<User|null>(null);
 const loc=useLocation(),nav=useNavigate(),restored=useRef(false);
 useEffect(()=>D.subscribe(()=>bump(x=>x+1)),[]);
 useEffect(()=>D.onToast(t=>{setToast(t);setTimeout(()=>setToast(c=>c===t?null:c),t.type==='ok'?2500:6000)}),[]);
 const finish=useCallback(async()=>{const c=session();setU(c?{...c}:null);if(!c){setPhase('login');return}
  if(c.mfaRequired&&c.aal!=='aal2'){setPhase('mfa');return}
  if(c.role==='ADMIN'){setPhase('ready');return}            // platform administrators have no business-data access; nothing to load
  setPhase('loading');try{await D.hydrate();setU({...session()!});setPhase('ready')}catch(e:any){setErr(e.message||'Could not load your data.');setPhase('error')}},[]);
 const start=useCallback(async()=>{setErr('');setPhase('boot');try{await D.bootstrapSession();await finish()}catch(e:any){setErr(e.message||'Cannot reach the server.');setPhase('error')}},[finish]);
 useEffect(()=>{if(!configured){setPhase('error');setErr('The app is not connected to Supabase yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (see README).');return}start()},[start]);
 const out=useCallback(async()=>{await logout();setU(null);setPhase('login');nav('/',{replace:true})},[nav]);
 useEffect(()=>whenExpired(()=>{out()}),[out]);
 // Session restoration: also react to the Auth SDK signing us out (token revoked elsewhere)
 useEffect(()=>{const {data}=supabase.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'&&session()){D.logout().then(()=>{setU(null);setPhase('login')})}});return()=>data.subscription.unsubscribe()},[]);
 // Administrators are signed out after 15 idle minutes
 useEffect(()=>{if(!u||u.role!=='ADMIN'||phase!=='ready')return;let t:any;const reset=()=>{clearTimeout(t);t=setTimeout(()=>{Auth.clientEvent('idle_logout');out()},15*60000)};
  const ev=['click','keydown','mousemove','touchstart'];ev.forEach(e=>window.addEventListener(e,reset));reset();return()=>{clearTimeout(t);ev.forEach(e=>window.removeEventListener(e,reset))}},[u,phase,out]);
 // remember only the last route (non-sensitive UI preference)
 useEffect(()=>{if(phase!=='ready'||!u)return;
  if(!restored.current){restored.current=true;try{const s=JSON.parse(localStorage.getItem('bp_last_route')||'null');
   if(s&&s.id===u.id&&loc.pathname==='/'&&typeof s.path==='string'&&s.path.startsWith('/')&&s.path!=='/'){nav(s.path,{replace:true});return}}catch{}}
  try{localStorage.setItem('bp_last_route',JSON.stringify({id:u.id,path:loc.pathname+loc.search}))}catch{}},[u,phase,loc.pathname,loc.search,nav]);
 if(phase==='boot'||phase==='loading')return <div className="login"><div className="card" style={{textAlign:'center'}}><Logo/><h3>{phase==='boot'?'Starting…':'Loading your data…'}</h3><p style={{color:'#64748b',fontSize:13}}>Connecting to the central database.</p></div></div>;
 if(phase==='error')return <div className="login"><div className="card"><h3>Could not load</h3><div className="err">{err}</div><br/>{configured&&<button className="btn" style={{width:'100%'}} onClick={()=>session()?finish():start()}>Retry</button>}{session()&&<p style={{textAlign:'center',fontSize:13}}><a href="#" onClick={e=>{e.preventDefault();out()}}>Sign out</a></p>}</div></div>;
 if(phase==='login'||!u)return <Routes><Route path="*" element={<Login onLogin={async()=>{await D.bootstrapSession();await finish()}}/>}/></Routes>;
 if(phase==='mfa')return <MfaGate u={u} onDone={async()=>{await supabase.auth.refreshSession();await D.bootstrapSession();await finish()}} onLogout={out}/>;
 const isAdmin=u.role==='ADMIN',items=isAdmin?ADMIN_NAV:NAV.filter(n=>!n[3]||canAny(u,n[3]));
 const G=({p,children}:{p:string[];children:any})=>canAny(u,p)?children:<Navigate to="/" replace/>;
 const live=D.sync.live;
 return <div className="app"><nav className="side">
  <div className="brand"><Logo/><div>{settings().name}<small>{isAdmin?'Platform administration':'Owner: '+settings().owner}</small></div></div>
  {items.map(([to,l,I])=><NavLink key={to} to={to} end={to==='/'} className={({isActive})=>isActive?'active':''}><I size={18}/><span>{l}</span></NavLink>)}
  <div style={{marginTop:'auto',fontSize:12}}>{!isAdmin&&<div style={{marginBottom:6,color:live?'#4ade80':'#fbbf24'}} title={D.sync.lastSync?'Last sync '+new Date(D.sync.lastSync).toLocaleTimeString():''}>{live?'● Live':'○ Reconnecting…'} <a href="#" onClick={e=>{e.preventDefault();D.refresh().catch(()=>{})}} title="Refresh now"><RefreshCw size={12}/></a></div>}
  <div style={{color:'#fff'}}>{u.name}</div><div>{u.id} · {u.role}</div>
  <a href="#" onClick={e=>{e.preventDefault();out()}}><LogOut size={16}/><span>Logout</span></a></div></nav>
 <main className="main">{D.sync.error&&!isAdmin&&<div className="err">Could not refresh: {D.sync.error} <a href="#" onClick={e=>{e.preventDefault();D.refresh().catch(()=>{})}}>Retry</a></div>}
 {toast&&<div className={toast.type==='ok'?'ok':'err'} style={{position:'fixed',right:16,bottom:16,zIndex:60,maxWidth:360,boxShadow:'0 4px 18px #0003'}}>{toast.msg}</div>}
 <Routes>
  {isAdmin?<><Route path="/admin" element={<AdminDashboard u={u}/>}/><Route path="/password" element={<ChangePassword u={u}/>}/><Route path="*" element={<Navigate to="/admin" replace/>}/></>:<>
  <Route path="/" element={<Dashboard u={u}/>}/>
  <Route path="/new" element={<G p={['tx.create']}><NewTx u={u}/></G>}/>
  <Route path="/txs" element={<G p={['tx.read_all','tx.read_own']}><Txs u={u}/></G>}/>
  <Route path="/rates" element={<G p={['rate.change','tx.read_all']}><Rates u={u}/></G>}/>
  <Route path="/attendance" element={<G p={['attendance.read_all','attendance.clock','attendance.read_own']}><Attendance u={u}/></G>}/>
  <Route path="/stock" element={<G p={['stock.read']}><Stock u={u}/></G>}/>
  <Route path="/employees" element={<G p={['staff.read']}><Employees u={u}/></G>}/>
  <Route path="/employee/:id" element={<G p={['staff.read']}><Profile u={u}/></G>}/>
  <Route path="/vehicles" element={<G p={['tx.read_all']}><Vehicles u={u}/></G>}/>
  <Route path="/nozzles" element={<G p={['nozzle.reading']}><Nozzles u={u}/></G>}/>
  <Route path="/recon" element={<G p={['recon.read_all','shift.close']}><Recon u={u}/></G>}/>
  <Route path="/expenses" element={<G p={['expense.read']}><Expenses u={u}/></G>}/>
  <Route path="/corrections" element={<G p={['correction.review','correction.request']}><Corrections u={u}/></G>}/>
  <Route path="/reports" element={<G p={['tx.read_all']}><Reports u={u}/></G>}/>
  <Route path="/notifications" element={<Notifications u={u}/>}/>
  <Route path="/password" element={<ChangePassword u={u}/>}/>
  <Route path="/accounts" element={<G p={['accounts.manage_staff']}><AccountManagement u={u}/></G>}/>
  <Route path="/migration" element={<G p={['data.import']}><MigrationPage u={u}/></G>}/>
  <Route path="/settings" element={<G p={['settings.manage']}><SettingsPage u={u}/></G>}/>
  <Route path="*" element={<Navigate to="/" replace/>}/></>}</Routes></main></div>}
