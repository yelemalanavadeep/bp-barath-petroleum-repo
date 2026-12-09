import {useState} from 'react';import {useParams,Link} from 'react-router-dom';
import * as D from './db';import * as Auth from './auth.js';import {User,NOZZLES} from './db';
const inr=(n:number)=>'₹'+(+n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const dt=(s:string)=>new Date(s).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
const mins=(a:string,b:string)=>{const[h1,m1]=a.split(':').map(Number),[h2,m2]=b.split(':').map(Number);return h2*60+m2-h1*60-m1};
const brk=(a:D.Att)=>(a.breaks||[]).filter(b=>b.e).reduce((s,b)=>s+mins(b.s,b.e),0);
const hrs=(a:D.Att)=>a.in&&a.out?((mins(a.in,a.out)-brk(a))/60).toFixed(2)+' h':'-';
const stat=(a:D.Att)=>a.status||(a.in>'06:15'?'Late':'On time');
const useF=()=>{const[,f]=useState(0);return()=>f(x=>x+1)};
const T=({cols,rows}:{cols:string[];rows:any[][]})=><div className="scroll"><table><thead><tr>{cols.map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j}>{c}</td>)}</tr>)}{!rows.length&&<tr><td colSpan={cols.length}>No records.</td></tr>}</tbody></table></div>;
export function Attendance({u}:{u:User}){
 const r=useF(),x=D.ext(),db=D.get(),today=D.dayKey(new Date()),[e,setE]=useState(''),[mk,setMk]=useState({emp:'',date:today,status:'Leave'}),[ac,setAc]=useState({date:today,i:'',o:'',reason:''});
 const run=async(fn:()=>any)=>{try{await fn();setE('');r()}catch(z:any){setE(z.message)}};
 const rows=[...D.listAtt(u)].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,120),emp=u.role==='EMPLOYEE';
 const corr=x.attCorr.filter((c:any)=>!emp||c.empId===u.id);
 return <><h1>Attendance & Shifts</h1>{e&&<div className="err">{e}</div>}
 {emp&&<div className="card row"><button className="btn" onClick={()=>run(()=>D.clock(u,'in'))}>Clock In</button><button className="btn alt" onClick={()=>run(()=>D.clock(u,'out'))}>Clock Out</button><button className="btn alt" onClick={()=>run(()=>D.startBreak(u))}>Start Break</button><button className="btn alt" onClick={()=>run(()=>D.endBreak(u))}>End Break</button></div>}
 {D.can(u,'attendance.mark')&&<div className="card"><h3>Mark leave / absent</h3><div className="row"><select value={mk.emp} onChange={z=>setMk({...mk,emp:z.target.value})}><option value="">Select employee</option>{db.users.filter(z=>z.role==='EMPLOYEE').map(z=><option key={z.id}>{z.id}</option>)}</select><input type="date" value={mk.date} onChange={z=>setMk({...mk,date:z.target.value})}/><select value={mk.status} onChange={z=>setMk({...mk,status:z.target.value})}><option>Leave</option><option>Absent</option></select><button className="btn" onClick={()=>run(()=>D.markAtt(u,mk.emp,mk.date,mk.status))}>Save</button></div></div>}
 <div className="card"><T cols={['Date','Employee','In','Out','Worked','Break (min)','Status']} rows={rows.map(a=>[a.date,a.empId,a.in||'-',a.out||'-',hrs(a),brk(a),stat(a)])}/></div>
 {emp&&<div className="card" style={{maxWidth:520}}><h3>Request attendance correction</h3><input type="date" value={ac.date} onChange={z=>setAc({...ac,date:z.target.value})}/><label>Correct in-time</label><input type="time" value={ac.i} onChange={z=>setAc({...ac,i:z.target.value})}/><label>Correct out-time</label><input type="time" value={ac.o} onChange={z=>setAc({...ac,o:z.target.value})}/><label>Reason</label><textarea value={ac.reason} onChange={z=>setAc({...ac,reason:z.target.value})}/><br/><br/><button className="btn" onClick={()=>run(async()=>{await D.requestAttCorr(u,ac.date,ac.i,ac.o,ac.reason);setAc({date:today,i:'',o:'',reason:''})})}>Submit</button></div>}
 <div className="card scroll"><h3>Attendance corrections</h3><table><thead><tr><th>ID</th><th>Employee</th><th>Date</th><th>In</th><th>Out</th><th>Reason</th><th>Status</th><th></th></tr></thead><tbody>{corr.map((c:any)=><tr key={c.id}><td>{c.id}</td><td>{c.empId}</td><td>{c.date}</td><td>{c.in}</td><td>{c.out||'-'}</td><td>{c.reason}</td><td>{c.status}</td><td>{c.status==='Pending'&&!emp&&<div className="row"><button className="btn" onClick={()=>run(()=>D.reviewAttCorr(u,c.id,'Approved'))}>Approve</button><button className="btn red" onClick={()=>run(()=>D.reviewAttCorr(u,c.id,'Rejected'))}>Reject</button></div>}</td></tr>)}{!corr.length&&<tr><td colSpan={8}>None.</td></tr>}</tbody></table></div>
 <div className="card"><h3>Shift assignment history</h3><T cols={['Time','Employee','From','To','Nozzle','By']} rows={x.shiftHist.filter((h:any)=>!emp||h.empId===u.id).map((h:any)=>[dt(h.ts),h.empId,h.from,h.to,h.nozzle||'-',h.by])}/></div></>}
export function Profile({u}:{u:User}){
 const {id}=useParams(),r=useF(),db=D.get(),x=D.ext(),t:any=db.users.find(z=>z.id===id),[e,setE]=useState(''),[sh,setSh]=useState(t?.shift==='-'?'Morning':t?.shift||'Morning'),[nz,setNz]=useState(t?.nozzle||NOZZLES[0].id);
 if(!t)return <div className="card">Employee not found. <Link to="/employees">Back</Link></div>;
 const tx=db.txs.filter(z=>z.empId===t.id),att=db.att.filter(a=>a.empId===t.id).sort((a,b)=>b.date.localeCompare(a.date)),now=Date.now(),m=tx.filter(z=>now-new Date(z.ts).getTime()<30*864e5);
 return <><h1>{t.name} <span className={'pill '+(t.active?'g':'r')}>{t.active?'Active':'Inactive'}</span></h1><div className="card"><p>{t.id} · {t.title} · {t.role}</p><p>Phone {t.phone} · Shift {t.shift} · Nozzle {t.nozzle||'-'}</p></div>
 <div className="grid"><div className="card kpi"><span>All-time sales</span><b>{inr(tx.reduce((s,z)=>s+z.amount,0))}</b></div><div className="card kpi"><span>Last 30 days</span><b>{inr(m.reduce((s,z)=>s+z.amount,0))}</b></div><div className="card kpi"><span>Transactions (30d)</span><b>{m.length}</b></div><div className="card kpi"><span>Days present</span><b>{att.filter(a=>!a.status).length}</b></div><div className="card kpi"><span>Leave / Absent days</span><b>{att.filter(a=>a.status).length}</b></div></div>
 {t.role==='EMPLOYEE'&&<div className="card"><h3>Assign shift and nozzle</h3>{e&&<div className="err">{e}</div>}<div className="row"><select value={sh} onChange={z=>setSh(z.target.value)}><option>Morning</option><option>Afternoon</option><option>Night</option></select><select value={nz} onChange={z=>setNz(z.target.value)}>{NOZZLES.map(n=><option key={n.id}>{n.id}</option>)}</select><button className="btn" onClick={async()=>{try{await D.assign(u,t.id,sh,nz);setE('');r()}catch(z:any){setE(z.message)}}}>Assign</button></div></div>}
 <div className="card"><h3>Attendance</h3><T cols={['Date','In','Out','Worked','Status']} rows={att.slice(0,15).map(a=>[a.date,a.in||'-',a.out||'-',hrs(a),stat(a)])}/></div>
 <div className="card"><h3>Recent transactions</h3><T cols={['ID','Time','Fuel','Litres','Amount','Payment']} rows={[...tx].reverse().slice(0,20).map(z=>[z.id,dt(z.ts),z.fuel,z.litres.toFixed(3),inr(z.amount),z.pay])}/></div></>}

export function ChangePassword({u}:{u:User}){
 const [a,setA]=useState(''),[b,setB]=useState(''),[c,setC]=useState(''),[m,setM]=useState(''),[ok,setOk]=useState(false);
 return <><h1>Change Password</h1><form className="card" style={{maxWidth:420}} onSubmit={async ev=>{ev.preventDefault();setOk(false);
  if(b!==c){setM('New passwords do not match.');return}
  try{const r=await Auth.changePassword(a,b);setM('');setOk(true);setA('');setB('');setC('');if(r.needsMfa||!r.session)setTimeout(()=>location.reload(),1200)}catch(x:any){setM(x.message)}}}>
 <label>Current password</label><input type="password" autoComplete="current-password" value={a} onChange={e=>setA(e.target.value)} required/>
 <label>New password (10+ characters, letters and digits)</label><input type="password" autoComplete="new-password" value={b} onChange={e=>setB(e.target.value)} required/>
 <label>Confirm new password</label><input type="password" autoComplete="new-password" value={c} onChange={e=>setC(e.target.value)} required/>
 {m&&<div className="err">{m}</div>}{ok&&<div className="pill g">Password changed.</div>}<br/><button className="btn">Update password</button></form></>}
