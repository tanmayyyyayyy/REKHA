import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { aliases, detectLayout, fingerprint, MAX_FILE_BYTES, MAX_ROWS, normalize, planImport, summarize } from "../statement-import/normalize";
import { readStatement, StatementPasswordRequired } from "../statement-import/readStatement";
import { accessVault, availableLocally, deleteVault, saveVault } from "../statement-import/vault";
import "./StatementImport.css";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const money = value => currency.format(value / 100);
const PAGE_SIZE = 8;
const fields = Object.keys(aliases);
const isEmpty = row => row.every(cell => cell === null || cell === undefined || String(cell).trim() === "");
const safeText = cell => cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? "");

export default function StatementImport() {
  const [vault, setVault] = useState(null);
  const [name, setName] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [progress, setProgress] = useState(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [loaded, setLoaded] = useState(null);
  const [headerIndex, setHeaderIndex] = useState(0);
  const [mapping, setMapping] = useState({});
  const [dateOrder, setDateOrder] = useState("");
  const [order, setOrder] = useState("ascending");
  const [signedAmounts, setSignedAmounts] = useState(false);
  const [edits, setEdits] = useState({});
  const [excluded, setExcluded] = useState(new Set());
  const [preview, setPreview] = useState(null);
  const [page, setPage] = useState(0);
  const [keepOverlaps, setKeepOverlaps] = useState(false);
  const [acknowledge, setAcknowledge] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const vaultPassword = useRef();
  const statementPassword = useRef();
  const selectedFile = useRef();

  const totals = useMemo(() => summarize(vault?.data.rows || []), [vault]);
  const validated = useMemo(() => preview?.entries.filter(row => !row.error) || [], [preview]);
  const report = useMemo(() => preview ? summarize(validated) : null, [preview, validated]);
  const overlapPreview = useMemo(() => vault && preview ? planImport(vault.data, validated, loaded.digest) : null,
    [vault, preview, validated, loaded]);
  const rejected = preview?.entries.filter(row => row.error).length || 0;

  function invalidate() {
    setPreview(null); setAcknowledge(false); setKeepOverlaps(false);
  }

  function clearSource() {
    selectedFile.current = null; setLoaded(null); setNeedsPassword(false); setProgress(null);
    setEdits({}); setExcluded(new Set()); setPage(0); invalidate();
  }

  function lock() {
    clearSource(); setVault(null); setConsent(false); setDeleteConfirm(false); setName(""); setError(""); setNotice("");
  }

  useEffect(() => {
    if (!vault || busy) return;
    let timer;
    const reset = () => { clearTimeout(timer); timer = setTimeout(lock, 10 * 60 * 1000); };
    const events = ["keydown", "pointerdown"];
    for (const event of events) window.addEventListener(event, reset);
    reset();
    return () => {
      clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, reset);
    };
  }, [vault, busy]);

  async function run(action) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); }
    catch (problem) { setError(problem.message || "The operation could not be completed"); }
    finally { setBusy(false); }
  }

  function unlock(event, create) {
    event.preventDefault();
    const passphrase = vaultPassword.current.value;
    vaultPassword.current.value = "";
    return run(async () => setVault(await accessVault(name, passphrase, create)));
  }

  function load(file, password = "") {
    return run(async () => {
      setNeedsPassword(false); setLoaded(null); setProgress(0); invalidate();
      try {
        const result = await readStatement(file, { password, progress: setProgress });
        const detected = detectLayout(result.matrix);
        setLoaded({ ...result, adapter: detected.adapter });
        setHeaderIndex(detected.headerIndex);
        setMapping(detected.mapping);
        setEdits({}); setExcluded(new Set()); setPage(0); setDateOrder(""); setSignedAmounts(false); setOrder("ascending");
        selectedFile.current = null;
      } catch (problem) {
        if (problem instanceof StatementPasswordRequired) setNeedsPassword(true);
        else selectedFile.current = null;
        throw problem;
      } finally { setProgress(null); }
    });
  }

  const rawRows = useMemo(() => loaded?.matrix.slice(headerIndex + 1)
    .map((cells, i) => ({ line: headerIndex + i + 2, cells }))
    .filter(({ cells }) => !isEmpty(cells)) || [], [loaded, headerIndex]);

  function checkRows() {
    setError(""); setAcknowledge(false);
    try {
      if (rawRows.length > MAX_ROWS) throw new Error("Use at most 10,000 transaction rows");
      const actual = rawRows.filter(row => !excluded.has(row.line)).map(row => ({
        ...row, cells: edits[row.line] || row.cells,
      }));
      setPage(0); setPreview(normalize(actual, mapping, { dateOrder, signedAmounts, order }));
    } catch (problem) { setError(problem.message); setPreview(null); }
  }

  function importRows() {
    return run(async () => {
      const batch = JSON.stringify(validated.map(fingerprint).sort());
      const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(batch));
      const canonical = "table:" + Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
      if (vault.data.imports.includes(loaded.digest)) {
        setNotice("This exact file is already in the vault. No transactions were added.");
        return;
      }
      const plan = planImport(vault.data, validated, canonical, keepOverlaps);
      if (plan.identical) {
        setNotice("This transaction batch is already in the vault. No transactions were added.");
        return;
      }
      if (plan.overlaps && !keepOverlaps) {
        setNotice(plan.overlaps + " rows overlap with existing history but lack a reliable match. Review the overlap option before importing.");
        return;
      }
      const rows = plan.rows.map(({ line, ...row }) => ({ ...row, transaction_id: crypto.randomUUID(),
        currency: "INR", source: "statement", booked_date: row.date, subject_ref: vault.epoch }));
      const data = { rows: [...vault.data.rows, ...rows], imports: [...vault.data.imports, loaded.digest, canonical] };
      setVault(await saveVault(vault, data));
      setNotice(rows.length + " imported · " + plan.duplicates + " matched duplicates · " + excluded.size + " explicitly excluded.");
      clearSource();
    });
  }

  if (!availableLocally() || !import.meta.env.VITE_REKHA_V2_ENABLED || import.meta.env.VITE_REKHA_V2_ENABLED !== "true" ||
      import.meta.env.VITE_REKHA_V2_STATEMENT_IMPORT !== "true") {
    return <main className="statement-shell"><h1>Private Statement Import</h1>
      <p>This workspace requires the statement feature flags and a secure localhost session on your device.</p><Link to="/">Return to Overview</Link></main>;
  }

  return <main className="statement-shell">
    <header><Link to="/">← REKHA Overview</Link><h1>Private Statement Import</h1>
      <p>Preview and reconcile your bank history on this device. Statement files and passwords stay out of REKHA’s API.</p></header>
    {error && <p role="alert" className="statement-error">{error}</p>}
    {notice && <p role="status" className="statement-notice">{notice}</p>}
    {!vault ? <section className="statement-panel">
      <h2>Statement vault</h2>
      <p>Each vault uses a separate passphrase. Choose a vault name that contains no personal details. REKHA cannot recover a forgotten passphrase.</p>
      <form className="statement-form" onSubmit={event => unlock(event, false)}>
        <label>Local vault name<input value={name} maxLength={40} autoComplete="off" required onChange={e => setName(e.target.value)} /></label>
        <label>Vault passphrase<input ref={vaultPassword} type="password" autoComplete="off" minLength={12} maxLength={256} required /></label>
        <div className="statement-row"><button disabled={busy}>Unlock vault</button>
          <button type="button" disabled={busy} onClick={event => unlock(event, true)}>Create vault</button></div>
      </form>
    </section> : <>
      <section className="statement-panel">
        <div className="statement-row statement-between"><h2>Stored activity · {vault.name}</h2>
          <button type="button" className="statement-secondary" disabled={busy} onClick={lock}>Lock vault</button></div>
        {totals.count ? <>
          <p>{totals.count} transactions · {totals.start} to {totals.end}</p>
          <div className="statement-stats"><div><small>Credits</small><strong>{money(totals.credit)}</strong></div>
            <div><small>Debits</small><strong>{money(totals.debit)}</strong></div>
            <div><small>Median debit</small><strong>{totals.median !== null ? money(totals.median) : "Unavailable"}</strong></div></div>
          <details><summary>Monthly account activity</summary><ul>{totals.months.map(month => <li key={month.month}>
            {month.month} · {month.count} transactions · {money(month.credit)} in · {money(month.debit)} out
          </li>)}</ul></details>
          <p className="statement-muted">These statistics describe activity in your imported rows.</p>
        </> : <p>No transactions imported yet.</p>}
        {deleteConfirm ? <div className="statement-row"><button type="button" disabled={busy} onClick={() => run(async () => {
          await deleteVault(vault); lock(); setNotice("The local vault and its encrypted imports were deleted.");
        })}>Confirm delete vault and imports</button><button type="button" className="statement-secondary" disabled={busy} onClick={() => setDeleteConfirm(false)}>Cancel</button></div>
          : <button type="button" className="statement-secondary" disabled={busy} onClick={() => setDeleteConfirm(true)}>Delete this vault</button>}
      </section>
      <section className="statement-panel statement-form">
        <h2>Read bank statement</h2>
        <p>CSV, XLSX, legacy XLS and text-based PDF. Up to 8 MB. Pick the account’s existing vault before importing an overlapping export.</p>
        <label className="statement-check"><input type="checkbox" checked={consent} disabled={busy} onChange={e => {
          setConsent(e.target.checked); if (!e.target.checked) clearSource();
        }} />I consent to read this file locally and store confirmed rows encrypted in this vault.</label>
        <label>Choose statement<input type="file" accept=".csv,.xls,.xlsx,.pdf" disabled={!consent || busy} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          clearSource();
          if (!file.size || file.size > MAX_FILE_BYTES) {setError("Choose a file under 8 MB"); return;}
          selectedFile.current = file;
          void load(file);
        }} /></label>
        {progress !== null && <label>Reading file locally <progress max={100} value={progress}>{progress}%</progress></label>}
        {needsPassword && <form className="statement-form" onSubmit={event => {
          event.preventDefault();
          const password = statementPassword.current.value;
          statementPassword.current.value = "";
          if (selectedFile.current) void load(selectedFile.current, password);
        }}><label>Statement file password<input type="password" maxLength={256} autoComplete="off" ref={statementPassword} required /></label>
          <button disabled={busy}>Unlock file locally</button></form>}
      </section>
      {loaded && <section className="statement-panel statement-form">
        <h2>Map and validate</h2>
        <p>{loaded.format} · {loaded.adapter} · {rawRows.length} candidate rows</p>
        <label>Header row<select value={headerIndex} onChange={event => {
          const index = Number(event.target.value);
          setHeaderIndex(index); setMapping(detectLayout([loaded.matrix[index]]).mapping);
          setEdits({}); setExcluded(new Set()); setPage(0); invalidate();
        }}>{loaded.matrix.slice(0, 100).map((line, i) =>
          <option key={i} value={i}>{i + 1} · {line.slice(0, 4).map(safeText).join(" / ").slice(0, 110)}</option>)}</select></label>
        <div className="statement-mapping">{fields.map(field => <label key={field}>{field}
          <select value={mapping[field] ?? ""} onChange={event => {
            const next = {...mapping}; if (event.target.value === "") delete next[field]; else next[field] = Number(event.target.value);
            setMapping(next); invalidate();
          }}><option value="">Unmapped</option>{loaded.matrix[headerIndex].map((cell, index) =>
            <option key={index} value={index}>{safeText(cell) || "Column " + (index + 1)}</option>)}</select>
        </label>)}</div>
        <div className="statement-mapping">
          <label>Numeric date format<select value={dateOrder} onChange={e => {setDateOrder(e.target.value);invalidate();}}>
            <option value="">ISO or named month only</option><option value="DMY">Day / month / year</option><option value="MDY">Month / day / year</option>
          </select></label>
          <label>Statement row order<select value={order} onChange={e => {setOrder(e.target.value);invalidate();}}>
            <option value="ascending">Oldest first</option><option value="descending">Newest first</option>
          </select></label>
        </div>
        <label className="statement-check"><input type="checkbox" checked={signedAmounts} onChange={e => {
          setSignedAmounts(e.target.checked); invalidate();
        }} />For a single amount column, use negative as debit and positive as credit if direction is blank.</label>
        <button type="button" onClick={checkRows}>Validate and preview</button>
      </section>}
      {loaded && <section className="statement-panel statement-form">
        <h2>Correct or exclude source rows</h2>
        <p>Fix a mapped value or exclude non-transaction lines such as headers and footers. Validate again after changes.</p>
        <div className="statement-row"><button type="button" className="statement-secondary" disabled={!page} onClick={() => setPage(page - 1)}>Previous rows</button>
          <span>Page {page + 1} of {Math.max(1, Math.ceil(rawRows.length / PAGE_SIZE))}</span>
          <button type="button" className="statement-secondary" disabled={(page + 1) * PAGE_SIZE >= rawRows.length} onClick={() => setPage(page + 1)}>Next rows</button></div>
        {rawRows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(({line, cells}) => {
          const issue = preview?.entries.find(row => row.line === line)?.error;
          return <details id={"statement-row-" + line} key={line}><summary>Row {line} · {excluded.has(line) ? "Excluded" : issue || cells.slice(0, 3).map(safeText).join(" · ")}</summary>
            <label className="statement-check"><input type="checkbox" checked={excluded.has(line)} onChange={e => {
              const next = new Set(excluded);
              if (e.target.checked) next.add(line); else next.delete(line);
              setExcluded(next); invalidate();
            }} />Exclude this row</label>
            <div className="statement-mapping">{Object.entries(mapping).map(([field, col]) => <label key={field}>{field}<input maxLength={500}
              value={safeText((edits[line] || cells)[col])} onChange={e => {
                const changed = [...(edits[line] || cells)]; changed[col] = e.target.value;
                setEdits({ ...edits, [line]: changed }); invalidate();
              }} /></label>)}</div>
          </details>;
        })}
      </section>}
      {preview && <section className="statement-panel statement-form">
        <h2>Confirm import</h2>
        <p>{report.count} valid · {rejected} rejected or ambiguous · {excluded.size} explicitly excluded</p>
        {!!report.count && <p>{report.start} to {report.end} · {money(report.credit)} in · {money(report.debit)} out</p>}
        {!!report.count && <div className="statement-table" tabIndex={0} role="region" aria-label="Normalized transaction preview">
          <table><thead><tr><th>Row</th><th>Booked date</th><th>Debit</th><th>Credit</th><th>Balance</th><th>Recipient or narration</th></tr></thead>
            <tbody>{validated.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(row => <tr key={row.line}>
              <td>{row.line}</td><td>{row.date}</td><td>{row.direction === "debit" ? money(row.amount_minor) : "—"}</td>
              <td>{row.direction === "credit" ? money(row.amount_minor) : "—"}</td>
              <td>{row.balance_minor === null ? "—" : money(row.balance_minor)}</td><td>{row.recipient || row.narration || "—"}</td>
            </tr>)}</tbody></table>
        </div>}
        {overlapPreview && (overlapPreview.duplicates > 0 || overlapPreview.overlaps > 0) &&
          <p>{overlapPreview.duplicates} matched duplicate rows · {overlapPreview.overlaps} ambiguous overlaps</p>}
        <p>Running balance: {preview.checkedPairs ? preview.reconciledPairs + " of " + preview.checkedPairs + " adjacent balances reconcile" : "No adjacent balances available to check"}.</p>
        {!!rejected && <ul>{preview.entries.filter(row => row.error).slice(0, 12).map(row => <li key={row.line}>
          Row {row.line}: {row.error} <a href={"#statement-row-" + row.line} onClick={() => {
            setPage(Math.floor(rawRows.findIndex(source => source.line === row.line) / PAGE_SIZE));
            requestAnimationFrame(() => {
              const details = document.getElementById("statement-row-" + row.line);
              if (details) {details.open = true; details.scrollIntoView({block:"center"});}
            });
          }}>Review row {row.line}</a>
        </li>)}</ul>}
        {!!preview.warnings.length && <><ul>{preview.warnings.slice(0, 12).map((row, i) => <li key={i}>Row {row.line}: {row.message}</li>)}</ul>
          <label className="statement-check"><input type="checkbox" checked={acknowledge} onChange={e => setAcknowledge(e.target.checked)} />I reviewed the {preview.warnings.length} reconciliation or order warnings against the original.</label></>}
        <label className="statement-check"><input type="checkbox" checked={keepOverlaps} onChange={e => setKeepOverlaps(e.target.checked)} />
          Keep ambiguous overlaps only if I verified they are separate legitimate payments.</label>
        <button type="button" disabled={busy || !report.count || !!rejected || (preview.warnings.length > 0 && !acknowledge)}
          onClick={importRows}>Confirm encrypted import</button>
      </section>}
    </>}
  </main>;
}
