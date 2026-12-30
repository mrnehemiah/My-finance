(() => {
  "use strict";
  if (window.__mfDataStudioLoaded) return;
  window.__mfDataStudioLoaded = true;

  const api = () => window.mfQuickActionsApi;
  const state = () => api()?.state || null;
  const save = () => { if (typeof api()?.save === "function") api().save(); render(); };
  const $ = (selector) => document.querySelector(selector);
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const num = (value) => { const n = Number(String(value ?? "").replace(/,/g, "").trim()); return Number.isFinite(n) ? n : NaN; };
  const money = (value, currency) => String(currency || state()?.currency || "TZS") + " " + Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const uid = (prefix) => prefix + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 9);
  const today = () => new Date().toISOString().slice(0, 10);
  let page, csvRows = [], csvFileName = "", backupCandidate = null;

  function ensure() {
    const s = state(); if (!s) return false;
    ["transactions","documents","currencyRecords"].forEach(k => { if (!Array.isArray(s[k])) s[k] = []; });
    return true;
  }
  function parseCSV(text) {
    const rows = []; let row = [], cell = "", quoted = false;
    const source = String(text || "").replace(/^\uFEFF/, "");
    for (let i = 0; i < source.length; i++) {
      const ch = source[i], next = source[i + 1];
      if (ch === '"' && quoted && next === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = !quoted;
      else if ((ch === "," || ch === "\t") && !quoted) { row.push(cell.trim()); cell = ""; }
      else if ((ch === "\n" || ch === "\r") && !quoted) {
        if (ch === "\r" && next === "\n") i++;
        row.push(cell.trim()); cell = "";
        if (row.some(v => v !== "")) rows.push(row);
        row = [];
      } else cell += ch;
    }
    row.push(cell.trim()); if (row.some(v => v !== "")) rows.push(row);
    if (rows.length < 2) throw new Error("The file must contain a header row and at least one data row.");
    const headers = rows.shift().map(h => h.toLowerCase().replace(/[\s_-]+/g, ""));
    return rows.map((values, index) => {
      const item = {}; headers.forEach((h, i) => item[h] = values[i] || "");
      item.__row = index + 2; return item;
    });
  }
  function field(row, aliases) {
    for (const key of aliases) if (row[key] != null && String(row[key]).trim() !== "") return String(row[key]).trim();
    return "";
  }
  function transactionKey(item) {
    return [item.type, Number(item.amount), item.date, String(item.category || "").trim().toLowerCase(), String(item.note || "").trim().toLowerCase()].join("|");
  }
  function classifyCSV(rows) {
    const s = state(), existing = new Set(s.transactions.map(transactionKey)), seen = new Set();
    return rows.map(row => {
      const type = field(row, ["type","transactiontype","kind"]).toLowerCase();
      const amount = num(field(row, ["amount","value"]));
      const date = field(row, ["date","transactiondate"]);
      const category = field(row, ["category","categoryname"]) || "Imported";
      const note = field(row, ["note","description","details","name"]);
      const currency = field(row, ["currency","currencycode"]).toUpperCase() || s.currency || "TZS";
      let error = "";
      if (!["income","expense"].includes(type)) error = "Type must be income or expense";
      else if (!Number.isFinite(amount) || amount <= 0) error = "Amount must be greater than zero";
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + "T00:00:00"))) error = "Date must use YYYY-MM-DD";
      else if (currency !== String(s.currency || "TZS").toUpperCase()) error = "Currency differs from workspace currency; record separately in Multi-Currency";
      const record = { type, amount, date, category, note, currency };
      const key = transactionKey(record);
      const duplicate = !error && (existing.has(key) || seen.has(key));
      if (!error) seen.add(key);
      return { row: row.__row, record, error, duplicate };
    });
  }
  function renderCSVPreview() {
    if (!page) return;
    const body = page.querySelector("#dsCsvPreview");
    const valid = csvRows.filter(x => !x.error && !x.duplicate).length;
    body.innerHTML = csvRows.length ? '<div class="ds-preview-meta">' + valid + ' ready · ' + csvRows.filter(x=>x.duplicate).length + ' duplicates · ' + csvRows.filter(x=>x.error).length + ' invalid</div><div class="ds-table-wrap"><table><thead><tr><th>Row</th><th>Type</th><th>Amount</th><th>Date</th><th>Category</th><th>Status</th></tr></thead><tbody>' + csvRows.map(x => '<tr><td>' + x.row + '</td><td>' + esc(x.record.type || "—") + '</td><td>' + esc(Number.isFinite(x.record.amount) ? money(x.record.amount) : "—") + '</td><td>' + esc(x.record.date || "—") + '</td><td>' + esc(x.record.category) + '</td><td><span class="ds-status ' + (x.error ? "bad" : x.duplicate ? "duplicate" : "ready") + '">' + esc(x.error || (x.duplicate ? "Duplicate" : "Ready")) + '</span></td></tr>').join("") + '</tbody></table></div>' : '<p class="ds-muted">Choose a CSV file to preview its records before importing.</p>';
    page.querySelector("#dsImportConfirm").disabled = valid === 0;
    page.querySelector("#dsImportConfirm").textContent = "Import " + valid + " records";
  }
  function download(name, content, type) {
    const blob = new Blob([content], { type: type || "application/octet-stream" });
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportBackup() {
    if (!ensure()) return;
    const s = state();
    const payload = { app: "My Finance", format: "my-finance-backup", version: 1, exportedAt: new Date().toISOString(), data: JSON.parse(JSON.stringify(s)) };
    download("my-finance-backup-" + today() + ".json", JSON.stringify(payload, null, 2), "application/json");
    page.querySelector("#dsBackupStatus").textContent = "Backup file created. Keep it somewhere private and secure.";
  }
  function validateBackup(parsed) {
    if (!parsed || parsed.format !== "my-finance-backup" || parsed.version !== 1 || !parsed.data || typeof parsed.data !== "object") throw new Error("This is not a supported My Finance backup file.");
    const allowed = ["transactions","budgets","goals","debts","payments","categories","documents","currencyRecords","assets","investments","deletedRecords"];
    const clean = {};
    allowed.forEach(key => {
      if (parsed.data[key] !== undefined) {
        if (!Array.isArray(parsed.data[key])) throw new Error("Backup field " + key + " is invalid.");
        clean[key] = parsed.data[key];
      }
    });
    return clean;
  }
  function recordIdentity(item) {
    if (item && item.id != null) return "id:" + String(item.id);
    return "value:" + JSON.stringify(item);
  }
  function restoreMerge() {
    if (!ensure() || !backupCandidate) return;
    const s = state(), imported = backupCandidate, summary = [];
    Object.keys(imported).forEach(key => {
      const current = Array.isArray(s[key]) ? s[key] : [];
      const known = new Set(current.map(recordIdentity));
      const additions = imported[key].filter(item => {
        const identity = recordIdentity(item);
        if (known.has(identity)) return false;
        known.add(identity); return true;
      });
      s[key] = current.concat(additions);
      summary.push(additions.length + " " + key);
    });
    save();
    backupCandidate = null;
    page.querySelector("#dsRestoreStatus").textContent = "Recovery merge completed. Added " + summary.join(", ") + ". Existing records and settings were kept.";
    page.querySelector("#dsRestoreConfirm").disabled = true;
    page.querySelector("#dsRestorePreview").textContent = "No backup is waiting to be restored.";
    page.querySelector("#dsRestoreFile").value = "";
  }
  function render() {
    if (!ensure() || !page) return;
    const s = state();
    page.querySelector("#dsDocList").innerHTML = s.documents.length ? s.documents.slice().sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))).map(doc => '<article class="ds-record"><div><b>' + esc(doc.name) + '</b><small>' + esc(doc.type) + ' · ' + esc(doc.date) + (doc.reference ? ' · ' + esc(doc.reference) : '') + '</small>' + (doc.note ? '<p>' + esc(doc.note) + '</p>' : '') + '</div><button type="button" data-delete-doc="' + esc(doc.id) + '">Remove</button></article>').join("") : '<p class="ds-muted">No document records yet. This is a metadata register; file uploads are not enabled.</p>';
    page.querySelector("#dsFxList").innerHTML = s.currencyRecords.length ? s.currencyRecords.slice().reverse().map(item => '<article class="ds-record"><div><b>' + esc(money(item.originalAmount,item.currency)) + ' → ' + esc(money(item.estimatedBaseAmount,item.baseCurrency)) + '</b><small>Rate: 1 ' + esc(item.currency) + ' = ' + esc(item.rate) + ' ' + esc(item.baseCurrency) + ' · ' + esc(item.date) + '</small>' + (item.note ? '<p>' + esc(item.note) + '</p>' : '') + '</div><button type="button" data-delete-fx="' + esc(item.id) + '">Remove</button></article>').join("") : '<p class="ds-muted">No foreign-currency records yet.</p>';
    page.querySelector("#dsDocCount").textContent = s.documents.length + " records";
    page.querySelector("#dsFxCount").textContent = s.currencyRecords.length + " records";
    page.querySelector("#dsBaseCurrency").textContent = s.currency || "TZS";
  }
  function setStatus(selector, message) { page.querySelector(selector).textContent = message; }

  function boot() {
    if (!api() || !document.querySelector("main") || document.getElementById("data-studio")) return;
    ensure();
    const more = document.getElementById("more");
    if (!more) return;
    const shortcut = document.createElement("section");
    shortcut.className = "more-section";
    shortcut.innerHTML = '<div class="more-section-title"><span>06</span><div><h3>Data &amp; Records</h3><p>Import, back up, restore and manage additional records.</p></div></div><div class="more-grid"><button class="more-link" type="button" data-open-page="data-studio"><span class="more-link-icon">⇄</span><span><b>Data Studio</b><small>Import, backup, currencies and documents</small></span><span class="more-chevron">›</span></button></div>';
    more.appendChild(shortcut);

    page = document.createElement("section");
    page.className = "page";
    page.id = "data-studio";
    page.innerHTML = '<header class="ds-heading"><span>DATA &amp; RECORDS</span><h1>Data Studio</h1><p>Manage your records safely. Review imports and recovery files before anything is added.</p></header>' +
      '<section class="ds-panel"><div class="ds-panel-head"><div><h2>Data Import &amp; Reconciliation</h2><p>Import a CSV file of income and expense records. Nothing is added until you review and confirm.</p></div></div><div class="ds-import-help">Required CSV columns: <b>type, amount, date</b>. Optional: category, note, currency. Type must be income or expense; dates use YYYY-MM-DD. Only the workspace currency is imported into Activity.</div><label class="ds-file-label">Choose CSV file<input id="dsCsvFile" type="file" accept=".csv,text/csv"></label><div id="dsCsvPreview" class="ds-preview"><p class="ds-muted">Choose a CSV file to preview its records before importing.</p></div><div class="ds-actions"><button type="button" class="ds-primary" id="dsImportConfirm" disabled>Import records</button><button type="button" class="ds-secondary" id="dsImportClear">Clear preview</button></div><p id="dsImportStatus" class="ds-status-line" role="status"></p></section>' +
      '<section class="ds-panel"><div class="ds-panel-head"><div><h2>Backup &amp; Recovery</h2><p>Download a private copy of your records or merge a validated backup into this workspace.</p></div></div><div class="ds-actions"><button type="button" class="ds-primary" id="dsBackupExport">Download JSON backup</button></div><p id="dsBackupStatus" class="ds-status-line" role="status">Backups include personal financial information. Store them securely.</p><label class="ds-file-label">Choose My Finance backup<input id="dsRestoreFile" type="file" accept=".json,application/json"></label><div id="dsRestorePreview" class="ds-preview ds-muted">No backup is waiting to be restored.</div><div class="ds-actions"><button type="button" class="ds-primary" id="dsRestoreConfirm" disabled>Merge backup records</button><button type="button" class="ds-secondary" id="dsRestoreClear">Cancel recovery</button></div><p id="dsRestoreStatus" class="ds-status-line" role="status">Recovery never replaces existing records or settings.</p></section>' +
      '<section class="ds-panel"><div class="ds-panel-head"><div><h2>Multi-Currency Intelligence</h2><p>Record an amount in its original currency and save a transparent estimate using a rate you enter.</p></div><span class="ds-count" id="dsFxCount">0 records</span></div><div class="ds-base-note">Workspace base currency: <b id="dsBaseCurrency">TZS</b>. These entries are kept separately and do not change Activity, balances or Net Worth.</div><form id="dsFxForm" class="ds-form"><label>Original amount<input name="amount" type="number" min="0.01" step="0.01" required></label><label>Original currency<select name="currency" required><option>USD</option><option>KES</option><option>EUR</option><option>GBP</option><option>UGX</option><option>RWF</option><option>ZAR</option><option>Other</option></select></label><label>Rate to base currency<input name="rate" type="number" min="0.000001" step="any" required placeholder="e.g. 2500"></label><label>Date<input name="date" type="date" value="' + today() + '" required></label><label class="ds-full">Note (optional)<input name="note" maxlength="140" placeholder="What does this amount represent?"></label><div class="ds-full ds-conversion-preview" id="dsFxPreview">Enter an amount and rate to preview the estimate.</div><button class="ds-primary ds-full" type="submit">Save currency record</button></form><div id="dsFxList" class="ds-record-list"></div></section>' +
      '<section class="ds-panel"><div class="ds-panel-head"><div><h2>Documents Vault · Register</h2><p>Keep a searchable-style index of document details and references.</p></div><span class="ds-count" id="dsDocCount">0 records</span></div><div class="ds-import-help">This release stores document metadata only. Actual file uploads and private cloud storage require a separately reviewed storage and access-control change.</div><form id="dsDocForm" class="ds-form"><label>Document name<input name="name" maxlength="100" required placeholder="e.g. Rental agreement"></label><label>Document type<select name="type"><option>Receipt</option><option>Invoice</option><option>Contract</option><option>Statement</option><option>Warranty</option><option>Other</option></select></label><label>Date<input name="date" type="date" value="' + today() + '" required></label><label>Reference (optional)<input name="reference" maxlength="100" placeholder="Reference or file location"></label><label class="ds-full">Notes (optional)<textarea name="note" maxlength="300" rows="2" placeholder="Description or reminder"></textarea></label><button class="ds-primary ds-full" type="submit">Save document details</button></form><div id="dsDocList" class="ds-record-list"></div></section>' +
      '<p class="ds-disclaimer">My Finance does not connect to banks, initiate or execute payments, transfer money, or trade investments. Imported and restored data is only added to your records after confirmation.</p>';
    document.querySelector("main").appendChild(page);

    const style = document.createElement("style");
    style.id = "mfDataStudioStyles";
    style.textContent = [
      "#data-studio{max-width:1100px;margin:0 auto;padding-bottom:35px;color:var(--ink)}",
      ".ds-heading{margin:4px 0 20px}.ds-heading>span{font-size:10px;letter-spacing:1.7px;font-weight:850;color:var(--purple)}.ds-heading h1{font-size:clamp(25px,4vw,34px);letter-spacing:-1px;margin:6px 0}.ds-heading p,.ds-panel-head p{font-size:12px;color:var(--muted);line-height:1.6;margin:4px 0 0}",
      ".ds-panel{padding:19px;border:1px solid var(--line);border-radius:19px;background:var(--panel);margin-bottom:14px;min-width:0;box-shadow:var(--shadow)}.ds-panel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:15px}.ds-panel-head h2{font-size:17px;margin:0}.ds-count{font-size:10px;color:var(--purple);font-weight:800;white-space:nowrap}",
      ".ds-import-help,.ds-base-note{padding:12px 14px;border-radius:12px;background:var(--soft-purple);font-size:11px;line-height:1.6;color:var(--muted);margin-bottom:12px}.ds-file-label{display:grid;gap:7px;font-size:11px;font-weight:800;color:var(--muted)}.ds-file-label input{width:100%;padding:10px;border:1px dashed var(--line);border-radius:11px;background:var(--bg);color:var(--ink)}",
      ".ds-preview{margin:12px 0;min-width:0}.ds-preview-meta{font-size:11px;font-weight:800;color:var(--purple);margin:9px 0}.ds-table-wrap{overflow:auto;border:1px solid var(--line);border-radius:12px}.ds-table-wrap table{width:100%;border-collapse:collapse;min-width:620px}.ds-table-wrap th,.ds-table-wrap td{text-align:left;padding:9px;border-bottom:1px solid var(--line);font-size:10px}.ds-table-wrap th{color:var(--muted)}.ds-status{display:inline-block;padding:4px 7px;border-radius:99px;font-size:9px;font-weight:800}.ds-status.ready{background:#e4f6ee;color:#16734b}.ds-status.duplicate{background:#fff3d9;color:#8a5b00}.ds-status.bad{background:#fde8ed;color:#a32349}",
      ".ds-actions{display:flex;flex-wrap:wrap;gap:9px;margin-top:13px}.ds-primary,.ds-secondary{min-height:42px;padding:10px 15px;border-radius:11px;font-size:11px;font-weight:800}.ds-primary{background:linear-gradient(110deg,#e83e9b,#7438c8);color:white}.ds-secondary{background:var(--soft-purple);color:var(--purple)}.ds-primary:disabled{opacity:.45;cursor:not-allowed}.ds-status-line,.ds-muted{font-size:11px;color:var(--muted);line-height:1.6}",
      ".ds-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}.ds-form label{display:grid;gap:6px;font-size:11px;font-weight:750;color:var(--muted)}.ds-form input,.ds-form select,.ds-form textarea{width:100%;min-width:0;border:1px solid var(--line);border-radius:11px;padding:10px 11px;background:var(--panel);color:var(--ink);font:inherit}.ds-full{grid-column:1/-1}.ds-conversion-preview{padding:12px;border-radius:11px;background:var(--soft-pink);font-size:12px;color:var(--purple);font-weight:800}",
      ".ds-record-list{display:grid;gap:8px;margin-top:13px}.ds-record{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:11px;border:1px solid var(--line);border-radius:12px}.ds-record>div{min-width:0}.ds-record b,.ds-record small{display:block;overflow-wrap:anywhere}.ds-record b{font-size:12px}.ds-record small,.ds-record p{font-size:10px;color:var(--muted);margin:4px 0 0}.ds-record button{padding:7px 9px;border-radius:9px;background:#b4233610;color:#b42336;font-size:10px;font-weight:800;flex:0 0 auto}.ds-disclaimer{font-size:10px;color:var(--muted);line-height:1.6;margin:8px 0}",
      "@media(max-width:560px){.ds-panel{padding:14px}.ds-form{grid-template-columns:1fr}.ds-full{grid-column:auto}.ds-panel-head{align-items:flex-start}.ds-actions>*{flex:1}.ds-record{align-items:flex-start}}"
    ].join("");
    document.head.appendChild(style);

    page.addEventListener("change", async event => {
      if (event.target.id === "dsCsvFile") {
        const file = event.target.files?.[0]; if (!file) return;
        csvFileName = file.name;
        try { csvRows = classifyCSV(parseCSV(await file.text())); setStatus("#dsImportStatus", "Preview loaded from " + file.name + ". Check duplicates and invalid rows."); }
        catch (error) { csvRows = []; setStatus("#dsImportStatus", error.message || "Could not read CSV file."); }
        renderCSVPreview();
      }
      if (event.target.id === "dsRestoreFile") {
        const file = event.target.files?.[0]; if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          backupCandidate = validateBackup(parsed);
          const summary = Object.entries(backupCandidate).map(([key, values]) => values.length + " " + key).join(", ");
          page.querySelector("#dsRestorePreview").textContent = "Validated backup from " + (parsed.exportedAt || "unknown date") + ". Records available: " + (summary || "no supported record collections") + ". Existing records will be kept; duplicate IDs/records will be skipped.";
          page.querySelector("#dsRestoreConfirm").disabled = Object.keys(backupCandidate).length === 0;
          setStatus("#dsRestoreStatus", "Review the summary, then confirm to merge.");
        } catch (error) {
          backupCandidate = null; page.querySelector("#dsRestoreConfirm").disabled = true;
          page.querySelector("#dsRestorePreview").textContent = error.message || "Backup file could not be validated.";
        }
      }
    });
    page.addEventListener("input", event => {
      if (["amount","rate","currency"].includes(event.target.name) && event.target.closest("#dsFxForm")) {
        const form = event.target.form, amount = num(form.elements.amount.value), rate = num(form.elements.rate.value);
        const currency = form.elements.currency.value, base = state()?.currency || "TZS";
        page.querySelector("#dsFxPreview").textContent = Number.isFinite(amount) && Number.isFinite(rate) && amount > 0 && rate > 0 ? "Estimated value: " + money(amount * rate, base) + " (manual rate; not a live quote)." : "Enter an amount and rate to preview the estimate.";
      }
    });
    page.addEventListener("submit", event => {
      const form = event.target;
      if (form.id === "dsFxForm") {
        event.preventDefault(); const data = new FormData(form), amount = num(data.get("amount")), rate = num(data.get("rate"));
        if (!(amount > 0) || !(rate > 0)) return;
        const currency = String(data.get("currency")), baseCurrency = state().currency || "TZS";
        if (currency === baseCurrency) { MFPopup.MFPopup.alert("Choose a currency different from the workspace base currency."); return; }
        state().currencyRecords.push({ id: uid("fx"), originalAmount: amount, currency, rate, baseCurrency, estimatedBaseAmount: amount * rate, date: String(data.get("date")), note: String(data.get("note") || "").trim(), createdAt: new Date().toISOString() });
        form.reset(); form.elements.date.value = today(); page.querySelector("#dsFxPreview").textContent = "Enter an amount and rate to preview the estimate."; save();
      }
      if (form.id === "dsDocForm") {
        event.preventDefault(); const data = new FormData(form), name = String(data.get("name") || "").trim();
        if (!name) return;
        state().documents.push({ id: uid("doc"), name, type: String(data.get("type")), date: String(data.get("date")), reference: String(data.get("reference") || "").trim(), note: String(data.get("note") || "").trim(), createdAt: new Date().toISOString() });
        form.reset(); form.elements.date.value = today(); save();
      }
    });
    page.addEventListener("click", event => {
      if (event.target.closest("#dsImportConfirm")) {
        const s = state(), ready = csvRows.filter(x => !x.error && !x.duplicate);
        if (!ready.length) return;
        const records = ready.map(x => ({ id: uid("import"), createdAt: new Date().toISOString(), ...x.record }));
        s.transactions.push(...records); save();
        setStatus("#dsImportStatus", "Imported " + records.length + " records from " + csvFileName + ". Duplicates and invalid rows were skipped.");
        csvRows = []; page.querySelector("#dsCsvFile").value = ""; renderCSVPreview();
      }
      if (event.target.closest("#dsImportClear")) {
        csvRows = []; page.querySelector("#dsCsvFile").value = ""; setStatus("#dsImportStatus", "Preview cleared."); renderCSVPreview();
      }
      if (event.target.closest("#dsBackupExport")) exportBackup();
      if (event.target.closest("#dsRestoreConfirm")) restoreMerge();
      if (event.target.closest("#dsRestoreClear")) {
        backupCandidate = null; page.querySelector("#dsRestoreFile").value = ""; page.querySelector("#dsRestoreConfirm").disabled = true;
        page.querySelector("#dsRestorePreview").textContent = "No backup is waiting to be restored."; setStatus("#dsRestoreStatus", "Recovery cancelled. No records changed.");
      }
      const doc = event.target.closest("[data-delete-doc]"), fx = event.target.closest("[data-delete-fx]");
      if (doc || fx) {
        if (!window.confirm("Remove this record from Data Studio?")) return;
        if (doc) state().documents = state().documents.filter(x => String(x.id) !== doc.dataset.deleteDoc);
        if (fx) state().currencyRecords = state().currencyRecords.filter(x => String(x.id) !== fx.dataset.deleteFx);
        save();
      }
    });
    window.addEventListener("myfinance:data-changed", render);
    window.addEventListener("myfinance:cloud-loaded", render);
    document.addEventListener("click", event => {
      const open = event.target.closest('[data-open-page="data-studio"]');
      if (open) { window.showPage?.("data-studio"); render(); }
    });
    render();
    renderCSVPreview();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();