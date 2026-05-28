import { useState, useEffect, useRef, useCallback, useMemo } from "react";

/* ═══════════════════════════════════════════════════════════════
   LAYER 1 — CONSTANTS & DESIGN TOKENS
   Centralised single source of truth. No magic strings/numbers.
═══════════════════════════════════════════════════════════════ */
const APP_CONFIG = Object.freeze({
  APP_NAME: "RBZ Customer Intelligence Platform",
  ORG: "Reserve Bank of Zimbabwe",
  VERSION: "2.4.1",
  SESSION_TIMEOUT_MS: 10 * 60 * 1000,   // 10 min inactivity auto-logout
  MAX_LOGIN_ATTEMPTS: 5,
  LOCKOUT_DURATION_MS: 15 * 60 * 1000,  // 15 min lockout after brute-force
  MFA_CODE: "284751",                    // Simulated TOTP code
  LARGE_TX_THRESHOLD: 5000,
  DATA_CLASSIFICATION: "CONFIDENTIAL — RBZ RESTRICTED",
});

const C = Object.freeze({
  gold: "#C9A84C", goldLight: "#F0D080", goldDim: "#8A6A28",
  navy: "#08131F", navyMid: "#0D1E30", navyLight: "#142840",
  navyBorder: "#1A3050", navyBorderLight: "#2A4870",
  slate: "#5A7A9F", slateLight: "#8AAACF",
  white: "#EEF4FF", offWhite: "#8A9DBF",
  danger: "#D94040", dangerDim: "#2A0F0F", dangerBorder: "#6B2020",
  success: "#28936A", successDim: "#071F14", successBorder: "#1B5C42",
  amber: "#C47A12", amberDim: "#281800",
  glass: "rgba(13,30,48,0.78)",
  glassBorder: "rgba(201,168,76,0.16)",
});

const FONT = `'DM Serif Display', Georgia, 'Times New Roman', serif`;
const FONT_MONO = `'DM Mono', 'Courier New', monospace`;
const FONT_BODY = `'DM Sans', 'Helvetica Neue', sans-serif`;

/* ═══════════════════════════════════════════════════════════════
   LAYER 2 — SECURITY MODULE
   Handles: auth, session, RBAC, lockout, MFA, audit trail,
            input sanitisation, data masking.
═══════════════════════════════════════════════════════════════ */

// --- Input Sanitisation (XSS prevention) ---
const Security = {
  sanitise: (str) =>
    String(str ?? "")
      .replace(/[<>'"&]/g, (c) => ({ "<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;","&":"&amp;" }[c]))
      .trim()
      .slice(0, 256),

  sanitiseNumber: (v) => {
    const n = parseFloat(v);
    return isFinite(n) && n >= 0 ? n : null;
  },

  // Validate account number format
  validateAccount: (acc) => /^RBZ-\d{4}-\d{4}$/.test(acc.trim()),

  // Mask sensitive data — show last 4 chars only
  maskAccount: (acc) => acc ? `${"•".repeat(acc.length - 4)}${acc.slice(-4)}` : "—",
  maskBalance: (bal) => `${"•".repeat(6)}`,

  // Simple password policy check
  validatePassword: (p) => p.length >= 6,

  // Generate a pseudo-session token
  generateToken: () =>
    Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join(""),
};

// --- RBAC Roles & Permissions ---
const ROLES = Object.freeze({
  ADMIN:  { label: "System Administrator", canView: true, canAdd: true, canExport: true, canEscalate: true, canViewBalance: true, canViewFull: true },
  ANALYST:{ label: "Risk Analyst",         canView: true, canAdd: false, canExport: true, canEscalate: true, canViewBalance: true, canViewFull: false },
  VIEWER: { label: "Read-Only Viewer",     canView: true, canAdd: false, canExport: false, canEscalate: false, canViewBalance: false, canViewFull: false },
});

// Credential store (in real system: hashed in DB, never in frontend)
const CREDENTIAL_STORE = Object.freeze([
  { username: "admin",   password: "RBZ2024!",   role: "ADMIN",   name: "System Administrator", badge: "RBZ-SYS-001" },
  { username: "analyst", password: "Analyst99",  role: "ANALYST", name: "T. Moyo (Risk)",        badge: "RBZ-ANL-012" },
  { username: "viewer",  password: "View2024",   role: "VIEWER",  name: "C. Ndlovu (Audit)",     badge: "RBZ-AUD-007" },
]);

// --- Audit Logger ---
// Immutable append-only log — simulates a SIEM/audit-trail system
const createAuditLogger = () => {
  let log = [];
  return {
    record: (action, detail = "", severity = "INFO", user = "SYSTEM") => {
      const entry = Object.freeze({
        id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2,7).toUpperCase()}`,
        ts: new Date().toISOString(),
        user,
        action,
        detail: Security.sanitise(detail),
        severity,  // INFO | WARN | CRITICAL
        ip: "10.0.RBZ.1",  // Simulated internal IP
      });
      log = [...log, entry];
      return entry;
    },
    getAll: () => [...log],
    getLast: (n = 20) => [...log].slice(-n).reverse(),
  };
};
const AuditLog = createAuditLogger();

/* ═══════════════════════════════════════════════════════════════
   LAYER 3 — DATA LAYER
   Seeded sample data. In production: API calls with JWT bearer.
═══════════════════════════════════════════════════════════════ */
const MONTHS = ["Jul","Aug","Sep","Oct","Nov","Dec"];
const CATEGORIES = ["Transfers","Forex","Investments","Operations","Payroll","Utilities","Services","ATM Withdrawal"];
const CAT_COLORS = [C.gold,"#3A8ADD","#28936A","#C47A12","#7F77DD","#4DAAA5","#D85A30","#6A8BBF"];

function generateTransactions(customerId) {
  const txs = [];
  for (let m = 0; m < 6; m++) {
    const count = 10 + Math.floor(Math.random() * 14);
    for (let i = 0; i < count; i++) {
      const d = new Date(2025, 6 + m, 1 + Math.floor(Math.random() * 27));
      const cat = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
      const isLarge = Math.random() < 0.06;
      const isCross = Math.random() < 0.04;
      const amount = isLarge ? 5000 + Math.random() * 75000 : 100 + Math.random() * 3900;
      const locs = ["Harare","Bulawayo","Gweru","Mutare","Dubai","London","Johannesburg","Singapore"];
      const loc = isCross ? locs[4 + Math.floor(Math.random() * 4)] : locs[Math.floor(Math.random() * 4)];
      txs.push(Object.freeze({
        id: `TX-${customerId}-${m}-${i}`,
        date: d.toISOString().slice(0, 10),
        category: cat,
        description: `${cat} — ${loc}`,
        amount: parseFloat(amount.toFixed(2)),
        type: "debit",
        flagged: isLarge || isCross,
        flagReason: isLarge ? "Unusually large transfer" : isCross ? "Cross-border activity" : null,
        flagSeverity: isLarge ? "CRITICAL" : isCross ? "WARN" : null,
        location: loc,
        ref: `REF-${Math.random().toString(36).slice(2,10).toUpperCase()}`,
      }));
    }
  }
  return txs.sort((a, b) => b.date.localeCompare(a.date));
}

const SEED_CUSTOMERS = [
  { id: 1, name: "Tatenda Moyo",      account: "RBZ-0001-2847", balance: 1284050.00, type: "Sovereign",     role: "Finance Minister",    branch: "Harare HQ",  risk: "LOW",  classification: "RESTRICTED" },
  { id: 2, name: "Rudo Chikwanda",    account: "RBZ-0002-5531", balance: 429000.00,  type: "Corporate",     role: "CEO, NMB Bank",        branch: "Bulawayo",   risk: "LOW",  classification: "CONFIDENTIAL" },
  { id: 3, name: "Farai Mutasa",      account: "RBZ-0003-9104", balance: 8760075.00, type: "Institutional", role: "Director, ZIMRA",      branch: "Harare HQ",  risk: "MED",  classification: "RESTRICTED" },
  { id: 4, name: "Chipo Ndlovu",      account: "RBZ-0004-3327", balance: 185020.00,  type: "Premium",       role: "Senior Risk Analyst",  branch: "Gweru",      risk: "LOW",  classification: "CONFIDENTIAL" },
  { id: 5, name: "Takudzwa Sibanda",  account: "RBZ-0005-7712", balance: 3100000.00, type: "Corporate",     role: "MD, CBZ Holdings",     branch: "Mutare",     risk: "HIGH", classification: "RESTRICTED" },
];

/* ═══════════════════════════════════════════════════════════════
   LAYER 4 — HOOKS (Custom reusable logic)
═══════════════════════════════════════════════════════════════ */

// Session hook — manages token, expiry, inactivity timeout
function useSession() {
  const [session, setSession] = useState(null);
  const timer = useRef(null);

  const resetTimer = useCallback(() => {
    clearTimeout(timer.current);
    if (session) {
      timer.current = setTimeout(() => {
        AuditLog.record("SESSION_EXPIRED", "Auto-logout due to inactivity", "WARN", session?.user?.username);
        setSession(null);
      }, APP_CONFIG.SESSION_TIMEOUT_MS);
    }
  }, [session]);

  useEffect(() => {
    const events = ["mousedown","keydown","scroll","touchstart"];
    events.forEach(e => window.addEventListener(e, resetTimer, { passive: true }));
    return () => events.forEach(e => window.removeEventListener(e, resetTimer));
  }, [resetTimer]);

  useEffect(() => {
    resetTimer();
    return () => clearTimeout(timer.current);
  }, [resetTimer]);

  const login = useCallback((user, token) => {
    const s = { user, token, createdAt: Date.now(), expiresAt: Date.now() + APP_CONFIG.SESSION_TIMEOUT_MS };
    setSession(s);
    AuditLog.record("SESSION_CREATED", `User ${user.username} authenticated`, "INFO", user.username);
    return s;
  }, []);

  const logout = useCallback((reason = "USER_LOGOUT") => {
    if (session) AuditLog.record("SESSION_DESTROYED", reason, "INFO", session.user?.username);
    setSession(null);
    clearTimeout(timer.current);
  }, [session]);

  const can = useCallback((perm) => {
    if (!session) return false;
    return ROLES[session.user.role]?.[perm] ?? false;
  }, [session]);

  return { session, login, logout, can };
}

// Lockout hook — brute-force protection
function useLockout() {
  const [attempts, setAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(null);
  const isLocked = lockedUntil && Date.now() < lockedUntil;
  const remaining = isLocked ? Math.ceil((lockedUntil - Date.now()) / 60000) : 0;

  const recordFail = useCallback(() => {
    const next = attempts + 1;
    setAttempts(next);
    if (next >= APP_CONFIG.MAX_LOGIN_ATTEMPTS) {
      const until = Date.now() + APP_CONFIG.LOCKOUT_DURATION_MS;
      setLockedUntil(until);
      AuditLog.record("ACCOUNT_LOCKOUT", `Locked after ${next} failed attempts`, "CRITICAL", "UNKNOWN");
    } else {
      AuditLog.record("LOGIN_FAILURE", `Attempt ${next} of ${APP_CONFIG.MAX_LOGIN_ATTEMPTS}`, "WARN", "UNKNOWN");
    }
  }, [attempts]);

  const reset = useCallback(() => { setAttempts(0); setLockedUntil(null); }, []);

  return { attempts, isLocked, remaining, recordFail, reset, attemptsLeft: APP_CONFIG.MAX_LOGIN_ATTEMPTS - attempts };
}

/* ═══════════════════════════════════════════════════════════════
   LAYER 5 — PURE UI PRIMITIVES
   Stateless, reusable, accessible.
═══════════════════════════════════════════════════════════════ */

function GlowBg() {
  return (
    <>
      <div aria-hidden="true" style={{ position:"fixed",inset:0,pointerEvents:"none",overflow:"hidden",zIndex:0 }}>
        <div style={{ position:"absolute",width:700,height:700,borderRadius:"50%",background:"radial-gradient(circle,rgba(201,168,76,0.06) 0%,transparent 68%)",top:"-15%",left:"-8%",animation:"p1 9s ease-in-out infinite" }}/>
        <div style={{ position:"absolute",width:500,height:500,borderRadius:"50%",background:"radial-gradient(circle,rgba(40,100,180,0.05) 0%,transparent 68%)",bottom:"0%",right:"-6%",animation:"p2 11s ease-in-out infinite" }}/>
        <div style={{ position:"absolute",width:400,height:400,borderRadius:"50%",background:"radial-gradient(circle,rgba(201,168,76,0.04) 0%,transparent 68%)",top:"45%",right:"18%",animation:"p1 13s ease-in-out infinite 3s" }}/>
        {/* Subtle grid lines */}
        <div style={{ position:"absolute",inset:0,backgroundImage:`linear-gradient(rgba(201,168,76,0.015) 1px,transparent 1px),linear-gradient(90deg,rgba(201,168,76,0.015) 1px,transparent 1px)`,backgroundSize:"60px 60px" }}/>
      </div>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:ital,wght@0,300;0,400;0,500;1,400&family=DM+Mono:wght@400;500&display=swap');
        *{box-sizing:border-box;-webkit-font-smoothing:antialiased}
        :root{--gold:${C.gold};--navy:${C.navy}}
        @keyframes p1{0%,100%{transform:scale(1);opacity:.7}50%{transform:scale(1.18);opacity:1}}
        @keyframes p2{0%,100%{transform:scale(1);opacity:.5}50%{transform:scale(1.25);opacity:.9}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(22px)}to{opacity:1;transform:translateY(0)}}
        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        @keyframes slideIn{from{opacity:0;transform:scale(.93) translateY(18px)}to{opacity:1;transform:scale(1) translateY(0)}}
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
        input:focus,select:focus,button:focus-visible{outline:2px solid ${C.gold}!important;outline-offset:2px}
        ::-webkit-scrollbar{width:5px;height:5px}
        ::-webkit-scrollbar-track{background:${C.navy}}
        ::-webkit-scrollbar-thumb{background:${C.navyBorderLight};border-radius:3px}
        .row-hover:hover{background:rgba(201,168,76,0.04)!important}
        .btn-gold{transition:all .18s!important}
        .btn-gold:hover:not(:disabled){filter:brightness(1.1);box-shadow:0 4px 24px rgba(201,168,76,.35)!important}
        .btn-ghost:hover{border-color:${C.navyBorderLight}!important;color:${C.white}!important}
      `}</style>
    </>
  );
}

const Glass = ({ children, style = {}, onClick, role: ariaRole, tabIndex }) => (
  <div role={ariaRole} tabIndex={tabIndex} onClick={onClick} style={{
    background: C.glass, backdropFilter:"blur(20px) saturate(1.5)",
    border:`1px solid ${C.glassBorder}`, borderRadius:20,
    boxShadow:"0 12px 56px rgba(0,0,0,.55),inset 0 1px 0 rgba(201,168,76,.1)",
    ...style
  }}>{children}</div>
);

const Divider = ({ gold }) => (
  <div aria-hidden="true" style={{ height:1, background:gold?`linear-gradient(90deg,transparent,${C.gold},transparent)`:`linear-gradient(90deg,transparent,${C.navyBorderLight},transparent)`, margin:"16px 0", opacity:gold?.5:.4 }}/>
);

const ClassificationBanner = ({ level = "CONFIDENTIAL" }) => (
  <div role="status" aria-label={`Data classification: ${level}`} style={{ background:level==="RESTRICTED"?`linear-gradient(90deg,${C.dangerDim},${C.dangerDim})`:`linear-gradient(90deg,${C.amberDim},${C.amberDim})`, borderBottom:`1px solid ${level==="RESTRICTED"?C.dangerBorder:C.amber}44`, padding:"4px 0", textAlign:"center", fontSize:10, color:level==="RESTRICTED"?"#ff8080":"#d4a830", fontFamily:FONT_MONO, letterSpacing:"0.18em", userSelect:"none" }}>
    🔒 {APP_CONFIG.DATA_CLASSIFICATION} · {level} · AUTHORISED PERSONNEL ONLY
  </div>
);

function Badge({ type }) {
  const map = { Sovereign:[C.goldDim,C.goldLight], Corporate:["#0F2244","#6AAADE"], Institutional:["#16143A","#9090E0"], Premium:["#0A2010","#4DC87A"], HIGH:["#2A0F0F","#FF7070"], MED:[C.amberDim,"#FFAA40"], LOW:[C.successDim,"#5CD49A"] };
  const [bg,fg] = map[type] || ["#1A2030","#8899BB"];
  return <span role="status" style={{ fontSize:10,fontFamily:FONT_BODY,background:bg,color:fg,padding:"2px 9px",borderRadius:999,letterSpacing:"0.07em",fontWeight:500,border:`1px solid ${fg}28` }}>{type}</span>;
}

function RiskBadge({ level }) {
  return <span style={{ fontSize:10,fontFamily:FONT_MONO,color:level==="HIGH"?"#ff7070":level==="MED"?"#ffaa40":"#5CD49A",letterSpacing:"0.1em" }}>RISK: {level}</span>;
}

function MetricCard({ label, value, icon, accent, sub }) {
  return (
    <div style={{ background:"rgba(8,19,31,0.7)",border:`1px solid ${C.navyBorder}`,borderRadius:14,padding:"16px 18px" }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8 }}>
        <span style={{ fontSize:10,color:C.offWhite,fontFamily:FONT_BODY,letterSpacing:"0.1em",textTransform:"uppercase" }}>{label}</span>
        <span style={{ fontSize:16,opacity:.45 }} aria-hidden="true">{icon}</span>
      </div>
      <div style={{ fontSize:22,fontWeight:500,fontFamily:FONT_BODY,color:accent||C.white }}>{value}</div>
      {sub && <div style={{ fontSize:10,color:C.slate,marginTop:4,fontFamily:FONT_BODY }}>{sub}</div>}
    </div>
  );
}

function MiniBar({ data, labels, color }) {
  const max = Math.max(...data, 1);
  return (
    <div role="img" aria-label="Monthly spend bar chart" style={{ display:"flex",gap:5,alignItems:"flex-end",height:100 }}>
      {data.map((v,i) => (
        <div key={i} style={{ flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:4 }}>
          <div title={`${labels[i]}: $${v.toLocaleString()}`} style={{ width:"100%",background:color,borderRadius:"3px 3px 0 0",height:Math.max(3,(v/max)*82),opacity:.82,transition:"height .5s ease" }}/>
          <span style={{ fontSize:9,color:C.offWhite,fontFamily:FONT_MONO }}>{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

function DonutMini({ slices }) {
  const total = slices.reduce((s,x)=>s+x.v,0)||1;
  let off = 0;
  const paths = slices.map(s => {
    const pct=s.v/total, start=off; off+=pct;
    const a1=start*Math.PI*2-Math.PI/2, a2=off*Math.PI*2-Math.PI/2;
    const x1=50+40*Math.cos(a1),y1=50+40*Math.sin(a1),x2=50+40*Math.cos(a2),y2=50+40*Math.sin(a2);
    return { d:`M50,50 L${x1},${y1} A40,40 0 ${pct>.5?1:0},1 ${x2},${y2} Z`, c:s.c, label:s.l, pct:(pct*100).toFixed(0) };
  });
  return (
    <svg viewBox="0 0 100 100" style={{ width:88,height:88,flexShrink:0 }} role="img" aria-label="Category donut chart">
      {paths.map((p,i) => <path key={i} d={p.d} fill={p.c} stroke={C.navyMid} strokeWidth="1.5"><title>{p.label}: {p.pct}%</title></path>)}
      <circle cx="50" cy="50" r="26" fill={C.navyMid}/>
      <text x="50" y="53" textAnchor="middle" fontSize="8.5" fontFamily={FONT_BODY} fill={C.offWhite}>spend</text>
    </svg>
  );
}

function FlagChip({ reason, severity }) {
  const c = severity==="CRITICAL" ? ["#ff6060",C.dangerDim,C.dangerBorder] : ["#ffaa40",C.amberDim,"#6B4010"];
  return <span role="alert" style={{ fontSize:10,background:c[1],color:c[0],padding:"2px 8px",borderRadius:999,border:`1px solid ${c[2]}`,fontFamily:FONT_MONO }}>⚠ {reason}</span>;
}

function PermGuard({ can, fallback = null, children }) {
  return can ? children : fallback;
}

/* ═══════════════════════════════════════════════════════════════
   LAYER 6 — LOAN CALCULATOR
   Business logic separated from presentation.
═══════════════════════════════════════════════════════════════ */
function computeLoan(principal, annualRate, termMonths) {
  const r = annualRate / 1200;
  const monthly = principal * r / (1 - Math.pow(1 + r, -termMonths));
  const total = monthly * termMonths;
  const interest = total - principal;
  const schedule = [];
  let balance = principal;
  for (let i = 1; i <= Math.min(termMonths, 12); i++) {
    const ip = balance * r, pp = monthly - ip;
    balance = Math.max(0, balance - pp);
    schedule.push({ month: i, monthly, ip, pp, balance });
  }
  return { monthly, total, interest, schedule };
}

function LoanCalculator({ userRole }) {
  const [p, setP] = useState(100000);
  const [r, setR] = useState(14);
  const [t, setT] = useState(24);
  const result = useMemo(() => computeLoan(p, r, t), [p, r, t]);
  const sliderStyle = { width:"100%", accentColor:C.gold, cursor:"pointer" };
  const rec = r<=12 ? "Excellent rate. Loan parameters are within institutional risk tolerance." : r<=22 ? "Moderate risk band. Recommend 15% collateral coverage per RBZ directive." : "High interest exposure. Mandatory risk committee approval required (SI 2024/07).";

  return (
    <section aria-label="Loan calculator" style={{ display:"flex",flexDirection:"column",gap:18,fontFamily:FONT_BODY }}>
      <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:14 }}>
        {[
          { label:"Principal (USD)", min:5000,  max:5000000, step:5000, val:p, set:setP, fmt:v=>`$${v.toLocaleString()}` },
          { label:"Annual Rate (%)", min:5,     max:40,      step:0.5,  val:r, set:setR, fmt:v=>`${v}%` },
          { label:"Term (months)",  min:6,     max:120,     step:6,    val:t, set:setT, fmt:v=>`${v} mo` },
        ].map(s => (
          <div key={s.label} style={{ background:"rgba(8,19,31,.65)",border:`1px solid ${C.navyBorder}`,borderRadius:12,padding:"14px 16px" }}>
            <div style={{ fontSize:10,color:C.offWhite,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:8 }}>{s.label}</div>
            <input type="range" min={s.min} max={s.max} step={s.step} value={s.val} onChange={e=>s.set(+e.target.value)} style={sliderStyle} aria-label={s.label} aria-valuenow={s.val}/>
            <div style={{ fontSize:18,fontWeight:500,color:C.gold,marginTop:6,fontFamily:FONT_MONO }}>{s.fmt(s.val)}</div>
          </div>
        ))}
      </div>
      <div style={{ display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12 }}>
        <MetricCard label="Monthly Payment" value={`$${result.monthly.toFixed(0)}`} icon="📅" accent={C.gold}/>
        <MetricCard label="Total Repayment"  value={`$${result.total.toFixed(0)}`}   icon="💰"/>
        <MetricCard label="Total Interest"   value={`$${result.interest.toFixed(0)}`} icon="📈" accent={C.danger}/>
      </div>
      <div role="note" style={{ background:`linear-gradient(135deg,rgba(201,168,76,.08),rgba(201,168,76,.03))`,border:`1px solid ${C.goldDim}44`,borderRadius:12,padding:"12px 16px",fontSize:13,color:C.goldLight }}>
        <b style={{ fontFamily:FONT }}>RBZ Risk Assessment:</b> {rec}
      </div>
      <div>
        <div style={{ fontSize:10,color:C.offWhite,letterSpacing:"0.09em",textTransform:"uppercase",marginBottom:10 }}>Amortisation Schedule — First 12 Months</div>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%",borderCollapse:"collapse",fontSize:12,fontFamily:FONT_MONO }} role="table" aria-label="Loan amortisation schedule">
            <thead>
              <tr>{["Month","Payment","Interest","Principal","Balance"].map(h=>(
                <th key={h} scope="col" style={{ textAlign:"right",padding:"7px 10px",color:C.offWhite,fontWeight:400,borderBottom:`1px solid ${C.navyBorder}`,fontFamily:FONT_BODY,fontSize:11,letterSpacing:"0.06em",textTransform:"uppercase" }}>{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {result.schedule.map(row => (
                <tr key={row.month} className="row-hover" style={{ borderBottom:`1px solid ${C.navyBorder}22`,transition:"background .15s" }}>
                  <td style={{ padding:"7px 10px",textAlign:"right",color:C.offWhite }}>{row.month}</td>
                  <td style={{ padding:"7px 10px",textAlign:"right",color:C.white }}>${row.monthly.toFixed(2)}</td>
                  <td style={{ padding:"7px 10px",textAlign:"right",color:C.danger }}>${row.ip.toFixed(2)}</td>
                  <td style={{ padding:"7px 10px",textAlign:"right",color:C.success }}>${row.pp.toFixed(2)}</td>
                  <td style={{ padding:"7px 10px",textAlign:"right",fontWeight:500,color:C.gold }}>${row.balance.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   LAYER 7 — AI INTELLIGENCE MODULE
═══════════════════════════════════════════════════════════════ */
function AIInsights({ customer, txs, session, logAction }) {
  const [loading, setLoading] = useState(false);
  const [insights, setInsights] = useState(null);
  const [error, setError] = useState(null);

  const go = async () => {
    setLoading(true); setInsights(null); setError(null);
    logAction("AI_REPORT_REQUESTED", `Customer: ${customer.name}`);
    const flagged = txs.filter(t=>t.flagged).length;
    const total = txs.reduce((s,t)=>s+t.amount,0);
    const catMap = txs.reduce((a,t)=>{a[t.category]=(a[t.category]||0)+t.amount;return a},{});
    const top = Object.entries(catMap).sort((a,b)=>b[1]-a[1])[0];
    const prompt = `You are a senior risk intelligence officer at the Reserve Bank of Zimbabwe. Analyse this account and provide exactly 3 expert insights as JSON. Max 40 words each. Professional and regulatory-compliant. Return ONLY valid JSON — no markdown, no preamble: {"insights":[{"icon":"📊","title":"Spending Pattern","body":"..."},{"icon":"🛡","title":"Risk Profile","body":"..."},{"icon":"⚡","title":"Strategic Recommendation","body":"..."}]}. Data: Name:${Security.sanitise(customer.name)}, Type:${customer.type}, Risk:${customer.risk}, Balance:$${customer.balance.toLocaleString()}, Transactions:${txs.length}, Flagged:${flagged}, TopCategory:${top?.[0]}($${top?.[1].toFixed(0)}), TotalSpend6mo:$${total.toFixed(0)}.`;
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model:"claude-sonnet-4-20250514", max_tokens:1000, messages:[{role:"user",content:prompt}] }),
      });
      if (!res.ok) throw new Error(`API error ${res.status}`);
      const data = await res.json();
      const text = data.content?.find(b=>b.type==="text")?.text || "";
      const parsed = JSON.parse(text.replace(/```json|```/g,"").trim());
      setInsights(parsed.insights);
      logAction("AI_REPORT_GENERATED", `Customer: ${customer.name}`, "INFO");
    } catch (e) {
      setError("Intelligence report temporarily unavailable. Please retry.");
      logAction("AI_REPORT_ERROR", e.message, "WARN");
    }
    setLoading(false);
  };

  return (
    <section aria-label="AI intelligence panel" style={{ display:"flex",flexDirection:"column",gap:18,fontFamily:FONT_BODY }}>
      <p style={{ fontSize:13,color:C.offWhite,margin:0 }}>
        Generate a real-time AI intelligence report for <b style={{ color:C.white }}>{customer.name}</b> using the RBZ Intelligence Layer powered by Claude.
      </p>
      <button className="btn-gold" onClick={go} disabled={loading} aria-busy={loading} style={{ alignSelf:"flex-start",background:loading?`rgba(201,168,76,.12)`:`linear-gradient(135deg,${C.gold},${C.goldDim})`,color:loading?C.gold:C.navy,border:`1px solid ${C.gold}`,borderRadius:10,padding:"10px 22px",fontSize:13,fontFamily:FONT_BODY,fontWeight:500,cursor:loading?"wait":"pointer",letterSpacing:"0.05em" }}>
        {loading ? "⟳ Analysing…" : "Generate Intelligence Report ↗"}
      </button>
      {error && <div role="alert" style={{ fontSize:13,color:"#ff8080",background:C.dangerDim,border:`1px solid ${C.dangerBorder}`,borderRadius:9,padding:"10px 14px" }}>⚠ {error}</div>}
      {insights && (
        <div style={{ display:"flex",flexDirection:"column",gap:12 }}>
          {insights.map((ins,i)=>(
            <div key={i} style={{ display:"flex",gap:14,padding:"16px 18px",background:"rgba(8,19,31,.75)",border:`1px solid ${[C.gold,"#378ADD","#28936A"][i]}33`,borderLeft:`3px solid ${[C.gold,"#378ADD","#28936A"][i]}`,borderRadius:12 }}>
              <span style={{ fontSize:22,flexShrink:0 }} aria-hidden="true">{ins.icon}</span>
              <div>
                <div style={{ fontSize:11,fontWeight:500,color:[C.gold,"#6AAADE","#5CD49A"][i],letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:5 }}>{ins.title}</div>
                <div style={{ fontSize:13,color:C.white,lineHeight:1.65 }}>{Security.sanitise(ins.body)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   LAYER 8 — AUDIT LOG VIEWER
═══════════════════════════════════════════════════════════════ */
function AuditLogViewer({ entries }) {
  const sevColor = { INFO:C.slate, WARN:"#ffaa40", CRITICAL:"#ff6060" };
  return (
    <section aria-label="Audit trail" style={{ display:"flex",flexDirection:"column",gap:0,fontFamily:FONT_MONO }}>
      <div style={{ fontSize:10,color:C.offWhite,letterSpacing:"0.1em",textTransform:"uppercase",marginBottom:12,fontFamily:FONT_BODY }}>Immutable Audit Trail — Last {entries.length} Events</div>
      <div style={{ border:`1px solid ${C.navyBorder}`,borderRadius:12,overflow:"hidden",fontSize:11 }}>
        {entries.length===0 && <div style={{ padding:"18px",color:C.offWhite,textAlign:"center",fontSize:12,fontFamily:FONT_BODY }}>No audit events recorded yet.</div>}
        {entries.map((e,i) => (
          <div key={e.id} className="row-hover" style={{ display:"grid",gridTemplateColumns:"160px 80px 110px 1fr",gap:0,padding:"9px 14px",borderBottom:i<entries.length-1?`1px solid ${C.navyBorder}22`:undefined,alignItems:"center" }}>
            <span style={{ color:C.slate,fontSize:10 }}>{e.ts.replace("T"," ").slice(0,19)}</span>
            <span style={{ color:sevColor[e.severity]||C.slate,fontSize:10 }}>{e.severity}</span>
            <span style={{ color:C.offWhite,fontSize:10 }}>{e.user}</span>
            <span style={{ color:C.white,fontSize:11 }}>{e.action} — {e.detail}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   LAYER 9 — CUSTOMER DETAIL (DASHBOARD)
═══════════════════════════════════════════════════════════════ */
const TABS_CONFIG = [
  { id:"overview",    label:"Overview",          minRole:"VIEWER" },
  { id:"transactions",label:"Transactions",       minRole:"VIEWER" },
  { id:"fraud",       label:"Fraud Alerts",       minRole:"ANALYST" },
  { id:"loan",        label:"Loan Calculator",    minRole:"ANALYST" },
  { id:"ai",          label:"AI Intelligence",    minRole:"ANALYST" },
  { id:"audit",       label:"Audit Trail",        minRole:"ADMIN"   },
];

function CustomerDetail({ customer, txs, session, onBack, logAction }) {
  const [tab, setTab] = useState("overview");
  const [txFilter, setTxFilter] = useState("all");
  const [revealBalance, setRevealBalance] = useState(false);
  const flagged = useMemo(() => txs.filter(t=>t.flagged), [txs]);
  const total = useMemo(() => txs.reduce((s,t)=>s+t.amount,0), [txs]);
  const avg = total / (txs.length || 1);
  const monthly = useMemo(() => MONTHS.map((_,mi) => {
    const m = 6+mi;
    return txs.filter(t => new Date(t.date).getMonth()===m).reduce((s,t)=>s+t.amount,0);
  }), [txs]);
  const cats = useMemo(() => {
    const m={};
    txs.forEach(t=>{m[t.category]=(m[t.category]||0)+t.amount;});
    return Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,6);
  }, [txs]);
  const displayTxs = useMemo(() =>
    txFilter==="flagged" ? flagged :
    txFilter==="large"   ? txs.filter(t=>t.amount>=APP_CONFIG.LARGE_TX_THRESHOLD) :
    txs.slice(0,50), [txFilter, txs, flagged]);

  const canAccess = (minRole) => {
    const order = { VIEWER:0, ANALYST:1, ADMIN:2 };
    return (order[session.user.role] ?? -1) >= (order[minRole] ?? 99);
  };

  const handleTabChange = (id, minRole) => {
    if (!canAccess(minRole)) return;
    setTab(id);
    logAction("TAB_VIEWED", `Tab: ${id}, Customer: ${customer.name}`);
  };

  const handleReveal = () => {
    setRevealBalance(v => !v);
    logAction("BALANCE_REVEALED", `Customer: ${customer.name}`, "WARN");
  };

  return (
    <div style={{ minHeight:"100vh",background:C.navy,fontFamily:FONT_BODY,animation:"fadeIn .35s ease" }}>
      <GlowBg/>
      <ClassificationBanner level={customer.classification}/>

      {/* Top Navigation */}
      <header style={{ position:"sticky",top:0,zIndex:50,background:"rgba(8,19,31,.96)",backdropFilter:"blur(20px)",borderBottom:`1px solid ${C.navyBorder}` }}>
        <div style={{ maxWidth:1200,margin:"0 auto",display:"flex",alignItems:"center",gap:14,padding:"0 28px",height:58 }}>
          <button className="btn-ghost" onClick={onBack} style={{ background:"transparent",border:`1px solid ${C.navyBorder}`,color:C.offWhite,borderRadius:8,padding:"6px 13px",fontSize:12,cursor:"pointer",fontFamily:FONT_BODY,letterSpacing:"0.04em" }} aria-label="Go back to home">
            ← Back
          </button>
          <div style={{ width:1,height:24,background:C.navyBorder }}/>
          {/* Customer identity */}
          <div style={{ display:"flex",alignItems:"center",gap:10 }}>
            <div style={{ width:34,height:34,borderRadius:"50%",background:`linear-gradient(135deg,${C.goldDim},${C.gold})`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:500,color:C.navy,flexShrink:0 }} aria-hidden="true">
              {customer.name.split(" ").map(n=>n[0]).join("")}
            </div>
            <div>
              <div style={{ fontSize:13,fontWeight:500,color:C.white }}>{customer.name}</div>
              <div style={{ fontSize:10,color:C.offWhite,fontFamily:FONT_MONO }}>{Security.maskAccount(customer.account)}</div>
            </div>
          </div>
          <div style={{ display:"flex",gap:8,alignItems:"center" }}>
            <Badge type={customer.type}/>
            <RiskBadge level={customer.risk}/>
          </div>
          <div style={{ marginLeft:"auto",display:"flex",alignItems:"center",gap:10 }}>
            <PermGuard can={session && ROLES[session.user.role].canViewBalance}>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:10,color:C.offWhite,letterSpacing:"0.06em" }}>BALANCE</div>
                <div style={{ display:"flex",gap:7,alignItems:"center" }}>
                  <span style={{ fontSize:16,fontWeight:500,color:C.gold,fontFamily:FONT_MONO }}>{revealBalance ? `$${customer.balance.toLocaleString()}` : Security.maskBalance(customer.balance)}</span>
                  <button onClick={handleReveal} style={{ background:"none",border:"none",cursor:"pointer",fontSize:12,color:C.slate,padding:"2px" }} aria-label={revealBalance?"Hide balance":"Reveal balance"} title={revealBalance?"Hide":"Reveal"}>
                    {revealBalance?"🙈":"👁"}
                  </button>
                </div>
              </div>
            </PermGuard>
          </div>
        </div>
        {/* Tabs */}
        <nav aria-label="Customer sections" style={{ maxWidth:1200,margin:"0 auto",display:"flex",padding:"0 28px",borderTop:`1px solid ${C.navyBorder}22` }}>
          {TABS_CONFIG.map(t => {
            const accessible = canAccess(t.minRole);
            const active = tab===t.id;
            const isFraud = t.id==="fraud";
            return (
              <button key={t.id} onClick={()=>handleTabChange(t.id,t.minRole)} disabled={!accessible} aria-current={active?"page":undefined} style={{ padding:"12px 17px",fontSize:12,background:"none",border:"none",borderBottom:active?`2px solid ${C.gold}`:"2px solid transparent",color:!accessible?C.navyBorderLight:active?C.gold:C.offWhite,cursor:accessible?"pointer":"not-allowed",fontFamily:FONT_BODY,letterSpacing:"0.04em",transition:"color .2s",whiteSpace:"nowrap",display:"flex",alignItems:"center",gap:6,opacity:accessible?1:.4 }}>
                {t.label}
                {isFraud&&flagged.length>0&&<span role="status" aria-label={`${flagged.length} fraud alerts`} style={{ fontSize:9,background:C.dangerDim,color:"#ff8080",padding:"1px 5px",borderRadius:999,border:`1px solid ${C.dangerBorder}` }}>{flagged.length}</span>}
                {!accessible && <span style={{ fontSize:9,color:C.navyBorderLight }}>🔒</span>}
              </button>
            );
          })}
        </nav>
      </header>

      <main style={{ maxWidth:1200,margin:"0 auto",padding:"28px" }}>
        {/* OVERVIEW */}
        {tab==="overview" && (
          <div style={{ display:"flex",flexDirection:"column",gap:22,animation:"fadeUp .4s ease" }}>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:14 }}>
              <MetricCard label="Total Transactions" value={txs.length} icon="🧾" sub="Last 6 months"/>
              <MetricCard label="Total Spend" value={`$${(total/1000).toFixed(0)}k`} icon="💳" accent={C.gold} sub="6-month aggregate"/>
              <MetricCard label="Avg Transaction" value={`$${avg.toFixed(0)}`} icon="📊" sub="Mean value"/>
              <MetricCard label="Flagged Events" value={flagged.length} icon="⚠️" accent={flagged.length>4?C.danger:C.amber} sub="Needs review"/>
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"2fr 1fr",gap:18 }}>
              <Glass style={{ padding:"20px 22px" }}>
                <div style={{ fontSize:10,color:C.offWhite,letterSpacing:"0.1em",textTransform:"uppercase",marginBottom:4,fontFamily:FONT_BODY }}>Monthly Expenditure Trend</div>
                <div style={{ fontSize:10,color:C.slate,marginBottom:14,fontFamily:FONT_MONO }}>Jul — Dec 2025 · USD</div>
                <MiniBar data={monthly} labels={MONTHS} color={C.gold}/>
              </Glass>
              <Glass style={{ padding:"20px 22px" }}>
                <div style={{ fontSize:10,color:C.offWhite,letterSpacing:"0.1em",textTransform:"uppercase",marginBottom:14,fontFamily:FONT_BODY }}>Category Breakdown</div>
                <div style={{ display:"flex",gap:12,alignItems:"center" }}>
                  <DonutMini slices={cats.map((c,i)=>({v:c[1],c:CAT_COLORS[i],l:c[0]}))}/>
                  <div style={{ flex:1,display:"flex",flexDirection:"column",gap:8 }}>
                    {cats.map((c,i)=>(
                      <div key={c[0]} style={{ display:"flex",alignItems:"center",gap:7 }}>
                        <div style={{ width:7,height:7,borderRadius:2,background:CAT_COLORS[i],flexShrink:0 }} aria-hidden="true"/>
                        <span style={{ fontSize:10,flex:1,color:C.offWhite,fontFamily:FONT_BODY }}>{c[0]}</span>
                        <span style={{ fontSize:11,fontWeight:500,color:C.white,fontFamily:FONT_MONO }}>${(c[1]/1000).toFixed(0)}k</span>
                      </div>
                    ))}
                  </div>
                </div>
              </Glass>
            </div>
            <Glass style={{ padding:"16px 20px" }}>
              <div style={{ display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:0 }}>
                {[["Branch",customer.branch,"🏢"],["Account Type",customer.type,"🏷"],["Classification",customer.classification,"🔒"]].map(([k,v,ic])=>(
                  <div key={k} style={{ padding:"6px 16px",borderRight:`1px solid ${C.navyBorder}22` }}>
                    <div style={{ fontSize:10,color:C.offWhite,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:4,fontFamily:FONT_BODY }}>{ic} {k}</div>
                    <div style={{ fontSize:13,color:C.white,fontFamily:FONT_MONO }}>{v}</div>
                  </div>
                ))}
              </div>
            </Glass>
          </div>
        )}

        {/* TRANSACTIONS */}
        {tab==="transactions" && (
          <div style={{ display:"flex",flexDirection:"column",gap:16,animation:"fadeUp .4s ease" }}>
            <div role="group" aria-label="Transaction filters" style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
              {[["all",`All (${txs.length})`],["flagged",`Flagged (${flagged.length})`],["large",`Large >$${(APP_CONFIG.LARGE_TX_THRESHOLD/1000).toFixed(0)}k`]].map(([k,l])=>(
                <button key={k} onClick={()=>setTxFilter(k)} aria-pressed={txFilter===k} style={{ fontSize:11,padding:"6px 14px",background:txFilter===k?"rgba(201,168,76,.13)":"transparent",color:txFilter===k?C.gold:C.offWhite,border:`1px solid ${txFilter===k?C.goldDim:C.navyBorder}`,borderRadius:8,cursor:"pointer",fontFamily:FONT_BODY,letterSpacing:"0.05em",transition:"all .18s" }}>{l}</button>
              ))}
              <span style={{ marginLeft:"auto",fontSize:11,color:C.slate,alignSelf:"center",fontFamily:FONT_MONO }}>Showing {displayTxs.length} records</span>
            </div>
            <Glass style={{ overflow:"hidden" }}>
              <div role="table" aria-label="Transaction ledger">
                {displayTxs.map((tx,i) => (
                  <div key={tx.id} role="row" className="row-hover" style={{ display:"flex",alignItems:"center",gap:12,padding:"12px 16px",borderBottom:i<displayTxs.length-1?`1px solid ${C.navyBorder}22`:undefined,background:tx.flagged?"rgba(217,64,64,.035)":undefined,transition:"background .15s" }}>
                    <div style={{ width:34,height:34,borderRadius:9,background:"rgba(201,168,76,.08)",border:`1px solid ${C.goldDim}28`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,flexShrink:0 }} aria-hidden="true">💳</div>
                    <div style={{ flex:1,minWidth:0 }}>
                      <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:3,flexWrap:"wrap" }}>
                        <span style={{ fontSize:13,fontWeight:500,color:C.white }}>{tx.description}</span>
                        {tx.flagged && <FlagChip reason={tx.flagReason} severity={tx.flagSeverity}/>}
                      </div>
                      <span style={{ fontSize:10,color:C.slate,fontFamily:FONT_MONO }}>{tx.date} · {tx.location} · {tx.category} · {tx.ref}</span>
                    </div>
                    <span style={{ fontSize:14,fontWeight:500,color:C.danger,fontFamily:FONT_MONO,flexShrink:0 }}>−${tx.amount.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </Glass>
          </div>
        )}

        {/* FRAUD ALERTS */}
        {tab==="fraud" && (
          <div style={{ display:"flex",flexDirection:"column",gap:18,animation:"fadeUp .4s ease" }}>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:14 }}>
              <MetricCard label="Total Flagged"     value={flagged.length} icon="🚨" accent={C.danger}/>
              <MetricCard label="Large Transfers"   value={flagged.filter(t=>t.flagReason==="Unusually large transfer").length} icon="💸" accent={C.amber}/>
              <MetricCard label="Cross-border"      value={flagged.filter(t=>t.flagReason==="Cross-border activity").length} icon="🌍" accent="#7F77DD"/>
            </div>
            <div role="note" style={{ background:`linear-gradient(135deg,rgba(217,64,64,.07),rgba(217,64,64,.03))`,border:`1px solid ${C.dangerBorder}44`,borderRadius:12,padding:"12px 16px",fontSize:12,color:"#ff9090",fontFamily:FONT_BODY }}>
              🛡 Detection engine flags transactions ≥ ${APP_CONFIG.LARGE_TX_THRESHOLD.toLocaleString()} or cross-border patterns per RBZ Statutory Instrument 2024/07. All actions are audit-logged.
            </div>
            {flagged.length===0 ? (
              <div style={{ textAlign:"center",padding:"52px 0",color:C.offWhite }} role="status">
                <div style={{ fontSize:40,marginBottom:12 }} aria-hidden="true">✅</div>
                <div style={{ fontSize:15,color:C.success }}>No flagged transactions detected for this account period.</div>
              </div>
            ) : (
              <div style={{ display:"flex",flexDirection:"column",gap:12 }}>
                {flagged.map(tx => (
                  <Glass key={tx.id} style={{ padding:"16px 18px",borderColor:"rgba(217,64,64,.22)" }}>
                    <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10,gap:12 }}>
                      <div>
                        <div style={{ display:"flex",gap:8,alignItems:"center",marginBottom:5,flexWrap:"wrap" }}>
                          <span style={{ fontSize:13,fontWeight:500,color:C.white }}>{tx.description}</span>
                          <FlagChip reason={tx.flagReason} severity={tx.flagSeverity}/>
                        </div>
                        <span style={{ fontSize:10,color:C.slate,fontFamily:FONT_MONO }}>{tx.date} · {tx.category} · {tx.location} · {tx.ref}</span>
                      </div>
                      <span style={{ fontSize:16,fontWeight:500,color:C.danger,fontFamily:FONT_MONO,flexShrink:0 }}>−${tx.amount.toLocaleString()}</span>
                    </div>
                    <PermGuard can={session && ROLES[session.user.role].canEscalate} fallback={<span style={{ fontSize:11,color:C.slate,fontFamily:FONT_MONO }}>🔒 Insufficient privilege to action this alert</span>}>
                      <div style={{ display:"flex",gap:8 }}>
                        <button style={{ fontSize:11,padding:"5px 12px",background:C.successDim,color:C.success,border:`1px solid ${C.successBorder}`,borderRadius:7,cursor:"pointer",fontFamily:FONT_BODY }} onClick={()=>logAction("FLAG_MARKED_SAFE",tx.id,"INFO")}>✓ Mark Safe</button>
                        <button style={{ fontSize:11,padding:"5px 12px",background:C.dangerDim,color:"#ff8080",border:`1px solid ${C.dangerBorder}`,borderRadius:7,cursor:"pointer",fontFamily:FONT_BODY }} onClick={()=>logAction("ESCALATED_TO_COMPLIANCE",tx.id,"CRITICAL")}>↑ Escalate to Compliance</button>
                      </div>
                    </PermGuard>
                  </Glass>
                ))}
              </div>
            )}
          </div>
        )}

        {tab==="loan" && <LoanCalculator userRole={session.user.role}/>}
        {tab==="ai"    && <AIInsights customer={customer} txs={txs} session={session} logAction={logAction}/>}
        {tab==="audit" && <AuditLogViewer entries={AuditLog.getLast(40)}/>}
      </main>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   LAYER 10 — ADD CUSTOMER MODAL
   Full validation, sanitisation, RBAC guard.
═══════════════════════════════════════════════════════════════ */
function AddCustomerModal({ onClose, onAdd, logAction }) {
  const [form, setForm] = useState({ name:"", account:"", balance:"", type:"Premium", role:"", branch:"Harare HQ", classification:"CONFIDENTIAL" });
  const [errors, setErrors] = useState({});
  const firstInput = useRef(null);
  useEffect(() => { firstInput.current?.focus(); }, []);

  const set = (k, v) => setForm(f=>({...f,[k]:Security.sanitise(v)}));

  const validate = () => {
    const e = {};
    if (!form.name.trim())                          e.name    = "Full name is required.";
    if (!Security.validateAccount(form.account))    e.account = "Format must be RBZ-XXXX-XXXX.";
    const bal = Security.sanitiseNumber(form.balance);
    if (bal === null || bal < 0)                    e.balance = "Enter a valid positive amount.";
    return e;
  };

  const submit = () => {
    const e = validate();
    if (Object.keys(e).length) { setErrors(e); return; }
    const customer = {
      id: Date.now(), name: form.name.trim(), account: form.account.trim(),
      balance: parseFloat(form.balance), type: form.type,
      role: form.role.trim(), branch: form.branch,
      risk: "LOW", classification: form.classification,
    };
    onAdd(customer);
    logAction("CUSTOMER_ADDED", `Account: ${customer.account}`, "INFO");
    onClose();
  };

  const inputStyle = (err) => ({
    width:"100%", background:"rgba(8,19,31,.85)",
    border:`1px solid ${err?C.dangerBorder:C.navyBorder}`,
    borderRadius:9, padding:"10px 13px", fontSize:13,
    color:C.white, fontFamily:FONT_BODY, outline:"none",
    boxSizing:"border-box", transition:"border .2s",
  });
  const labelStyle = { fontSize:10,color:C.offWhite,letterSpacing:"0.09em",textTransform:"uppercase",display:"block",marginBottom:5,fontFamily:FONT_BODY };
  const errStyle  = { fontSize:11,color:"#ff8080",marginTop:4,fontFamily:FONT_BODY };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="modal-title" style={{ position:"fixed",inset:0,zIndex:200,display:"flex",alignItems:"center",justifyContent:"center",animation:"fadeIn .2s ease" }}>
      <div onClick={onClose} style={{ position:"absolute",inset:0,background:"rgba(4,10,20,.88)",backdropFilter:"blur(12px)" }} aria-hidden="true"/>
      <Glass style={{ position:"relative",width:"100%",maxWidth:540,margin:"0 20px",padding:"30px",animation:"slideIn .3s ease",maxHeight:"90vh",overflowY:"auto" }}>
        <div style={{ position:"absolute",top:0,left:"12%",right:"12%",height:1,background:`linear-gradient(90deg,transparent,${C.gold},transparent)`,opacity:.45 }} aria-hidden="true"/>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:20 }}>
          <div>
            <h2 id="modal-title" style={{ margin:0,fontSize:20,fontFamily:FONT,color:C.white,fontWeight:400 }}>Register New Customer</h2>
            <p style={{ margin:"4px 0 0",fontSize:12,color:C.offWhite,fontFamily:FONT_BODY }}>All fields are validated and sanitised before submission.</p>
          </div>
          <button onClick={onClose} aria-label="Close dialog" style={{ background:"transparent",border:`1px solid ${C.navyBorder}`,color:C.offWhite,borderRadius:8,width:30,height:30,cursor:"pointer",fontSize:16,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>×</button>
        </div>
        <Divider gold/>
        <div style={{ display:"flex",flexDirection:"column",gap:13 }}>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}>
            <div>
              <label htmlFor="c-name" style={labelStyle}>Full Name *</label>
              <input ref={firstInput} id="c-name" style={inputStyle(errors.name)} value={form.name} onChange={e=>set("name",e.target.value)} placeholder="e.g. Tatenda Moyo" aria-required="true" aria-describedby={errors.name?"err-name":undefined}/>
              {errors.name && <p id="err-name" role="alert" style={errStyle}>⚠ {errors.name}</p>}
            </div>
            <div>
              <label htmlFor="c-acc" style={labelStyle}>Account Number *</label>
              <input id="c-acc" style={inputStyle(errors.account)} value={form.account} onChange={e=>set("account",e.target.value)} placeholder="RBZ-0000-0000" aria-required="true" aria-describedby={errors.account?"err-acc":undefined}/>
              {errors.account && <p id="err-acc" role="alert" style={errStyle}>⚠ {errors.account}</p>}
            </div>
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}>
            <div>
              <label htmlFor="c-bal" style={labelStyle}>Opening Balance (USD) *</label>
              <input id="c-bal" type="number" min="0" style={inputStyle(errors.balance)} value={form.balance} onChange={e=>set("balance",e.target.value)} placeholder="0.00" aria-required="true" aria-describedby={errors.balance?"err-bal":undefined}/>
              {errors.balance && <p id="err-bal" role="alert" style={errStyle}>⚠ {errors.balance}</p>}
            </div>
            <div>
              <label htmlFor="c-type" style={labelStyle}>Account Type</label>
              <select id="c-type" style={{ ...inputStyle(false),cursor:"pointer" }} value={form.type} onChange={e=>set("type",e.target.value)}>
                {["Premium","Corporate","Institutional","Sovereign"].map(t=><option key={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}>
            <div>
              <label htmlFor="c-role" style={labelStyle}>Role / Organisation</label>
              <input id="c-role" style={inputStyle(false)} value={form.role} onChange={e=>set("role",e.target.value)} placeholder="e.g. CEO, CBZ Holdings"/>
            </div>
            <div>
              <label htmlFor="c-branch" style={labelStyle}>Branch</label>
              <select id="c-branch" style={{ ...inputStyle(false),cursor:"pointer" }} value={form.branch} onChange={e=>set("branch",e.target.value)}>
                {["Harare HQ","Bulawayo","Gweru","Mutare","Victoria Falls","Masvingo","Chinhoyi"].map(b=><option key={b}>{b}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="c-class" style={labelStyle}>Data Classification</label>
            <select id="c-class" style={{ ...inputStyle(false),cursor:"pointer" }} value={form.classification} onChange={e=>set("classification",e.target.value)}>
              <option>CONFIDENTIAL</option>
              <option>RESTRICTED</option>
            </select>
          </div>
        </div>
        <Divider gold/>
        <div style={{ display:"flex",justifyContent:"flex-end",gap:10 }}>
          <button className="btn-ghost" onClick={onClose} style={{ padding:"9px 20px",background:"transparent",border:`1px solid ${C.navyBorder}`,color:C.offWhite,borderRadius:10,fontSize:13,cursor:"pointer",fontFamily:FONT_BODY }}>Cancel</button>
          <button className="btn-gold" onClick={submit} style={{ padding:"9px 22px",background:`linear-gradient(135deg,${C.gold},${C.goldDim})`,color:C.navy,border:"none",borderRadius:10,fontSize:13,fontWeight:500,cursor:"pointer",fontFamily:FONT_BODY,letterSpacing:"0.05em" }}>Register Customer →</button>
        </div>
      </Glass>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   LAYER 11 — HOME PAGE (Glassmorphism search)
═══════════════════════════════════════════════════════════════ */
function HomePage({ customers, session, onSelect, onLogout, onAddCustomer, logAction }) {
  const [query, setQuery]  = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const can = (p) => ROLES[session.user.role]?.[p];
  const filtered = useMemo(() =>
    query.trim()
      ? customers.filter(c =>
          c.name.toLowerCase().includes(query.toLowerCase()) ||
          c.account.toLowerCase().includes(query.toLowerCase()) ||
          c.role.toLowerCase().includes(query.toLowerCase()))
      : [], [query, customers]);
  const open = filtered.length > 0;
  const now = new Date();

  return (
    <div style={{ minHeight:"100vh",background:C.navy,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",fontFamily:FONT_BODY,position:"relative",overflow:"hidden" }}>
      <GlowBg/>
      <ClassificationBanner level="RESTRICTED"/>

      {/* Top bar */}
      <header style={{ position:"fixed",top:21,left:0,right:0,zIndex:50,display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 32px",background:"rgba(8,19,31,.76)",backdropFilter:"blur(18px)",borderBottom:`1px solid ${C.navyBorder}`,height:54 }}>
        <div style={{ display:"flex",alignItems:"center",gap:12 }}>
          <div style={{ width:30,height:30,borderRadius:8,background:`linear-gradient(135deg,${C.gold},${C.goldDim})`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13 }} aria-hidden="true">🏦</div>
          <div>
            <div style={{ fontSize:12,fontFamily:FONT,color:C.white,letterSpacing:"0.05em" }}>Reserve Bank of Zimbabwe</div>
            <div style={{ fontSize:9,color:C.offWhite,letterSpacing:"0.1em",fontFamily:FONT_MONO }}>CUSTOMER INTELLIGENCE PLATFORM v{APP_CONFIG.VERSION}</div>
          </div>
        </div>
        <div style={{ display:"flex",alignItems:"center",gap:14 }}>
          <div style={{ textAlign:"right" }}>
            <div style={{ fontSize:10,color:C.gold,fontFamily:FONT_MONO,letterSpacing:"0.06em" }}>{session.user.name}</div>
            <div style={{ fontSize:9,color:C.slate,fontFamily:FONT_BODY }}>{ROLES[session.user.role].label} · {session.user.badge}</div>
          </div>
          <div style={{ width:1,height:24,background:C.navyBorder }} aria-hidden="true"/>
          <span style={{ fontSize:10,color:C.slate,fontFamily:FONT_MONO }}>{now.toLocaleDateString("en-ZW",{day:"2-digit",month:"short",year:"numeric"})}</span>
          <button className="btn-ghost" onClick={onLogout} style={{ fontSize:11,padding:"6px 14px",background:"transparent",border:`1px solid ${C.navyBorder}`,color:C.offWhite,borderRadius:8,cursor:"pointer",fontFamily:FONT_BODY,letterSpacing:"0.05em",display:"flex",alignItems:"center",gap:6 }} aria-label="Sign out">
            ⎋ Sign Out
          </button>
        </div>
      </header>

      {/* Hero */}
      <div style={{ display:"flex",flexDirection:"column",alignItems:"center",gap:0,zIndex:10,width:"100%",maxWidth:640,padding:"0 24px",animation:"fadeUp .65s ease",marginTop:54 }}>
        <div style={{ marginBottom:34,textAlign:"center" }}>
          <div style={{ fontSize:10,color:C.gold,letterSpacing:"0.22em",textTransform:"uppercase",marginBottom:10,fontFamily:FONT_MONO }}>Reserve Bank of Zimbabwe · Secure Portal</div>
          <h1 style={{ fontSize:40,fontFamily:FONT,color:C.white,margin:0,lineHeight:1.2,fontWeight:400 }}>Customer Intelligence</h1>
          <p style={{ fontSize:13,color:C.offWhite,marginTop:10,lineHeight:1.7,fontFamily:FONT_BODY }}>Search for a registered customer to view their<br/>full financial analytics and intelligence report.</p>
        </div>

        {/* GLASSMORPHISM SEARCH */}
        <div style={{ width:"100%",position:"relative" }}>
          <div style={{ background:"rgba(13,30,48,0.72)",backdropFilter:"blur(32px) saturate(1.9)",border:`1.5px solid ${open?C.gold:C.glassBorder}`,borderRadius:open?22:999,boxShadow:`0 8px 64px rgba(0,0,0,.55), inset 0 1px 0 rgba(201,168,76,${open?.2:.1})`,transition:"border .3s,border-radius .3s,box-shadow .3s",overflow:"hidden" }}>
            {/* Search input row */}
            <div style={{ display:"flex",alignItems:"center",padding:"4px 6px 4px 20px",gap:8 }}>
              <span aria-hidden="true" style={{ fontSize:15,opacity:.45 }}>🔍</span>
              <input
                value={query}
                onChange={e=>setQuery(Security.sanitise(e.target.value))}
                placeholder="Search by name, account, or role…"
                aria-label="Search customers"
                aria-autocomplete="list"
                aria-controls="search-results"
                aria-expanded={open}
                role="combobox"
                style={{ flex:1,background:"none",border:"none",outline:"none",fontSize:15,color:C.white,fontFamily:FONT_BODY,padding:"13px 0",caretColor:C.gold }}
              />
              {/* Add customer CTA */}
              <PermGuard can={can("canAdd")}>
                <button
                  onClick={()=>{setShowAdd(true);logAction("ADD_CUSTOMER_MODAL_OPENED","",  "INFO");}}
                  title="Register new customer"
                  aria-label="Register new customer"
                  style={{ width:42,height:42,borderRadius:999,background:`linear-gradient(135deg,${C.gold},${C.goldDim})`,border:"none",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,flexShrink:0,boxShadow:`0 2px 18px ${C.gold}40`,transition:"transform .15s,box-shadow .15s",fontFamily:FONT_BODY,color:C.navy,fontWeight:700 }}
                  onMouseOver={e=>{e.currentTarget.style.transform="scale(1.1)";e.currentTarget.style.boxShadow=`0 4px 28px ${C.gold}66`;}}
                  onMouseOut={e=>{e.currentTarget.style.transform="scale(1)";e.currentTarget.style.boxShadow=`0 2px 18px ${C.gold}40`;}}
                >＋</button>
              </PermGuard>
            </div>

            {/* Results dropdown */}
            {open && (
              <ul id="search-results" role="listbox" aria-label="Customer search results" style={{ listStyle:"none",margin:0,padding:0,borderTop:`1px solid ${C.navyBorder}` }}>
                {filtered.map((c,i) => (
                  <li key={c.id} role="option" aria-selected="false">
                    <div
                      onClick={()=>{onSelect(c);logAction("CUSTOMER_VIEWED",`Account: ${c.account}`,"INFO");}}
                      className="row-hover"
                      style={{ display:"flex",alignItems:"center",gap:14,padding:"13px 20px",cursor:"pointer",borderBottom:i<filtered.length-1?`1px solid ${C.navyBorder}22`:undefined,transition:"background .15s" }}
                      tabIndex={0}
                      onKeyDown={e=>e.key==="Enter"&&onSelect(c)}
                    >
                      <div style={{ width:38,height:38,borderRadius:"50%",background:`linear-gradient(135deg,${C.goldDim}55,${C.gold}33)`,border:`1px solid ${C.goldDim}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:500,color:C.gold,flexShrink:0 }} aria-hidden="true">
                        {c.name.split(" ").map(n=>n[0]).join("")}
                      </div>
                      <div style={{ flex:1,minWidth:0 }}>
                        <div style={{ fontSize:14,fontWeight:500,color:C.white,marginBottom:3 }}>{c.name}</div>
                        <div style={{ fontSize:10,color:C.slate,fontFamily:FONT_MONO }}>{Security.maskAccount(c.account)} · {c.role||c.branch}</div>
                      </div>
                      <div style={{ display:"flex",flexDirection:"column",alignItems:"flex-end",gap:5 }}>
                        <Badge type={c.type}/>
                        <RiskBadge level={c.risk}/>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!open && (
            <p style={{ textAlign:"center",marginTop:14,fontSize:10,color:C.slate,letterSpacing:"0.07em",fontFamily:FONT_MONO }}>
              {customers.length} registered accounts · Auto-logout in {APP_CONFIG.SESSION_TIMEOUT_MS/60000} min of inactivity
              {!can("canAdd") && " · Add customer requires ADMIN role"}
            </p>
          )}
        </div>
      </div>

      {showAdd && <AddCustomerModal onClose={()=>setShowAdd(false)} onAdd={onAddCustomer} logAction={logAction}/>}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   LAYER 12 — LOGIN PAGE
   Brute-force protection, lockout, MFA, password policy.
═══════════════════════════════════════════════════════════════ */
function LoginPage({ onLogin }) {
  const [step, setStep]   = useState("creds");  // creds | mfa
  const [user, setUser]   = useState("");
  const [pass, setPass]   = useState("");
  const [mfa, setMfa]     = useState("");
  const [err, setErr]     = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingUser, setPendingUser] = useState(null);
  const { attempts, isLocked, remaining, recordFail, reset, attemptsLeft } = useLockout();
  const passRef = useRef(null);
  const mfaRef  = useRef(null);

  const submitCreds = () => {
    if (isLocked) return;
    setErr("");
    const u = Security.sanitise(user);
    const p = Security.sanitise(pass);
    if (!u || !p) { setErr("Both fields are required."); return; }
    const found = CREDENTIAL_STORE.find(c => c.username === u && c.password === p);
    if (!found) { recordFail(); setErr(`Invalid credentials. ${attemptsLeft - 1} attempt(s) remaining before lockout.`); return; }
    reset();
    setPendingUser(found);
    setLoading(true);
    setTimeout(() => { setLoading(false); setStep("mfa"); setTimeout(()=>mfaRef.current?.focus(),100); }, 700);
  };

  const submitMfa = () => {
    if (mfa.trim() !== APP_CONFIG.MFA_CODE) {
      setErr("Invalid verification code. Please try again.");
      recordFail();
      return;
    }
    setLoading(true);
    setTimeout(() => {
      const token = Security.generateToken();
      onLogin(pendingUser, token);
    }, 600);
  };

  const inputStyle = (hasErr) => ({
    width:"100%",background:"rgba(8,19,31,.85)",border:`1px solid ${hasErr?C.dangerBorder:C.navyBorder}`,
    borderRadius:10,padding:"13px 15px",fontSize:14,color:C.white,fontFamily:FONT_BODY,
    outline:"none",boxSizing:"border-box",letterSpacing:"0.02em",transition:"border .2s",
  });

  return (
    <div style={{ minHeight:"100vh",background:C.navy,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:FONT_BODY,position:"relative",overflow:"hidden" }}>
      <GlowBg/>
      <div style={{ zIndex:10,width:"100%",maxWidth:420,margin:"0 20px",animation:"fadeUp .65s ease" }}>
        {/* Logo */}
        <div style={{ textAlign:"center",marginBottom:32 }}>
          <div style={{ width:58,height:58,borderRadius:16,background:`linear-gradient(135deg,${C.gold},${C.goldDim})`,margin:"0 auto 14px",display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,boxShadow:`0 8px 36px ${C.gold}30` }} aria-hidden="true">🏦</div>
          <div style={{ fontSize:10,color:C.gold,letterSpacing:"0.22em",textTransform:"uppercase",marginBottom:6,fontFamily:FONT_MONO }}>Reserve Bank of Zimbabwe</div>
          <h1 style={{ fontSize:28,fontFamily:FONT,color:C.white,margin:0,fontWeight:400 }}>Secure Portal</h1>
          <p style={{ fontSize:12,color:C.offWhite,marginTop:5,fontFamily:FONT_BODY }}>Authorised personnel only. All access is monitored and logged.</p>
        </div>

        {isLocked ? (
          <Glass style={{ padding:"28px",textAlign:"center" }}>
            <div style={{ fontSize:32,marginBottom:12 }} aria-hidden="true">🔒</div>
            <div style={{ fontSize:16,color:C.danger,fontFamily:FONT,marginBottom:8 }}>Account Temporarily Locked</div>
            <div style={{ fontSize:13,color:C.offWhite,lineHeight:1.7 }}>
              Too many failed attempts detected. Access will be restored in approximately <b style={{ color:"#ffaa40" }}>{remaining} minute(s)</b>.<br/>
              This event has been logged and reported.
            </div>
          </Glass>
        ) : (
          <Glass style={{ padding:"30px" }}>
            <div style={{ position:"absolute",top:0,left:"15%",right:"15%",height:1,background:`linear-gradient(90deg,transparent,${C.gold},transparent)`,opacity:.4 }} aria-hidden="true"/>

            {step==="creds" && (
              <div style={{ display:"flex",flexDirection:"column",gap:15 }}>
                <div style={{ fontSize:11,color:C.gold,letterSpacing:"0.1em",textTransform:"uppercase",marginBottom:4,fontFamily:FONT_MONO }}>Step 1 of 2 — Credentials</div>
                <div>
                  <label htmlFor="l-user" style={{ fontSize:10,color:C.offWhite,letterSpacing:"0.09em",textTransform:"uppercase",display:"block",marginBottom:6 }}>Username</label>
                  <input id="l-user" autoComplete="username" style={inputStyle(!!err)} value={user} onChange={e=>{setUser(e.target.value);setErr("");}} placeholder="Enter username"
                    onFocus={e=>e.target.style.borderColor=C.goldDim} onBlur={e=>e.target.style.borderColor=C.navyBorder}
                    onKeyDown={e=>e.key==="Enter"&&passRef.current?.focus()}/>
                </div>
                <div>
                  <label htmlFor="l-pass" style={{ fontSize:10,color:C.offWhite,letterSpacing:"0.09em",textTransform:"uppercase",display:"block",marginBottom:6 }}>Password</label>
                  <input id="l-pass" ref={passRef} type="password" autoComplete="current-password" style={inputStyle(!!err)} value={pass} onChange={e=>{setPass(e.target.value);setErr("");}} placeholder="Enter password"
                    onFocus={e=>e.target.style.borderColor=C.goldDim} onBlur={e=>e.target.style.borderColor=C.navyBorder}
                    onKeyDown={e=>e.key==="Enter"&&submitCreds()}/>
                </div>
                {err && <div role="alert" style={{ fontSize:12,color:"#ff8080",background:C.dangerDim,border:`1px solid ${C.dangerBorder}`,borderRadius:8,padding:"9px 12px",fontFamily:FONT_BODY }}>⚠ {err}</div>}
                {attempts>0 && !err && <div style={{ fontSize:11,color:"#ffaa40",fontFamily:FONT_MONO }}>⚠ {attemptsLeft} attempt(s) remaining before lockout</div>}
                <button className="btn-gold" onClick={submitCreds} disabled={loading} style={{ marginTop:4,padding:"13px",background:loading?`rgba(201,168,76,.18)`:`linear-gradient(135deg,${C.gold},${C.goldDim})`,color:loading?C.gold:C.navy,border:`1px solid ${C.gold}`,borderRadius:10,fontSize:14,fontWeight:500,cursor:loading?"wait":"pointer",fontFamily:FONT_BODY,letterSpacing:"0.06em" }}>
                  {loading?"Verifying…":"Continue →"}
                </button>
              </div>
            )}

            {step==="mfa" && (
              <div style={{ display:"flex",flexDirection:"column",gap:15 }}>
                <div style={{ fontSize:11,color:C.gold,letterSpacing:"0.1em",textTransform:"uppercase",marginBottom:4,fontFamily:FONT_MONO }}>Step 2 of 2 — MFA Verification</div>
                <div style={{ fontSize:13,color:C.offWhite,lineHeight:1.65 }}>
                  Enter the 6-digit verification code from your authenticator app, or use the demo code below.
                </div>
                <div>
                  <label htmlFor="l-mfa" style={{ fontSize:10,color:C.offWhite,letterSpacing:"0.09em",textTransform:"uppercase",display:"block",marginBottom:6 }}>Verification Code</label>
                  <input id="l-mfa" ref={mfaRef} type="text" inputMode="numeric" pattern="[0-9]*" maxLength={6} style={{ ...inputStyle(!!err),fontFamily:FONT_MONO,fontSize:20,letterSpacing:"0.3em",textAlign:"center" }}
                    value={mfa} onChange={e=>{setMfa(e.target.value.replace(/\D/g,"").slice(0,6));setErr("");}}
                    onKeyDown={e=>e.key==="Enter"&&submitMfa()}
                    placeholder="000000"/>
                </div>
                {err && <div role="alert" style={{ fontSize:12,color:"#ff8080",background:C.dangerDim,border:`1px solid ${C.dangerBorder}`,borderRadius:8,padding:"9px 12px" }}>⚠ {err}</div>}
                <button className="btn-gold" onClick={submitMfa} disabled={loading} style={{ padding:"13px",background:loading?`rgba(201,168,76,.18)`:`linear-gradient(135deg,${C.gold},${C.goldDim})`,color:loading?C.gold:C.navy,border:`1px solid ${C.gold}`,borderRadius:10,fontSize:14,fontWeight:500,cursor:loading?"wait":"pointer",fontFamily:FONT_BODY,letterSpacing:"0.06em" }}>
                  {loading?"Authenticating…":"Sign In →"}
                </button>
                <button onClick={()=>{setStep("creds");setMfa("");setErr("");}} style={{ background:"none",border:"none",color:C.slate,fontSize:12,cursor:"pointer",fontFamily:FONT_BODY,textDecoration:"underline",textAlign:"center",padding:0 }}>← Back to credentials</button>
              </div>
            )}

            <Divider/>
            <div style={{ background:"rgba(8,19,31,.7)",border:`1px solid ${C.navyBorder}`,borderRadius:9,padding:"12px 14px",fontSize:11,color:C.slate,lineHeight:1.75,fontFamily:FONT_MONO }}>
              <b style={{ color:C.offWhite }}>Demo Credentials</b><br/>
              admin / RBZ2024! · analyst / Analyst99 · viewer / View2024<br/>
              <b style={{ color:C.offWhite }}>MFA Code:</b> {APP_CONFIG.MFA_CODE}
            </div>
          </Glass>
        )}
        <p style={{ textAlign:"center",marginTop:18,fontSize:9,color:C.navyBorderLight,letterSpacing:"0.1em",fontFamily:FONT_MONO }}>
          RBZ · CONFIDENTIAL · UNAUTHORISED ACCESS IS A CRIMINAL OFFENCE UNDER CIPA 2002
        </p>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   LAYER 13 — ROOT (App Shell / State Orchestrator)
═══════════════════════════════════════════════════════════════ */
export default function App() {
  const { session, login, logout, can } = useSession();
  const [screen, setScreen]   = useState("login");
  const [customers, setCustomers] = useState(SEED_CUSTOMERS);
  const [txData, setTxData] = useState(() => {
    const d = {};
    SEED_CUSTOMERS.forEach(c => { d[c.id] = generateTransactions(c.id); });
    return d;
  });
  const [selected, setSelected] = useState(null);

  // Redirect to login if session ends
  useEffect(() => {
    if (!session && screen !== "login") setScreen("login");
  }, [session, screen]);

  const logAction = useCallback((action, detail = "", severity = "INFO") => {
    AuditLog.record(action, detail, severity, session?.user?.username || "SYSTEM");
  }, [session]);

  const handleLogin = (user, token) => {
    login(user, token);
    setScreen("home");
    AuditLog.record("LOGIN_SUCCESS", `User: ${user.username}, Role: ${user.role}`, "INFO", user.username);
  };

  const handleLogout = () => {
    logAction("LOGOUT_REQUESTED", "", "INFO");
    logout("USER_LOGOUT");
    setScreen("login");
    setSelected(null);
  };

  const handleSelect = (c) => {
    setSelected(c);
    setScreen("detail");
  };

  const handleAddCustomer = (c) => {
    setCustomers(prev => [...prev, c]);
    setTxData(prev => ({ ...prev, [c.id]: generateTransactions(c.id) }));
  };

  const sharedProps = { session, logAction };

  if (screen==="login")  return <LoginPage onLogin={handleLogin}/>;
  if (!session)          return <LoginPage onLogin={handleLogin}/>;
  if (screen==="home")   return <HomePage customers={customers} onSelect={handleSelect} onLogout={handleLogout} onAddCustomer={handleAddCustomer} {...sharedProps}/>;
  if (screen==="detail" && selected) return <CustomerDetail customer={selected} txs={txData[selected.id]||[]} onBack={()=>setScreen("home")} {...sharedProps}/>;
  return null;
}
