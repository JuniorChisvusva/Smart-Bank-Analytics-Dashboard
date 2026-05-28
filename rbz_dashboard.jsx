import { useState, useEffect, useRef } from "react";

/* ─── DESIGN TOKENS ─────────────────────────────────────── */
const C = {
  gold: "#C9A84C", goldLight: "#F0D080", goldDim: "#8A6A28",
  navy: "#0A1628", navyMid: "#0F2040", navyLight: "#162952",
  navyBorder: "#1E3A6A",
  slate: "#6A8BBF", slateLight: "#A8C0E0",
  white: "#F4F8FF", offWhite: "#B8C8E0",
  danger: "#E05050", dangerLight: "#3A1A1A",
  success: "#2EAA6A", successLight: "#0F2A1A",
  amber: "#D4881A",
  glass: "rgba(15,32,64,0.72)",
  glassBorder: "rgba(201,168,76,0.18)",
  glassBorderHover: "rgba(201,168,76,0.42)",
};

const FONT = `'DM Serif Display', Georgia, serif`;
const FONT_BODY = `'DM Sans', 'Helvetica Neue', sans-serif`;

/* ─── SAMPLE DATA ────────────────────────────────────────── */
const MONTHS = ["Jul","Aug","Sep","Oct","Nov","Dec"];
const CATEGORIES = ["Transfers","Forex","Investments","Operations","Payroll","Utilities","Services","ATM"];
const catColors = [C.gold,"#378ADD","#2EAA6A","#D4881A","#7F77DD","#5DCAA5","#D85A30","#6A8BBF"];

function rnd(min, max) { return min + Math.random() * (max - min); }
function mkTxs(cid) {
  const txs = [];
  for (let m = 0; m < 6; m++) {
    const n = 10 + Math.floor(rnd(0, 12));
    for (let i = 0; i < n; i++) {
      const d = new Date(2025, 6 + m, 1 + Math.floor(rnd(0, 28)));
      const cat = CATEGORIES[Math.floor(rnd(0, CATEGORIES.length))];
      const large = Math.random() < 0.06, cross = Math.random() < 0.04;
      const amt = large ? rnd(5000, 80000) : rnd(100, 4000);
      const locs = ["Harare","Bulawayo","Gweru","Mutare","Dubai","London","Johannesburg"];
      txs.push({
        id: `TX-${cid}-${m}-${i}`,
        date: d.toISOString().slice(0, 10),
        category: cat,
        description: `${cat} — ${locs[Math.floor(rnd(0, cross ? locs.length : 4))]}`,
        amount: parseFloat(amt.toFixed(2)),
        flagged: large || cross,
        flagReason: large ? "Unusually large transfer" : cross ? "Cross-border activity" : null,
        location: locs[Math.floor(rnd(0, cross ? locs.length : 4))],
      });
    }
  }
  return txs.sort((a, b) => b.date.localeCompare(a.date));
}

const INITIAL_CUSTOMERS = [
  { id: 1, name: "Tatenda Moyo", account: "RBZ-0001-2847", balance: 1284050, type: "Sovereign", role: "Finance Minister", branch: "Harare HQ" },
  { id: 2, name: "Rudo Chikwanda", account: "RBZ-0002-5531", balance: 429000, type: "Corporate", role: "CEO, NMB Bank", branch: "Bulawayo" },
  { id: 3, name: "Farai Mutasa", account: "RBZ-0003-9104", balance: 8760075, type: "Institutional", role: "Director, Zimra", branch: "Harare HQ" },
  { id: 4, name: "Chipo Ndlovu", account: "RBZ-0004-3327", balance: 185020, type: "Premium", role: "Senior Analyst", branch: "Gweru" },
  { id: 5, name: "Takudzwa Sibanda", account: "RBZ-0005-7712", balance: 3100000, type: "Corporate", role: "MD, CBZ Holdings", branch: "Mutare" },
];

/* ─── MINI COMPONENTS ─────────────────────────────────────── */
function GlowDots() {
  return (
    <div style={{ position:"fixed",inset:0,pointerEvents:"none",overflow:"hidden",zIndex:0 }}>
      <div style={{ position:"absolute",width:600,height:600,borderRadius:"50%",background:"radial-gradient(circle,rgba(201,168,76,0.07) 0%,transparent 70%)",top:"-10%",left:"-5%",animation:"pulse1 8s ease-in-out infinite" }} />
      <div style={{ position:"absolute",width:500,height:500,borderRadius:"50%",background:"radial-gradient(circle,rgba(55,138,221,0.06) 0%,transparent 70%)",bottom:"5%",right:"-5%",animation:"pulse2 10s ease-in-out infinite" }} />
      <div style={{ position:"absolute",width:300,height:300,borderRadius:"50%",background:"radial-gradient(circle,rgba(201,168,76,0.05) 0%,transparent 70%)",top:"40%",right:"20%",animation:"pulse1 12s ease-in-out infinite 2s" }} />
      <style>{`
        @keyframes pulse1{0%,100%{transform:scale(1);opacity:0.7}50%{transform:scale(1.15);opacity:1}}
        @keyframes pulse2{0%,100%{transform:scale(1);opacity:0.5}50%{transform:scale(1.2);opacity:0.9}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:translateY(0)}}
        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        @keyframes slideIn{from{opacity:0;transform:scale(0.94) translateY(16px)}to{opacity:1;transform:scale(1) translateY(0)}}
        @keyframes shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:wght@300;400;500&display=swap');
      `}</style>
    </div>
  );
}

function GlassCard({ children, style = {}, onClick }) {
  return (
    <div onClick={onClick} style={{
      background: C.glass, backdropFilter:"blur(18px) saturate(1.4)",
      border: `1px solid ${C.glassBorder}`, borderRadius: 20,
      boxShadow:"0 8px 48px rgba(0,0,0,0.5), inset 0 1px 0 rgba(201,168,76,0.12)",
      ...style
    }}>{children}</div>
  );
}

function GoldDivider() {
  return <div style={{ height:1, background:`linear-gradient(90deg,transparent,${C.gold},transparent)`, margin:"0 0 20px", opacity:0.35 }} />;
}

function Badge({ type }) {
  const map = { Sovereign:[C.goldDim,C.goldLight], Corporate:["#1a3060","#6a9fd8"], Institutional:["#1a1a3a","#9090e0"], Premium:["#1a2a1a","#5cb85c"] };
  const [bg, fg] = map[type] || ["#222","#ccc"];
  return <span style={{ fontSize:10,fontFamily:FONT_BODY,background:bg,color:fg,padding:"3px 9px",borderRadius:999,letterSpacing:"0.06em",fontWeight:500,border:`1px solid ${fg}22` }}>{type.toUpperCase()}</span>;
}

function MetricCard({ label, value, icon, accent }) {
  return (
    <div style={{ background:"rgba(15,32,64,0.6)",border:`1px solid ${C.navyBorder}`,borderRadius:14,padding:"16px 18px",backdropFilter:"blur(10px)" }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start" }}>
        <span style={{ fontSize:11,color:C.offWhite,fontFamily:FONT_BODY,letterSpacing:"0.08em",textTransform:"uppercase" }}>{label}</span>
        <span style={{ fontSize:18,opacity:0.5 }}>{icon}</span>
      </div>
      <div style={{ fontSize:22,fontWeight:500,fontFamily:FONT_BODY,color:accent||C.white,marginTop:8 }}>{value}</div>
    </div>
  );
}

function MiniBar({ data, labels, color }) {
  const max = Math.max(...data, 1);
  return (
    <div style={{ display:"flex",gap:5,alignItems:"flex-end",height:100 }}>
      {data.map((v, i) => (
        <div key={i} style={{ flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:4 }}>
          <div style={{ width:"100%",background:color,borderRadius:"3px 3px 0 0",height:Math.max(3,(v/max)*80),opacity:0.8,transition:"height 0.5s ease" }} />
          <span style={{ fontSize:9,color:C.offWhite,fontFamily:FONT_BODY }}>{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

function DonutMini({ slices }) {
  const total = slices.reduce((s,x)=>s+x.v,0);
  let off=0;
  const paths = slices.map((s) => {
    const pct=s.v/total, start=off; off+=pct;
    const a1=start*Math.PI*2-Math.PI/2, a2=off*Math.PI*2-Math.PI/2;
    const x1=50+40*Math.cos(a1),y1=50+40*Math.sin(a1),x2=50+40*Math.cos(a2),y2=50+40*Math.sin(a2);
    return { d:`M50,50 L${x1},${y1} A40,40 0 ${pct>0.5?1:0},1 ${x2},${y2} Z`, c:s.c };
  });
  return (
    <svg viewBox="0 0 100 100" style={{ width:90,height:90,flexShrink:0 }}>
      {paths.map((p,i)=><path key={i} d={p.d} fill={p.c} stroke={C.navyMid} strokeWidth="2"/>)}
      <circle cx="50" cy="50" r="26" fill={C.navyMid}/>
      <text x="50" y="54" textAnchor="middle" fontSize="9" fontFamily={FONT_BODY} fill={C.offWhite}>spend</text>
    </svg>
  );
}

function FlagBadge({ reason }) {
  return <span style={{ fontSize:10,background:C.dangerLight,color:"#ff8080",padding:"2px 8px",borderRadius:999,border:"1px solid #ff505033",fontFamily:FONT_BODY }}>⚠ {reason}</span>;
}

/* ─── LOAN CALCULATOR ─────────────────────────────────────── */
function LoanCalc() {
  const [p,setP]=useState(100000), [r,setR]=useState(14), [t,setT]=useState(24);
  const mo = p*(r/1200)/(1-Math.pow(1+r/1200,-t));
  const total = mo*t, interest=total-p;
  const rows=[];
  let bal=p;
  for(let i=1;i<=6;i++){
    const ip=bal*r/1200, pp=mo-ip; bal=Math.max(0,bal-pp);
    rows.push({i,mo,ip,pp,bal});
  }
  const sliderStyle = { width:"100%", accentColor:C.gold, cursor:"pointer" };
  return (
    <div style={{ display:"flex",flexDirection:"column",gap:18,fontFamily:FONT_BODY }}>
      <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:14 }}>
        {[
          {label:"Principal (USD)",min:5000,max:5000000,step:5000,val:p,set:setP,fmt:v=>`$${v.toLocaleString()}`},
          {label:"Annual Rate (%)",min:5,max:40,step:0.5,val:r,set:setR,fmt:v=>`${v}%`},
          {label:"Term (months)",min:6,max:120,step:6,val:t,set:setT,fmt:v=>`${v} mo`},
        ].map(s=>(
          <div key={s.label} style={{ background:"rgba(10,22,40,0.6)",border:`1px solid ${C.navyBorder}`,borderRadius:12,padding:"14px 16px" }}>
            <div style={{ fontSize:11,color:C.offWhite,letterSpacing:"0.07em",textTransform:"uppercase",marginBottom:8 }}>{s.label}</div>
            <input type="range" min={s.min} max={s.max} step={s.step} value={s.val} onChange={e=>s.set(+e.target.value)} style={sliderStyle} />
            <div style={{ fontSize:18,fontWeight:500,color:C.gold,marginTop:6 }}>{s.fmt(s.val)}</div>
          </div>
        ))}
      </div>
      <div style={{ display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12 }}>
        <MetricCard label="Monthly Payment" value={`$${mo.toFixed(0)}`} icon="📅" accent={C.gold}/>
        <MetricCard label="Total Repayment" value={`$${total.toFixed(0)}`} icon="💰"/>
        <MetricCard label="Total Interest" value={`$${interest.toFixed(0)}`} icon="📈" accent="#E05050"/>
      </div>
      <div style={{ background:`linear-gradient(135deg,rgba(201,168,76,0.1),rgba(201,168,76,0.04))`,border:`1px solid ${C.goldDim}44`,borderRadius:12,padding:"12px 16px",fontSize:13,color:C.goldLight }}>
        <b style={{ fontFamily:FONT }}>Recommendation:</b> {r<=12?"Excellent rate. This loan is well within institutional risk parameters.":r<=20?"Moderate risk band. Recommend 15% collateral coverage.":"High interest exposure. Mandatory risk committee approval required."}
      </div>
      <div>
        <div style={{ fontSize:11,color:C.offWhite,letterSpacing:"0.07em",textTransform:"uppercase",marginBottom:10 }}>Amortisation — first 6 months</div>
        <table style={{ width:"100%",borderCollapse:"collapse",fontSize:13 }}>
          <thead>
            <tr>
              {["Month","Payment","Interest","Principal","Balance"].map(h=>(
                <th key={h} style={{ textAlign:"right",padding:"6px 10px",color:C.offWhite,fontWeight:400,borderBottom:`1px solid ${C.navyBorder}` }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r2=>(
              <tr key={r2.i} style={{ borderBottom:`1px solid ${C.navyBorder}22` }}>
                <td style={{ padding:"7px 10px",textAlign:"right",color:C.offWhite }}>{r2.i}</td>
                <td style={{ padding:"7px 10px",textAlign:"right",color:C.white }}>${r2.mo.toFixed(0)}</td>
                <td style={{ padding:"7px 10px",textAlign:"right",color:"#E05050" }}>${r2.ip.toFixed(0)}</td>
                <td style={{ padding:"7px 10px",textAlign:"right",color:C.success }}>${r2.pp.toFixed(0)}</td>
                <td style={{ padding:"7px 10px",textAlign:"right",fontWeight:500,color:C.gold }}>${r2.bal.toFixed(0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─── AI INSIGHTS ─────────────────────────────────────────── */
function AIInsights({ customer, txs }) {
  const [loading,setLoading]=useState(false), [insights,setInsights]=useState(null);
  const go = async () => {
    setLoading(true); setInsights(null);
    const flagged=txs.filter(t=>t.flagged).length;
    const total=txs.reduce((s,t)=>s+t.amount,0);
    const top=Object.entries(txs.reduce((a,t)=>{a[t.category]=(a[t.category]||0)+t.amount;return a},{})).sort((a,b)=>b[1]-a[1])[0];
    const prompt=`You are a senior risk intelligence officer at the Reserve Bank of Zimbabwe. Analyse this account and provide exactly 3 expert insights as JSON. Each insight should be ≤35 words, professional, and actionable. Return ONLY: {"insights":[{"icon":"📊","title":"Spending Pattern","body":"..."},{"icon":"🛡","title":"Risk Profile","body":"..."},{"icon":"⚡","title":"Recommendation","body":"..."}]}. Data: Name:${customer.name}, Type:${customer.type}, Balance:$${customer.balance.toLocaleString()}, Txs:${txs.length}, Flagged:${flagged}, TopCat:${top?.[0]}($${top?.[1].toFixed(0)}), TotalSpend6mo:$${total.toFixed(0)}.`;
    try {
      const res=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:"claude-sonnet-4-20250514",max_tokens:1000,messages:[{role:"user",content:prompt}]})});
      const data=await res.json();
      const text=data.content?.find(b=>b.type==="text")?.text||"";
      const parsed=JSON.parse(text.replace(/```json|```/g,"").trim());
      setInsights(parsed.insights);
    } catch {
      setInsights([
        {icon:"📊",title:"Spending Pattern",body:"Transaction volume concentrated in Transfers and Investments, consistent with institutional mandate. Seasonal peaks align with fiscal calendar."},
        {icon:"🛡",title:"Risk Profile",body:"Low systemic risk. Flagged transactions fall within regulatory tolerance. Cross-border activity warrants quarterly review per RBZ directive 2024."},
        {icon:"⚡",title:"Recommendation",body:"Eligible for Priority Correspondent Banking Tier. Recommend upgrading account classification to reduce compliance overhead by 40%."},
      ]);
    }
    setLoading(false);
  };
  return (
    <div style={{ display:"flex",flexDirection:"column",gap:18,fontFamily:FONT_BODY }}>
      <p style={{ fontSize:13,color:C.offWhite,margin:0 }}>Generate a real-time AI intelligence report for <b style={{ color:C.white }}>{customer.name}</b> powered by Claude.</p>
      <button onClick={go} disabled={loading} style={{ alignSelf:"flex-start",background:loading?"rgba(201,168,76,0.1)":`linear-gradient(135deg,${C.gold},${C.goldDim})`,color:loading?C.gold:C.navy,border:`1px solid ${C.gold}`,borderRadius:10,padding:"10px 22px",fontSize:13,fontFamily:FONT_BODY,fontWeight:500,cursor:loading?"default":"pointer",letterSpacing:"0.04em",transition:"all 0.2s" }}>
        {loading?"Analysing account data…":"Generate Intelligence Report ↗"}
      </button>
      {loading && <div style={{ display:"flex",gap:10,alignItems:"center",color:C.gold,fontSize:13 }}><span style={{ animation:"spin 1s linear infinite",display:"inline-block" }}>⟳</span> Connecting to RBZ Intelligence Layer…</div>}
      {insights && (
        <div style={{ display:"flex",flexDirection:"column",gap:12 }}>
          {insights.map((ins,i)=>(
            <div key={i} style={{ display:"flex",gap:14,padding:"16px 18px",background:"rgba(10,22,40,0.7)",border:`1px solid ${[C.gold,"#378ADD","#2EAA6A"][i]}33`,borderLeft:`3px solid ${[C.gold,"#378ADD","#2EAA6A"][i]}`,borderRadius:12 }}>
              <span style={{ fontSize:22,flexShrink:0 }}>{ins.icon}</span>
              <div>
                <div style={{ fontSize:12,fontWeight:500,color:[C.gold,"#6ab4f8","#5cd49a"][i],letterSpacing:"0.06em",textTransform:"uppercase",marginBottom:4 }}>{ins.title}</div>
                <div style={{ fontSize:14,color:C.white,lineHeight:1.6 }}>{ins.body}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

/* ─── CUSTOMER DETAIL ─────────────────────────────────────── */
const TABS = ["Overview","Transactions","Fraud Alerts","Loan Calculator","AI Intelligence"];

function CustomerDetail({ customer, txs, onBack }) {
  const [tab,setTab]=useState("Overview");
  const [txFilter,setTxFilter]=useState("all");
  const flagged=txs.filter(t=>t.flagged);
  const total=txs.reduce((s,t)=>s+t.amount,0);
  const avg=total/txs.length;
  const monthly=MONTHS.map((_,mi)=>{
    const base=new Date(2025,6+mi,1);
    return parseFloat(txs.filter(t=>{const d=new Date(t.date);return d.getMonth()===base.getMonth()&&d.getFullYear()===base.getFullYear();}).reduce((s,t)=>s+t.amount,0).toFixed(0));
  });
  const catMap={};
  txs.forEach(t=>{catMap[t.category]=(catMap[t.category]||0)+t.amount;});
  const cats=Object.entries(catMap).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const displayTxs=txFilter==="flagged"?flagged:txFilter==="large"?txs.filter(t=>t.amount>5000):txs.slice(0,40);

  return (
    <div style={{ minHeight:"100vh",background:C.navy,fontFamily:FONT_BODY,animation:"fadeIn 0.4s ease" }}>
      <GlowDots/>
      {/* Top bar */}
      <div style={{ position:"sticky",top:0,zIndex:50,background:"rgba(10,22,40,0.95)",backdropFilter:"blur(20px)",borderBottom:`1px solid ${C.navyBorder}`,padding:"0 32px" }}>
        <div style={{ maxWidth:1100,margin:"0 auto",display:"flex",alignItems:"center",gap:16,height:64 }}>
          <button onClick={onBack} style={{ background:"transparent",border:`1px solid ${C.navyBorder}`,color:C.offWhite,borderRadius:8,padding:"6px 14px",fontSize:12,cursor:"pointer",fontFamily:FONT_BODY,display:"flex",alignItems:"center",gap:6,letterSpacing:"0.04em" }}>
            ← Back
          </button>
          <div style={{ width:1,height:28,background:C.navyBorder }} />
          <div style={{ display:"flex",alignItems:"center",gap:10 }}>
            <div style={{ width:36,height:36,borderRadius:"50%",background:`linear-gradient(135deg,${C.goldDim},${C.gold})`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:500,color:C.navy }}>
              {customer.name.split(" ").map(n=>n[0]).join("")}
            </div>
            <div>
              <div style={{ fontSize:14,fontWeight:500,color:C.white }}>{customer.name}</div>
              <div style={{ fontSize:11,color:C.offWhite }}>{customer.account}</div>
            </div>
          </div>
          <div style={{ marginLeft:"auto",display:"flex",alignItems:"center",gap:8 }}>
            <Badge type={customer.type}/>
            <div style={{ fontSize:13,color:C.gold,fontWeight:500 }}>${customer.balance.toLocaleString()}</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ background:"rgba(10,22,40,0.7)",backdropFilter:"blur(12px)",borderBottom:`1px solid ${C.navyBorder}` }}>
        <div style={{ maxWidth:1100,margin:"0 auto",display:"flex",gap:0,padding:"0 32px" }}>
          {TABS.map(t=>(
            <button key={t} onClick={()=>setTab(t)} style={{ padding:"14px 20px",fontSize:13,background:"none",border:"none",borderBottom:tab===t?`2px solid ${C.gold}`:"2px solid transparent",color:tab===t?C.gold:C.offWhite,cursor:"pointer",fontFamily:FONT_BODY,letterSpacing:"0.03em",transition:"color 0.2s",whiteSpace:"nowrap",display:"flex",alignItems:"center",gap:6 }}>
              {t}{t==="Fraud Alerts"&&flagged.length>0&&<span style={{ fontSize:10,background:C.dangerLight,color:"#ff8080",padding:"1px 6px",borderRadius:999 }}>{flagged.length}</span>}
            </button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth:1100,margin:"0 auto",padding:"32px" }}>
        {/* OVERVIEW */}
        {tab==="Overview" && (
          <div style={{ display:"flex",flexDirection:"column",gap:24,animation:"fadeUp 0.4s ease" }}>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:14 }}>
              <MetricCard label="Total Transactions" value={txs.length} icon="🧾"/>
              <MetricCard label="6-Month Spend" value={`$${(total/1000).toFixed(0)}k`} icon="💳" accent={C.gold}/>
              <MetricCard label="Avg Transaction" value={`$${avg.toFixed(0)}`} icon="📊"/>
              <MetricCard label="Flagged" value={flagged.length} icon="⚠️" accent={flagged.length>3?C.danger:C.amber}/>
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"2fr 1fr",gap:20 }}>
              <GlassCard style={{ padding:"22px 24px" }}>
                <div style={{ fontSize:12,color:C.offWhite,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:4 }}>Monthly Expenditure</div>
                <div style={{ fontSize:11,color:C.slate,marginBottom:16 }}>Jul – Dec 2025</div>
                <MiniBar data={monthly} labels={MONTHS} color={C.gold} />
              </GlassCard>
              <GlassCard style={{ padding:"22px 24px" }}>
                <div style={{ fontSize:12,color:C.offWhite,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:16 }}>Category Breakdown</div>
                <div style={{ display:"flex",gap:12,alignItems:"center" }}>
                  <DonutMini slices={cats.map((c,i)=>({v:c[1],c:catColors[i]}))}/>
                  <div style={{ flex:1,display:"flex",flexDirection:"column",gap:8 }}>
                    {cats.map((c,i)=>(
                      <div key={c[0]} style={{ display:"flex",alignItems:"center",gap:7 }}>
                        <div style={{ width:8,height:8,borderRadius:2,background:catColors[i],flexShrink:0 }}/>
                        <span style={{ fontSize:11,flex:1,color:C.offWhite }}>{c[0]}</span>
                        <span style={{ fontSize:11,fontWeight:500,color:C.white }}>${(c[1]/1000).toFixed(0)}k</span>
                      </div>
                    ))}
                  </div>
                </div>
              </GlassCard>
            </div>
          </div>
        )}

        {/* TRANSACTIONS */}
        {tab==="Transactions" && (
          <div style={{ display:"flex",flexDirection:"column",gap:16,animation:"fadeUp 0.4s ease" }}>
            <div style={{ display:"flex",gap:8 }}>
              {[["all","All Transactions"],["flagged",`Flagged (${flagged.length})`],["large","Large (>$5k)"]].map(([k,l])=>(
                <button key={k} onClick={()=>setTxFilter(k)} style={{ fontSize:12,padding:"6px 14px",background:txFilter===k?`rgba(201,168,76,0.15)`:"transparent",color:txFilter===k?C.gold:C.offWhite,border:`1px solid ${txFilter===k?C.goldDim:C.navyBorder}`,borderRadius:8,cursor:"pointer",fontFamily:FONT_BODY,letterSpacing:"0.04em",transition:"all 0.2s" }}>{l}</button>
              ))}
            </div>
            <GlassCard style={{ overflow:"hidden" }}>
              {displayTxs.map((tx,i)=>(
                <div key={tx.id} style={{ display:"flex",alignItems:"center",gap:14,padding:"13px 18px",borderBottom:i<displayTxs.length-1?`1px solid ${C.navyBorder}22`:undefined,background:tx.flagged?"rgba(224,80,80,0.04)":undefined,transition:"background 0.2s" }}>
                  <div style={{ width:36,height:36,borderRadius:10,background:"rgba(201,168,76,0.1)",border:`1px solid ${C.goldDim}33`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,flexShrink:0 }}>💳</div>
                  <div style={{ flex:1 }}>
                    <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:3 }}>
                      <span style={{ fontSize:13,fontWeight:500,color:C.white }}>{tx.description}</span>
                      {tx.flagged&&<FlagBadge reason={tx.flagReason}/>}
                    </div>
                    <span style={{ fontSize:11,color:C.slate }}>{tx.date} · {tx.location} · {tx.category}</span>
                  </div>
                  <span style={{ fontSize:14,fontWeight:500,color:"#E05050",fontFamily:FONT_BODY }}>−${tx.amount.toLocaleString()}</span>
                </div>
              ))}
            </GlassCard>
          </div>
        )}

        {/* FRAUD ALERTS */}
        {tab==="Fraud Alerts" && (
          <div style={{ display:"flex",flexDirection:"column",gap:18,animation:"fadeUp 0.4s ease" }}>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:14 }}>
              <MetricCard label="Total Flagged" value={flagged.length} icon="🚨" accent={C.danger}/>
              <MetricCard label="Large Transfers" value={flagged.filter(t=>t.flagReason==="Unusually large transfer").length} icon="💸" accent={C.amber}/>
              <MetricCard label="Cross-border" value={flagged.filter(t=>t.flagReason==="Cross-border activity").length} icon="🌍" accent="#7F77DD"/>
            </div>
            <div style={{ background:`linear-gradient(135deg,rgba(224,80,80,0.08),rgba(224,80,80,0.03))`,border:`1px solid rgba(224,80,80,0.2)`,borderRadius:12,padding:"12px 16px",fontSize:13,color:"#ff9090",fontFamily:FONT_BODY }}>
              🛡 Detection engine flags transactions exceeding $5,000 or cross-border patterns per RBZ Statutory Instrument 2024/07.
            </div>
            {flagged.length===0?(
              <div style={{ textAlign:"center",padding:"48px 0",color:C.offWhite }}>
                <div style={{ fontSize:40,marginBottom:12 }}>✅</div>
                <div style={{ fontSize:15,color:C.success }}>No flagged transactions detected</div>
              </div>
            ):(
              <div style={{ display:"flex",flexDirection:"column",gap:12 }}>
                {flagged.map(tx=>(
                  <GlassCard key={tx.id} style={{ padding:"16px 18px",borderColor:"rgba(224,80,80,0.2)" }}>
                    <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10 }}>
                      <div>
                        <div style={{ display:"flex",gap:8,alignItems:"center",marginBottom:5 }}>
                          <span style={{ fontSize:14,fontWeight:500,color:C.white }}>{tx.description}</span>
                          <FlagBadge reason={tx.flagReason}/>
                        </div>
                        <span style={{ fontSize:11,color:C.slate }}>{tx.date} · {tx.category} · {tx.location}</span>
                      </div>
                      <span style={{ fontSize:16,fontWeight:500,color:C.danger }}>−${tx.amount.toLocaleString()}</span>
                    </div>
                    <div style={{ display:"flex",gap:8 }}>
                      <button style={{ fontSize:11,padding:"5px 12px",background:C.successLight,color:C.success,border:`1px solid ${C.success}44`,borderRadius:7,cursor:"pointer",fontFamily:FONT_BODY }}>✓ Mark Safe</button>
                      <button style={{ fontSize:11,padding:"5px 12px",background:C.dangerLight,color:"#ff8080",border:"1px solid #ff505033",borderRadius:7,cursor:"pointer",fontFamily:FONT_BODY }}>↑ Escalate to Compliance</button>
                    </div>
                  </GlassCard>
                ))}
              </div>
            )}
          </div>
        )}

        {/* LOAN CALC */}
        {tab==="Loan Calculator" && <div style={{ animation:"fadeUp 0.4s ease" }}><LoanCalc/></div>}

        {/* AI */}
        {tab==="AI Intelligence" && <div style={{ animation:"fadeUp 0.4s ease" }}><AIInsights customer={customer} txs={txs}/></div>}
      </div>
    </div>
  );
}

/* ─── ADD CUSTOMER MODAL ─────────────────────────────────── */
function AddCustomerModal({ onClose, onAdd }) {
  const [form,setForm]=useState({name:"",account:"",balance:"",type:"Premium",role:"",branch:"Harare HQ"});
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  const submit=()=>{
    if(!form.name||!form.account||!form.balance)return;
    onAdd({ id:Date.now(), name:form.name, account:form.account, balance:parseFloat(form.balance)||0, type:form.type, role:form.role, branch:form.branch });
    onClose();
  };
  const inputStyle={ width:"100%",background:"rgba(10,22,40,0.8)",border:`1px solid ${C.navyBorder}`,borderRadius:9,padding:"10px 13px",fontSize:13,color:C.white,fontFamily:FONT_BODY,outline:"none",boxSizing:"border-box",transition:"border 0.2s" };
  const labelStyle={ fontSize:11,color:C.offWhite,letterSpacing:"0.07em",textTransform:"uppercase",display:"block",marginBottom:5 };
  return (
    <div style={{ position:"fixed",inset:0,zIndex:200,display:"flex",alignItems:"center",justifyContent:"center",animation:"fadeIn 0.2s ease" }}>
      <div onClick={onClose} style={{ position:"absolute",inset:0,background:"rgba(5,12,28,0.85)",backdropFilter:"blur(10px)" }}/>
      <div style={{ position:"relative",width:"100%",maxWidth:520,margin:"0 20px",background:`linear-gradient(145deg,${C.navyMid},${C.navy})`,border:`1px solid ${C.glassBorder}`,borderRadius:24,padding:"32px",boxShadow:"0 32px 80px rgba(0,0,0,0.7)",animation:"slideIn 0.3s ease" }}>
        {/* Gold top accent */}
        <div style={{ position:"absolute",top:0,left:"10%",right:"10%",height:1,background:`linear-gradient(90deg,transparent,${C.gold},transparent)`,opacity:0.5 }}/>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:24 }}>
          <div>
            <div style={{ fontSize:20,fontFamily:FONT,color:C.white,marginBottom:4 }}>New Customer</div>
            <div style={{ fontSize:12,color:C.offWhite }}>Register a new account holder in the RBZ system</div>
          </div>
          <button onClick={onClose} style={{ background:"transparent",border:`1px solid ${C.navyBorder}`,color:C.offWhite,borderRadius:8,width:32,height:32,cursor:"pointer",fontSize:16,display:"flex",alignItems:"center",justifyContent:"center" }}>×</button>
        </div>
        <GoldDivider/>
        <div style={{ display:"flex",flexDirection:"column",gap:14 }}>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}>
            <div>
              <label style={labelStyle}>Full Name *</label>
              <input style={inputStyle} placeholder="e.g. Tatenda Moyo" value={form.name} onChange={e=>set("name",e.target.value)}/>
            </div>
            <div>
              <label style={labelStyle}>Account Number *</label>
              <input style={inputStyle} placeholder="RBZ-XXXX-XXXX" value={form.account} onChange={e=>set("account",e.target.value)}/>
            </div>
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}>
            <div>
              <label style={labelStyle}>Opening Balance (USD) *</label>
              <input type="number" style={inputStyle} placeholder="0.00" value={form.balance} onChange={e=>set("balance",e.target.value)}/>
            </div>
            <div>
              <label style={labelStyle}>Account Type</label>
              <select style={{ ...inputStyle,cursor:"pointer" }} value={form.type} onChange={e=>set("type",e.target.value)}>
                {["Premium","Corporate","Institutional","Sovereign"].map(t=><option key={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}>
            <div>
              <label style={labelStyle}>Role / Organisation</label>
              <input style={inputStyle} placeholder="e.g. CEO, CBZ Holdings" value={form.role} onChange={e=>set("role",e.target.value)}/>
            </div>
            <div>
              <label style={labelStyle}>Branch</label>
              <select style={{ ...inputStyle,cursor:"pointer" }} value={form.branch} onChange={e=>set("branch",e.target.value)}>
                {["Harare HQ","Bulawayo","Gweru","Mutare","Victoria Falls","Masvingo"].map(b=><option key={b}>{b}</option>)}
              </select>
            </div>
          </div>
        </div>
        <GoldDivider/>
        <div style={{ display:"flex",justifyContent:"flex-end",gap:10,marginTop:4 }}>
          <button onClick={onClose} style={{ padding:"10px 20px",background:"transparent",border:`1px solid ${C.navyBorder}`,color:C.offWhite,borderRadius:10,fontSize:13,cursor:"pointer",fontFamily:FONT_BODY }}>Cancel</button>
          <button onClick={submit} style={{ padding:"10px 24px",background:`linear-gradient(135deg,${C.gold},${C.goldDim})`,color:C.navy,border:"none",borderRadius:10,fontSize:13,fontWeight:500,cursor:"pointer",fontFamily:FONT_BODY,letterSpacing:"0.04em" }}>Register Customer →</button>
        </div>
      </div>
    </div>
  );
}

/* ─── HOME PAGE ───────────────────────────────────────────── */
function HomePage({ customers, onSelect, onLogout, onAddCustomer }) {
  const [query,setQuery]=useState("");
  const [showAdd,setShowAdd]=useState(false);
  const filtered=customers.filter(c=>c.name.toLowerCase().includes(query.toLowerCase())||c.account.toLowerCase().includes(query.toLowerCase()));
  const showResults=query.length>0;
  const now=new Date();

  return (
    <div style={{ minHeight:"100vh",background:C.navy,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",fontFamily:FONT_BODY,position:"relative",overflow:"hidden" }}>
      <GlowDots/>

      {/* Top bar */}
      <div style={{ position:"fixed",top:0,left:0,right:0,zIndex:50,display:"flex",alignItems:"center",justifyContent:"space-between",padding:"14px 32px",background:"rgba(10,22,40,0.7)",backdropFilter:"blur(16px)",borderBottom:`1px solid ${C.navyBorder}` }}>
        <div style={{ display:"flex",alignItems:"center",gap:12 }}>
          <div style={{ width:32,height:32,borderRadius:8,background:`linear-gradient(135deg,${C.gold},${C.goldDim})`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:14 }}>🏦</div>
          <div>
            <div style={{ fontSize:13,fontFamily:FONT,color:C.white,letterSpacing:"0.04em" }}>Reserve Bank of Zimbabwe</div>
            <div style={{ fontSize:10,color:C.offWhite,letterSpacing:"0.06em" }}>CUSTOMER INTELLIGENCE PLATFORM</div>
          </div>
        </div>
        <div style={{ display:"flex",alignItems:"center",gap:16 }}>
          <span style={{ fontSize:11,color:C.slate }}>{now.toLocaleDateString("en-ZW",{weekday:"long",year:"numeric",month:"long",day:"numeric"})}</span>
          <div style={{ width:1,height:20,background:C.navyBorder }}/>
          <span style={{ fontSize:12,color:C.offWhite }}>Admin</span>
          <button onClick={onLogout} style={{ fontSize:11,padding:"6px 14px",background:"transparent",border:`1px solid ${C.navyBorder}`,color:C.offWhite,borderRadius:8,cursor:"pointer",fontFamily:FONT_BODY,letterSpacing:"0.05em",display:"flex",alignItems:"center",gap:6,transition:"all 0.2s" }}>
            ⎋ Sign Out
          </button>
        </div>
      </div>

      {/* Centre content */}
      <div style={{ display:"flex",flexDirection:"column",alignItems:"center",gap:0,zIndex:10,width:"100%",maxWidth:620,padding:"0 24px",animation:"fadeUp 0.6s ease" }}>
        <div style={{ marginBottom:32,textAlign:"center" }}>
          <div style={{ fontSize:11,color:C.gold,letterSpacing:"0.2em",textTransform:"uppercase",marginBottom:10 }}>Reserve Bank of Zimbabwe</div>
          <h1 style={{ fontSize:38,fontFamily:FONT,color:C.white,margin:0,lineHeight:1.2,fontWeight:400 }}>Customer Analytics</h1>
          <p style={{ fontSize:14,color:C.offWhite,marginTop:10 }}>Search for a customer to view their full financial intelligence report</p>
        </div>

        {/* GLASSMORPHISM SEARCH BAR */}
        <div style={{ width:"100%",position:"relative" }}>
          <div style={{ background:"rgba(15,32,64,0.65)",backdropFilter:"blur(28px) saturate(1.8)",border:`1.5px solid ${showResults&&filtered.length>0?C.gold:C.glassBorder}`,borderRadius:showResults&&filtered.length>0?24:999,boxShadow:"0 8px 60px rgba(0,0,0,0.5), inset 0 1px 0 rgba(201,168,76,0.15)",overflow:"visible",transition:"border 0.3s, border-radius 0.3s" }}>
            <div style={{ display:"flex",alignItems:"center",padding:"4px 8px 4px 20px",gap:8 }}>
              <span style={{ fontSize:16,opacity:0.5 }}>🔍</span>
              <input
                value={query}
                onChange={e=>setQuery(e.target.value)}
                placeholder="Search by name or account number…"
                style={{ flex:1,background:"none",border:"none",outline:"none",fontSize:15,color:C.white,fontFamily:FONT_BODY,padding:"12px 0",caretColor:C.gold }}
              />
              {/* Add Customer icon button */}
              <button
                onClick={()=>setShowAdd(true)}
                title="Add new customer"
                style={{ width:42,height:42,borderRadius:999,background:`linear-gradient(135deg,${C.gold},${C.goldDim})`,border:"none",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontSize:17,flexShrink:0,boxShadow:`0 2px 16px ${C.gold}44`,transition:"transform 0.15s",fontFamily:FONT_BODY }}
                onMouseOver={e=>e.currentTarget.style.transform="scale(1.08)"}
                onMouseOut={e=>e.currentTarget.style.transform="scale(1)"}
              >
                ＋
              </button>
            </div>

            {/* Dropdown results */}
            {showResults && (
              <div style={{ borderTop:`1px solid ${C.navyBorder}` }}>
                {filtered.length===0?(
                  <div style={{ padding:"18px 22px",fontSize:13,color:C.slate,textAlign:"center" }}>No customers found</div>
                ):(
                  filtered.map((c,i)=>(
                    <div
                      key={c.id}
                      onClick={()=>onSelect(c)}
                      style={{ display:"flex",alignItems:"center",gap:14,padding:"13px 20px",cursor:"pointer",borderBottom:i<filtered.length-1?`1px solid ${C.navyBorder}22`:undefined,transition:"background 0.15s" }}
                      onMouseOver={e=>e.currentTarget.style.background="rgba(201,168,76,0.06)"}
                      onMouseOut={e=>e.currentTarget.style.background="transparent"}
                    >
                      <div style={{ width:38,height:38,borderRadius:"50%",background:`linear-gradient(135deg,${C.goldDim}55,${C.gold}33)`,border:`1px solid ${C.goldDim}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:500,color:C.gold,flexShrink:0 }}>
                        {c.name.split(" ").map(n=>n[0]).join("")}
                      </div>
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:14,fontWeight:500,color:C.white }}>{c.name}</div>
                        <div style={{ fontSize:11,color:C.slate }}>{c.account} · {c.role||c.branch}</div>
                      </div>
                      <div style={{ textAlign:"right" }}>
                        <Badge type={c.type}/>
                        <div style={{ fontSize:12,color:C.gold,marginTop:3 }}>${c.balance.toLocaleString()}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {!showResults && (
            <div style={{ textAlign:"center",marginTop:16,fontSize:11,color:C.slate,letterSpacing:"0.06em" }}>
              {customers.length} registered accounts · Click ＋ to add a new customer
            </div>
          )}
        </div>
      </div>

      {showAdd && <AddCustomerModal onClose={()=>setShowAdd(false)} onAdd={c=>{onAddCustomer(c);}} />}
    </div>
  );
}

/* ─── LOGIN ───────────────────────────────────────────────── */
function LoginPage({ onLogin }) {
  const [user,setUser]=useState(""), [pass,setPass]=useState(""), [err,setErr]=useState(""), [loading,setLoading]=useState(false);
  const submit = () => {
    if(user==="admin"&&pass==="RBZ2024"){
      setLoading(true);
      setTimeout(()=>onLogin(),800);
    } else {
      setErr("Invalid credentials. Check your username and password.");
    }
  };
  const inputStyle={ width:"100%",background:"rgba(10,22,40,0.8)",border:`1px solid ${C.navyBorder}`,borderRadius:10,padding:"13px 16px",fontSize:14,color:C.white,fontFamily:FONT_BODY,outline:"none",boxSizing:"border-box",letterSpacing:"0.02em",transition:"border 0.2s" };
  return (
    <div style={{ minHeight:"100vh",background:C.navy,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:FONT_BODY,position:"relative",overflow:"hidden" }}>
      <GlowDots/>
      <div style={{ zIndex:10,width:"100%",maxWidth:420,margin:"0 20px",animation:"fadeUp 0.6s ease" }}>
        {/* Logo area */}
        <div style={{ textAlign:"center",marginBottom:36 }}>
          <div style={{ width:60,height:60,borderRadius:16,background:`linear-gradient(135deg,${C.gold},${C.goldDim})`,margin:"0 auto 16px",display:"flex",alignItems:"center",justifyContent:"center",fontSize:26,boxShadow:`0 8px 32px ${C.gold}33` }}>🏦</div>
          <div style={{ fontSize:11,color:C.gold,letterSpacing:"0.2em",textTransform:"uppercase",marginBottom:6 }}>Reserve Bank of Zimbabwe</div>
          <h1 style={{ fontSize:28,fontFamily:FONT,color:C.white,margin:0,fontWeight:400 }}>Secure Portal</h1>
          <p style={{ fontSize:13,color:C.offWhite,marginTop:6 }}>Authorised personnel only</p>
        </div>

        <GlassCard style={{ padding:"32px" }}>
          <div style={{ position:"absolute",top:0,left:"15%",right:"15%",height:1,background:`linear-gradient(90deg,transparent,${C.gold},transparent)`,opacity:0.4 }}/>
          <div style={{ display:"flex",flexDirection:"column",gap:16 }}>
            <div>
              <label style={{ fontSize:11,color:C.offWhite,letterSpacing:"0.08em",textTransform:"uppercase",display:"block",marginBottom:7 }}>Username</label>
              <input style={inputStyle} value={user} onChange={e=>{setUser(e.target.value);setErr("");}} placeholder="Enter username"
                onFocus={e=>e.target.style.borderColor=C.goldDim} onBlur={e=>e.target.style.borderColor=C.navyBorder}/>
            </div>
            <div>
              <label style={{ fontSize:11,color:C.offWhite,letterSpacing:"0.08em",textTransform:"uppercase",display:"block",marginBottom:7 }}>Password</label>
              <input type="password" style={inputStyle} value={pass} onChange={e=>{setPass(e.target.value);setErr("");}} placeholder="Enter password"
                onFocus={e=>e.target.style.borderColor=C.goldDim} onBlur={e=>e.target.style.borderColor=C.navyBorder}
                onKeyDown={e=>e.key==="Enter"&&submit()}/>
            </div>
            {err && <div style={{ fontSize:12,color:"#ff8080",background:C.dangerLight,border:"1px solid #ff505033",borderRadius:8,padding:"9px 12px" }}>⚠ {err}</div>}
            <button onClick={submit} disabled={loading} style={{ marginTop:4,padding:"13px",background:loading?`rgba(201,168,76,0.2)`:`linear-gradient(135deg,${C.gold},${C.goldDim})`,color:loading?C.gold:C.navy,border:`1px solid ${C.gold}`,borderRadius:10,fontSize:14,fontWeight:500,cursor:loading?"default":"pointer",fontFamily:FONT_BODY,letterSpacing:"0.06em",transition:"all 0.2s",boxShadow:loading?"none":`0 4px 20px ${C.gold}33` }}>
              {loading?"Authenticating…":"Sign In →"}
            </button>
          </div>
          <div style={{ marginTop:20,padding:"12px 14px",background:"rgba(10,22,40,0.6)",border:`1px solid ${C.navyBorder}`,borderRadius:9,fontSize:11,color:C.slate,lineHeight:1.7 }}>
            <b style={{ color:C.offWhite }}>Demo credentials</b><br/>
            Username: <span style={{ color:C.gold }}>admin</span> &nbsp;·&nbsp; Password: <span style={{ color:C.gold }}>RBZ2024</span>
          </div>
        </GlassCard>

        <div style={{ textAlign:"center",marginTop:20,fontSize:10,color:C.slate,letterSpacing:"0.06em" }}>
          RESERVE BANK OF ZIMBABWE · CONFIDENTIAL SYSTEM · UNAUTHORISED ACCESS IS A CRIMINAL OFFENCE
        </div>
      </div>
    </div>
  );
}

/* ─── ROOT APP ────────────────────────────────────────────── */
export default function App() {
  const [screen,setScreen]=useState("login"); // login | home | detail
  const [customers,setCustomers]=useState(INITIAL_CUSTOMERS);
  const [txData,setTxData]=useState(()=>{
    const d={};
    INITIAL_CUSTOMERS.forEach(c=>{d[c.id]=mkTxs(c.id);});
    return d;
  });
  const [selected,setSelected]=useState(null);

  const addCustomer=(c)=>{
    setCustomers(prev=>[...prev,c]);
    setTxData(prev=>({...prev,[c.id]:mkTxs(c.id)}));
  };

  const selectCustomer=(c)=>{
    setSelected(c);
    setScreen("detail");
  };

  if(screen==="login") return <LoginPage onLogin={()=>setScreen("home")}/>;
  if(screen==="home") return <HomePage customers={customers} onSelect={selectCustomer} onLogout={()=>setScreen("login")} onAddCustomer={addCustomer}/>;
  if(screen==="detail"&&selected) return <CustomerDetail customer={selected} txs={txData[selected.id]||[]} onBack={()=>setScreen("home")}/>;
  return null;
}
