import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import "./FinancialAnalytics.css";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const money = value => value == null ? "Unavailable" : currency.format(value / 100);
const palette = ["#08786d", "#6572bc", "#c38a36", "#397fa6", "#a35a7b", "#658342", "#77838a"];
const categories = ["Food & dining", "Transport", "Bills & utilities", "Health", "Subscriptions", "Shopping",
  "Transfer", "Refund / reversal", "Income-like credit", "Unknown credit", "Unknown debit"];
const histLabels = ["Under 500", "500–1k", "1k–5k", "5k–10k", "10k+"];
const api = "/local-rekha-api";
const profileEnabled = import.meta.env.VITE_REKHA_V2_FINANCIAL_PROFILE === "true";

async function request(path, body, token) {
  const response = await fetch(api + path, { method: "POST", cache: "no-store", headers: {
    "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {})
  }, body: JSON.stringify(body) });
  if (!response.ok) {
    const problem = new Error(response.status === 401 ? "Sign in again with your local REKHA account." :
      "Local analytics is unavailable. Check the local backend and its feature flag.");
    problem.status = response.status;
    throw problem;
  }
  return response.json();
}

const moneyAxis = [<CartesianGrid key="grid" strokeDasharray="3 3" stroke="#dce8ea" />,
  <XAxis key="x" dataKey="period" tick={{ fontSize: 11 }} />,
  <YAxis key="y" width={60} tick={{ fontSize: 11 }} tickFormatter={v => (v / 100).toLocaleString("en-IN", { notation: "compact" })} />,
  <Tooltip key="tip" formatter={value => money(value)} />];
const basicAxis = [<CartesianGrid key="grid" strokeDasharray="3 3" stroke="#dce8ea" />,
  <XAxis key="x" dataKey="period" tick={{ fontSize: 11 }} />,
  <YAxis key="y" width={48} tick={{ fontSize: 11 }} />, <Tooltip key="tip" />];
function Chart({ children }) { return <div className="fa-chart"><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>; }
function PieView({ values, field }) { return <Chart><PieChart><Pie data={values} nameKey="name" dataKey={field} innerRadius="50%" outerRadius="78%" paddingAngle={2}>
  {values.map((x, i) => <Cell key={x.name} fill={palette[i % palette.length]} />)}</Pie><Tooltip /><Legend /></PieChart></Chart>; }

export default function FinancialAnalytics({ rows, onCategoryChange }) {
  const [token, setToken] = useState(() => localStorage.getItem("rekha_token") || "");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [data, setData] = useState(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [category, setCategory] = useState("");
  const [frequency, setFrequency] = useState("daily");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(0);
  const [applied, setApplied] = useState({});
  const [profile, setProfile] = useState(null);
  const [deletePending, setDeletePending] = useState(false);
  const source = useMemo(() => new Map(rows.map(row => [row.transaction_id, row])), [rows]);
  const history = useMemo(() => (data?.history || []).filter(item => {
    const haystack = [item.recipient, item.channel, item.category, item.date, source.get(item.id)?.narration].join(" ").toLowerCase();
    return haystack.includes(search.trim().toLowerCase());
  }), [data, search, source]);

  useEffect(() => {
    if (!profileEnabled || !token) return;
    let active = true;
    fetch(api + "/financial-profile", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then(async response => {
        if (response.status === 404) return null;
        if (!response.ok) {
          const problem = new Error(response.status === 401 ? "Sign in again with your local REKHA account." : "Saved profile is unavailable.");
          problem.status = response.status;
          throw problem;
        }
        return response.json();
      })
      .then(saved => { if (active && saved) { setProfile(saved); setData(saved.summary); } })
      .catch(problem => {
        if (!active) return;
        if (problem.status === 401) {
          localStorage.removeItem("rekha_token");
          setToken("");
          setProfile(null);
          setData(null);
          setError("Your REKHA sign-in expired. Sign in again to load saved financial insights.");
        } else setError(problem.message || "Could not load the saved profile.");
      });
    return () => { active = false; };
  }, [token]);

  async function run(action) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); } catch (problem) {
      if (problem.status === 401) {
        localStorage.removeItem("rekha_token");
        setToken("");
        setProfile(null);
        setData(null);
        setError("Your REKHA sign-in expired. Sign in again to continue.");
      } else setError(problem.message || "Could not complete that action.");
    }
    finally { setBusy(false); }
  }
  async function login(event) {
    event.preventDefault();
    await run(async () => {
      const result = await request("/auth/login", { username, password });
      if (!result.access_token || !["payer", "admin"].includes(result.role)) throw new Error("Use a REKHA payer account.");
      localStorage.setItem("rekha_token", result.access_token);
      setToken(result.access_token); setPassword(""); setNotice("Signed in to the local REKHA account.");
    });
  }
  async function analyze(event) {
    event.preventDefault();
    if (!consent || !token) return;
    if (from && to && from > to) { setError("Start date must be on or before end date."); return; }
    await run(async () => {
      const payloadRows = rows.map(row => ({ transaction_id: row.transaction_id, date: row.date,
        direction: row.direction, amount_minor: row.amount_minor, recipient: row.recipient || "",
        narration: row.narration || "", channel: row.channel || "", balance_minor: row.balance_minor ?? null,
        occurred_at: row.occurred_at || null, category_override: row.category_override || null }));
      const result = await request("/financial-analytics/calculate", { rows: payloadRows,
        start: from || null, end: to || null, category: category || null }, token);
      setData(result); setApplied({ from, to, category }); setPage(0);
    });
  }
  async function download() {
    await run(async () => {
      const { createReport } = await import("../financial-analytics/report");
      const report = await createReport(data, applied);
      report.save("rekha-financial-analysis.pdf");
    });
  }
  async function saveProfile() {
    if (!consent || !token) return;
    await run(async () => {
      const profileRows = rows.map(row => ({ transaction_id: row.transaction_id, date: row.date,
        direction: row.direction, amount_minor: row.amount_minor, recipient: row.recipient || "",
        narration: row.narration || "", channel: row.channel || "", balance_minor: row.balance_minor ?? null,
        occurred_at: row.occurred_at || null, category_override: row.category_override || null }));
      const result = await request(profile ? "/financial-profile/refresh" : "/financial-profile/generate", { rows: profileRows }, token);
      setProfile(result); setNotice(`Saved financial profile version ${result.version}.`);
    });
  }
  async function deleteProfile() {
    await run(async () => {
      const response = await fetch(api + "/financial-profile", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Could not delete the saved profile.");
      setProfile(null); setDeletePending(false); setNotice("Saved financial profile versions deleted.");
    });
  }
  async function correct(id, value) {
    if (!onCategoryChange) return;
    await run(async () => {
      await onCategoryChange(id, value || null);
      setData(null);
      setNotice("Saved in your encrypted vault. Run analysis again to refresh the charts.");
    });
  }

  return <section className="fa-dashboard" aria-labelledby="fa-title">
    <div className="fa-heading"><div><p className="fa-eyebrow">PERSONAL FINANCIAL ANALYTICS</p>
      <h2 id="fa-title">My Financial Profile</h2><p className="fa-muted">{rows.length} confirmed transactions · local statement vault</p></div>
      {data && <button type="button" className="fa-download" disabled={busy} onClick={download}>Download PDF report</button>}</div>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {!token ? <form className="fa-login" onSubmit={login}><p>Sign in to the local REKHA account. Do not enter bank credentials.</p>
      <label>REKHA username<input required autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} /></label>
      <label>REKHA password<input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      <button disabled={busy}>Sign in locally</button></form> : <form className="fa-filters" onSubmit={analyze}>
      <label>From<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
      <label>To<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
      <label>Category<select value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>
        {categories.map(item => <option key={item}>{item}</option>)}</select></label>
      <label className="fa-consent"><input type="checkbox" checked={consent} onChange={e => { setConsent(e.target.checked); if (!e.target.checked) setData(null); }} />
        Process these confirmed rows on the local REKHA backend</label>
      <button disabled={busy || !consent}>Apply filters and analyze</button>
      <button type="button" className="fa-secondary" disabled={busy} onClick={() => {
        localStorage.removeItem("rekha_token"); setToken(""); setProfile(null); setData(null); setError("");
      }}>Sign out / switch REKHA account</button></form>}
    {data && <>
      <div className="fa-kpis">{[["Credits", money(data.credit)], ["Debits", money(data.debit)], ["Net cash flow", money(data.net)], ["Transactions", data.count]]
        .map(([name, value]) => <div key={name}><span>{name}</span><strong>{value}</strong></div>)}</div>
      {profileEnabled && profile && <section className="fa-profile-status"><strong>Saved profile · v{profile.version}</strong>
        <span>Last updated {new Date(profile.generated_at).toLocaleString()}</span>
        <span>{profile.coverage.transaction_count} transactions · {profile.coverage.start_date || "No dates"} to {profile.coverage.end_date || "No dates"}</span>
        <span>Coverage {profile.reliability.level} · {profile.coverage.optional_field_completeness_percent ?? "Unavailable"}% optional fields available</span>
        {deletePending ? <div className="fa-page"><button type="button" disabled={busy} onClick={deleteProfile}>Confirm profile deletion</button>
          <button type="button" disabled={busy} onClick={() => setDeletePending(false)}>Cancel</button></div> :
          <button type="button" className="fa-secondary" disabled={busy} onClick={() => setDeletePending(true)}>Delete saved profile</button>}
      </section>}
      {profileEnabled && <div className="fa-profile-actions"><button type="button" disabled={!consent || busy} onClick={saveProfile}>
        {profile ? "Refresh saved profile" : "Generate and save profile"}</button>
        <p className="fa-muted">The saved version contains aggregate and recipient summaries. Transaction rows remain in the browser vault.</p></div>}
      <p className="fa-muted">Transfers and refunds are identified where descriptions allow. Other credits and debits remain unknown.</p>
      <div className="fa-grid">
        <article className="fa-card"><h3>Monthly cash flow</h3><Chart><BarChart data={data.monthly}>{moneyAxis}<Legend />
          <Bar dataKey="credit" name="Credits" fill={palette[0]} /><Bar dataKey="debit" name="Debits" fill={palette[1]} /></BarChart></Chart></article>
        <article className="fa-card"><h3>Account balance history</h3>{data.balances.length ? <Chart><LineChart data={data.balances.map(x => ({...x, period:x.month}))}>
          {moneyAxis}<Line dataKey="balance" name="Balance" stroke={palette[0]} dot={false} /></LineChart></Chart> : <p>No imported balance values.</p>}</article>
        <article className="fa-card"><h3>Debit categories</h3>{data.categories.length ? <PieView values={data.categories} field="amount" /> : <p>No debit activity.</p>}</article>
        <article className="fa-card"><h3>Payment amount histogram</h3><Chart><BarChart data={data.histogram.map((count, i) => ({period:histLabels[i], count}))}>
          {basicAxis}<Bar dataKey="count" name="Transactions" fill={palette[2]} /></BarChart></Chart></article>
        <article className="fa-card"><h3>Average expenditure by active period</h3><dl className="fa-stats">
          <div><dt>Per day with debit activity</dt><dd>{money(data.expenditure_averages.daily_active_period_mean_minor)}</dd></div>
          <div><dt>Per week with debit activity</dt><dd>{money(data.expenditure_averages.weekly_active_period_mean_minor)}</dd></div>
          <div><dt>Active debit days</dt><dd>{data.expenditure_averages.active_days}</dd></div>
          <div><dt>Active debit weeks</dt><dd>{data.expenditure_averages.active_weeks}</dd></div>
        </dl><p className="fa-muted">Averages include periods with one or more debit transactions.</p></article>
        <article className="fa-card fa-wide"><h3>Month-wise spending category comparison</h3>
          {data.categories_by_month?.some(item => item.categories.length) ? <Chart><BarChart data={data.categories_by_month.map(item => ({period:item.month,
            ...Object.fromEntries(item.categories.map(entry => [entry.name,entry.amount]))}))}>{moneyAxis}<Legend />
            {[...new Set(data.categories_by_month.flatMap(item => item.categories.map(entry => entry.name)))].map((name,i)=><Bar key={name} dataKey={name} stackId="category" fill={palette[i%palette.length]} />)}
          </BarChart></Chart> : <p>No monthly debit category values.</p>}</article>
        <article className="fa-card"><h3>Frequent recipients</h3>{data.recipients.length ? <Chart><BarChart data={data.recipients.slice(0,10).map((x,i) => ({period:x.name || `Recipient ${i+1}`,count:x.count}))}>
          {basicAxis}<Bar dataKey="count" name="Payments" fill={palette[1]} /></BarChart></Chart> : <p>No named debit recipients.</p>}
          {data.recipients.length > 0 && <div className="fa-table"><table><thead><tr><th>Recipient</th><th>Payments</th><th>Mean</th><th>Median</th></tr></thead><tbody>
            {data.recipients.slice(0,10).map((item,i)=><tr key={item.recipient_ref || item.name || i}><td>{item.name || `Recipient ${i+1} · label hidden in saved profile`}</td><td>{item.count}</td><td>{money(item.mean_amount_minor)}</td><td>{money(item.median_amount_minor)}</td></tr>)}
          </tbody></table></div>}
          <details><summary>Possible recurring payments</summary><ul>{data.recipients.filter(x => x.possible_recurring).map((x,i) => <li key={x.recipient_ref || x.name || i}>{x.name || `Recipient ${i+1} · label hidden in saved profile`} · {x.months} months</li>)}</ul>
            {!data.recipients.some(x => x.possible_recurring) && <p>No recurring pattern found.</p>}</details></article>
        <article className="fa-card"><div className="fa-card-head"><h3>Transaction frequency</h3><select aria-label="Frequency period" value={frequency} onChange={e => setFrequency(e.target.value)}>
          <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></div>
          <Chart><BarChart data={data.frequency[frequency]}>{basicAxis}<Bar dataKey="count" name="Transactions" fill={palette[0]} /></BarChart></Chart></article>
        <article className="fa-card"><h3>Payment channels</h3>{data.channels.length ? <><PieView values={data.channels} field="count" />
          <div className="fa-table"><table><thead><tr><th>Channel</th><th>Count</th><th>Mean amount</th><th>Median amount</th></tr></thead><tbody>
            {data.channels.map(item=><tr key={item.name}><td>{item.name}</td><td>{item.count}</td><td>{money(item.mean_amount_minor)}</td><td>{money(item.median_amount_minor)}</td></tr>)}
          </tbody></table></div></> : <p>No channel data.</p>}</article>
        <article className="fa-card"><h3>Amount statistics</h3><dl className="fa-stats">{Object.entries(data.amount_stats).map(([key,value]) => <div key={key}><dt>{key}</dt><dd>{money(value)}</dd></div>)}
          {Object.entries(data.amount_percentiles).map(([key,value]) => <div key={key}><dt>All payment {key.toUpperCase()}</dt><dd>{money(value)}</dd></div>)}
          {Object.entries(data.outgoing_percentiles).map(([key,value]) => <div key={key}><dt>Outgoing {key.toUpperCase()}</dt><dd>{money(value)}</dd></div>)}</dl>
          <p className="fa-muted">Mean is the arithmetic average. Median (P50) is the middle amount. P25, P75, P90, P95 and P99 show the amount at each percentile.</p></article>
        <article className="fa-card"><h3>Data completeness</h3><dl className="fa-stats">{Object.entries(data.quality).map(([key,value]) => <div key={key}><dt>{key.replaceAll("_"," ")}</dt><dd>{value}</dd></div>)}</dl></article>
        {data.heatmap.length >= 10 && <article className="fa-card fa-wide"><h3>Activity heatmap · IST</h3><div className="fa-heat">
          {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map((day,weekday) => <div key={day}><span>{day}</span>{Array.from({length:24},(_,hour) => {
            const count=data.heatmap.find(x=>x.weekday===weekday&&x.hour===hour)?.count||0, max=Math.max(...data.heatmap.map(x=>x.count));
            return <i key={hour} title={`${day} ${hour}:00 · ${count}`} style={{opacity:count ? 0.25+0.75*count/max : 0.07}} />;
          })}</div>)}</div></article>}
        <article className="fa-card fa-wide"><h3>Monthly activity and historical deviations</h3><div className="fa-table"><table><thead><tr><th>Month</th><th>Credits</th><th>Debits</th><th>Count</th><th>Change</th></tr></thead>
          <tbody>{data.monthly.map((month,i)=><tr key={month.period}><td>{month.period}</td><td>{money(month.credit)}</td><td>{money(month.debit)}</td><td>{month.count}</td>
            <td>{data.deviations[i].change_percent==null?"Limited history":`${data.deviations[i].change_percent}%`}</td></tr>)}</tbody></table></div></article>
        <article className="fa-card fa-wide"><h3>Transaction history</h3>{!data.history && <p className="fa-muted">Saved profiles contain summaries only. Apply analysis to the unlocked vault to search transaction rows.</p>}
          <label>Search<input value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}} placeholder="Recipient, channel, category, date or narration" /></label>
          <div className="fa-table"><table><thead><tr><th>Date</th><th>Recipient</th><th>Category</th><th>Channel</th><th>Amount</th><th>Correct category</th></tr></thead>
            <tbody>{history.slice(page*50,(page+1)*50).map(item=><tr key={item.id}><td>{item.date}</td><td>{item.recipient||"—"}</td><td>{item.category}</td><td>{item.channel}</td>
              <td>{item.direction==="debit"?"−":"+"}{money(item.amount_minor)}</td><td><select aria-label={`Correct category for ${item.date}`} disabled={busy}
                value={source.get(item.id)?.category_override||""} onChange={e=>correct(item.id,e.target.value)}><option value="">Auto</option>{categories.map(c=><option key={c}>{c}</option>)}</select></td></tr>)}</tbody></table></div>
          <div className="fa-page"><button type="button" disabled={!page} onClick={()=>setPage(page-1)}>Previous</button><span>{history.length} matches · page {page+1}</span>
            <button type="button" disabled={(page+1)*50>=history.length} onClick={()=>setPage(page+1)}>Next</button></div></article>
      </div>
    </>}
  </section>;
}
