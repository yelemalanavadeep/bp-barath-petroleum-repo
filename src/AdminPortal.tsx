// Separate Administrator Console (open /admin.html). Signs in with the Supabase account's EMAIL + password.
// Same secure backend: the profile must be ADMIN + ACTIVE, and two-step verification (MFA) is still enforced.
import {useState,useEffect,useCallback} from 'react';
import {ShieldCheck,Mail,Lock,Eye,EyeOff,LogOut} from 'lucide-react';
import {supabase,configured,fn} from './api';import * as D from './db';import {User} from './db';
import {AdminDashboard,MfaGate} from './admin';
type Phase='boot'|'login'|'mfa'|'ready';
const CSS=`
.ap-wrap{min-height:100vh;display:grid;grid-template-columns:1.1fr 1fr;font-family:system-ui,Segoe UI,sans-serif}
.ap-hero{background:radial-gradient(circle at 20% 20%,#4c1d95,#1e1b4b 55%,#0b0a1f);color:#fff;padding:56px;display:flex;flex-direction:column;justify-content:center}
.ap-hero h1{font-size:38px;margin:18px 0 10px}.ap-hero p{color:#c4b5fd;max-width:420px;line-height:1.6}
.ap-badge{width:64px;height:64px;border-radius:18px;background:linear-gradient(135deg,#8b5cf6,#6d28d9);display:grid;place-items:center;box-shadow:0 10px 30px #7c3aed66}
.ap-side{display:grid;place-items:center;background:#f5f3ff;padding:24px}
.ap-form{width:min(400px,100%);background:#fff;border-radius:16px;padding:32px;box-shadow:0 20px 50px #4c1d9522}
.ap-form h2{margin:0 0 4px;color:#1e1b4b}.ap-form small{color:#6b7280}
.ap-f{position:relative;margin-top:16px}.ap-f label{display:block;font-size:13px;color:#4b5563;margin-bottom:6px}
.ap-f input{width:100%;box-sizing:border-box;padding:12px 40px;border:1px solid #ddd6fe;border-radius:10px;font-size:15px;outline:none}
.ap-f input:focus{border-color:#7c3aed;box-shadow:0 0 0 3px #7c3aed22}
.ap-f .ic{position:absolute;left:12px;bottom:13px;color:#8b5cf6}.ap-f .eye{position:absolute;right:10px;bottom:9px;background:none;border:0;color:#6b7280;cursor:pointer}
.ap-btn{width:100%;margin-top:22px;padding:13px;border:0;border-radius:10px;background:linear-gradient(135deg,#7c3aed,#5b21b6);color:#fff;font-weight:700;font-size:15px;cursor:pointer}.ap-btn:disabled{opacity:.6}
.ap-top{background:linear-gradient(90deg,#1e1b4b,#4c1d95);color:#fff;padding:12px 24px;display:flex;align-items:center;gap:12px}
.ap-top b{font-size:17px}.ap-top .sp{flex:1}.ap-top button{background:#ffffff1f;color:#fff;border:0;border-radius:8px;padding:8px 14px;cursor:pointer;display:flex;gap:6px;align-items:center}
.ap-main{max-width:1200px;margin:0 auto;padding:24px}
@media(max-width:800px){.ap-wrap{grid-template-columns:1fr}.ap-hero{padding:28px}}`;
export default function AdminPortal(){
 const [phase,setPhase]=useState<Phase>('boot'),[u,setU]=useState<User|null>(null),[err,setErr]=useState(''),[email,setEmail]=useState(''),[pw,setPw]=useState(''),[show,setShow]=useState(false),[busy,setBusy]=useState(false);
 const finish=useCallback(async()=>{
  const {data:ss}=await supabase.auth.getSession();if(!ss.session){setPhase('login');return}
  try{await fn('auth-session',{action:'me'})}catch(x:any){await supabase.auth.signOut({scope:'local'});setErr('Server said: '+(x.message||'unknown error')+(x.code?' ['+x.code+']':'')+(x.status?' (HTTP '+x.status+')':''));setPhase('login');return}
  const c=await D.bootstrapSession();
  if(!c){await supabase.auth.signOut({scope:'local'});setErr('No administrator profile could be loaded for this account.');setPhase('login');return}
  if(c.role!=='ADMIN'){await D.logout();setErr('This console is for administrators only.');setPhase('login');return}
  setU({...c});setPhase(c.mfaRequired&&c.aal!=='aal2'?'mfa':'ready')},[]);
 useEffect(()=>{if(!configured){setErr('Not connected to Supabase. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local and restart.');setPhase('login');return}
  finish().catch(()=>setPhase('login'))},[finish]);
 const out=useCallback(async()=>{await D.logout();setU(null);setPw('');setPhase('login')},[]);
 useEffect(()=>{if(phase!=='ready')return;let t:any;const reset=()=>{clearTimeout(t);t=setTimeout(out,15*60000)};
  const ev=['click','keydown','mousemove','touchstart'];ev.forEach(e=>window.addEventListener(e,reset));reset();return()=>{clearTimeout(t);ev.forEach(e=>window.removeEventListener(e,reset))}},[phase,out]);
 const submit=async(e:any)=>{e.preventDefault();setErr('');setBusy(true);
  try{const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password:pw});
   if(error)throw new Error('Incorrect email or password.');
   await finish()}catch(x:any){setErr(x.message||'Sign-in failed.')}
  setBusy(false)};
 if(phase==='boot')return <div style={{minHeight:'100vh',display:'grid',placeItems:'center',background:'#1e1b4b',color:'#c4b5fd'}}>Loading…</div>;
 if(phase==='mfa'&&u)return <div className="login"><style>{CSS}</style><MfaGate u={u} onDone={async()=>{await supabase.auth.refreshSession();await finish()}} onLogout={out}/></div>;
 if(phase==='ready'&&u)return <div style={{minHeight:'100vh',background:'#f5f3ff'}}><style>{CSS}</style>
  <div className="ap-top"><ShieldCheck size={22}/><b>Administrator Console</b><span className="sp"/><span style={{fontSize:13,opacity:.85}}>{u.name} · {u.id}</span><button onClick={out}><LogOut size={15}/>Sign out</button></div>
  <div className="ap-main"><AdminDashboard u={u}/></div></div>;
 return <div className="ap-wrap"><style>{CSS}</style>
  <div className="ap-hero"><div className="ap-badge"><ShieldCheck size={34} color="#fff"/></div><h1>Administrator Console</h1><p>BHARATH PETROLEUM platform administration. Restricted access: every sign-in is verified, two-step protected and recorded in the audit log.</p></div>
  <div className="ap-side"><form className="ap-form" onSubmit={submit}><h2>Admin sign in</h2><small>Use your administrator email and password</small>
   <div className="ap-f"><label>Email</label><Mail className="ic" size={18}/><input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="admin@example.com"/></div>
   <div className="ap-f"><label>Password</label><Lock className="ic" size={18}/><input type={show?'text':'password'} autoComplete="current-password" required value={pw} onChange={e=>setPw(e.target.value)}/><button type="button" className="eye" onClick={()=>setShow(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>
   {err&&<div className="err">{err}</div>}
   <button className="ap-btn" disabled={busy}>{busy?'Signing in…':'Sign in'}</button></form></div></div>}
