import React,{useEffect,useRef,useState,useCallback} from 'react';

/* BPCL cinematic intro — typography only (CSS).
   Overlay only: renders above <App/>, never touches auth/Supabase/routing. */
const KEY='bp_intro_done';
const CSS=`
.bpi{position:fixed;inset:0;z-index:99999;overflow:hidden;color:#fff;font-family:"Montserrat","Helvetica Neue",Arial,"Segoe UI",sans-serif;background:radial-gradient(90% 70% at 50% 40%,#0545a8,#022a6e 55%,#00123f);transition:opacity .9s ease}
.bpi.out{opacity:0;pointer-events:none}
.bpi .txt{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 5vw;transition:opacity .55s ease,transform .8s cubic-bezier(.5,0,.2,1)}
.bpi .txt.gone{opacity:0;transform:scale(1.03)}
.bpi .ln{perspective:700px;display:flex;flex-wrap:wrap;justify-content:center;gap:0 .55em}
.bpi .wd{display:inline-block;white-space:nowrap}
.bpi .ch{display:inline-block;transform-origin:50% 100%;opacity:0;color:transparent;-webkit-text-fill-color:transparent;background:linear-gradient(110deg,#d5e3fb 0,#d5e3fb 38%,#fff 50%,#d5e3fb 62%,#d5e3fb 100%) 100% 0/300% 100%;-webkit-background-clip:text;background-clip:text;animation:bpiIn 1.1s cubic-bezier(.16,1,.3,1) var(--d) both,bpiSw 1.5s ease-in-out calc(var(--d) + 1.5s) both}
@keyframes bpiIn{from{opacity:0;transform:translateY(60%) rotateX(-85deg);filter:blur(5px)}to{opacity:1;transform:none;filter:none}}
@keyframes bpiSw{to{background-position:0 0}}
.bpi .l1{font-weight:800;font-size:clamp(20px,5.6vw,76px);letter-spacing:.16em;line-height:1.15}
.bpi .l2{font-weight:500;font-size:clamp(11px,2.6vw,34px);letter-spacing:.42em;margin-top:.5em}
.bpi .l2 .ch{background-image:linear-gradient(110deg,#fff 0,#fff 38%,#9fc3ff 50%,#fff 62%,#fff 100%)}
.bpi .bar{height:3px;width:0;margin:clamp(16px,2.6vw,30px) 0;background:#e4002b;animation:bpiBar 1.4s cubic-bezier(.16,1,.3,1) 1.7s forwards}
@keyframes bpiBar{to{width:min(52vw,460px)}}
.bpi .own{opacity:0;transition:opacity .8s ease}
.bpi .own.on{opacity:1}
.bpi .lab{font-size:clamp(9px,1.5vw,14px);letter-spacing:.55em;color:#a9c6f2;font-weight:600;margin-bottom:clamp(8px,1.4vw,14px)}
.bpi .nm{position:relative;display:inline-block;overflow:hidden;font-weight:700;font-size:clamp(22px,5vw,62px);letter-spacing:.14em;line-height:1.2;padding:.05em .1em}
.bpi .nm span{display:block;clip-path:inset(0 100% 0 0)}
.bpi .own.on .nm span{animation:bpiTxt 1.4s steps(1,end) .1s forwards}
.bpi .nm::after{content:"";position:absolute;inset:0;background:#e4002b;transform:scaleX(0);transform-origin:left}
.bpi .own.on .nm::after{animation:bpiWipe 1.4s cubic-bezier(.7,0,.2,1) .1s forwards}
@keyframes bpiTxt{to{clip-path:inset(0)}}
@keyframes bpiWipe{0%{transform:scaleX(0);transform-origin:left}48%{transform:scaleX(1);transform-origin:left}49%{transform:scaleX(1);transform-origin:right}100%{transform:scaleX(0);transform-origin:right}}
.bpi .skip{position:absolute;right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));z-index:3;background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:99px;padding:10px 18px;min-height:44px;font:600 12px "Helvetica Neue",Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;cursor:pointer}
.bpi .skip:hover{background:rgba(228,0,43,.8);border-color:#e4002b}
@media (prefers-reduced-motion:reduce){.bpi .ch{animation:none;opacity:1;background:none;-webkit-text-fill-color:#fff;color:#fff}.bpi .bar{animation:none;width:min(52vw,460px)}.bpi .nm span{clip-path:none;animation:none!important}.bpi .nm::after{display:none}}
`;

const Letters=({text,base}:{text:string;base:number})=>{let i=0;return <div className="ln">{text.split(' ').map((w,wi)=><span className="wd" key={wi}>{w.split('').map((c,ci)=><span className="ch" key={ci} style={{'--d':`${base+(i++)*.045}s`} as any}>{c}</span>)}</span>)}</div>};

export function IntroGate({children,disabled}:{children:React.ReactNode;disabled?:boolean}){
  const [show,setShow]=useState(()=>{if(disabled)return false;try{return !sessionStorage.getItem(KEY)}catch{return true}});
  const [out,setOut]=useState(false);
  const [s,setS]=useState(0);
  const fin=useRef(false);
  const done=useCallback((fast?:boolean)=>{if(fin.current)return;fin.current=true;try{sessionStorage.setItem(KEY,'1')}catch{}setOut(true);setTimeout(()=>setShow(false),fast?950:50)},[]);
  useEffect(()=>{
    if(!show)return;
    const rm=window.matchMedia('(prefers-reduced-motion:reduce)').matches;
    const tm:any[]=[setTimeout(()=>setS(1),rm?200:3000),setTimeout(()=>setS(2),rm?2800:5300)];
    const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'||e.key==='Enter')done(true)};
    addEventListener('keydown',onKey);
    tm.push(setTimeout(()=>done(true),rm?3400:6000)); // after owner reveal + text-out: fade straight into login
    return()=>{removeEventListener('keydown',onKey);tm.forEach(clearTimeout)};
  },[show,done]);
  return <>
    {children}
    {show&&<div className={'bpi'+(out?' out':'')} role="dialog" aria-label="Bharat Petroleum introduction">
      <style>{CSS}</style>
      <div className={'txt'+(s>=2?' gone':'')}>
        <h1 style={{margin:0,font:'inherit'}} aria-label="BHARAT PETROLEUM CORPORATION LIMITED">
          <div className="l1" aria-hidden="true"><Letters text="BHARAT PETROLEUM" base={.5}/></div>
          <div className="l2" aria-hidden="true"><Letters text="CORPORATION LIMITED" base={1.3}/></div>
        </h1>
        <div className="bar"/>
        <div className={'own'+(s>=1?' on':'')}>
          <div className="lab">OWNED &amp; MANAGED BY</div>
          <div className="nm"><span>PRATHAP YELIMELA</span></div>
        </div>
      </div>
      <button className="skip" onClick={()=>done(true)}>Skip intro</button>
    </div>}
  </>;
}
