(() => {
  "use strict";
  if (window.__mfFinancialIntelligenceLoaded) return;
  window.__mfFinancialIntelligenceLoaded = true;

  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[char]);
  const number = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const id = (prefix) => prefix + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
  let page;
  let api;

  function getState() {
    return api && api.state ? api.state : null;
  }
  function money(value) {
    const state = getState();
    return (state && state.currency || "TZS") + " " + Math.round(number(value)).toLocaleString("en-US");
  }
  function monthKey(date) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
  }
  function totals() {
    const state = getState();
    const transactions = Array.isArray(state.transactions) ? state.transactions : [];
    const income = transactions.filter((item) => item.type === "income").reduce((sum, item) => sum + number(item.amount), 0);
    const expenses = transactions.filter((item) => item.type === "expense").reduce((sum, item) => sum + number(item.amount), 0);
    const assets = state.assets.reduce((sum, item) => sum + number(item.currentValue), 0);
    const investments = state.investments.reduce((sum, item) => sum + number(item.currentValue), 0);
    const debts = Array.isArray(state.debts) ? state.debts : [];
    const receivables = debts.filter((item) => item.direction === "lent").reduce((sum, item) => sum + number(item.remaining == null ? Math.max(0, number(item.amount) - number(item.repaid)) : item.remaining), 0);
    const liabilities = debts.filter((item) => item.direction !== "lent").reduce((sum, item) => sum + number(item.remaining == null ? Math.max(0, number(item.amount) - number(item.repaid)) : item.remaining), 0);
    return { income, expenses, cash: income - expenses, assets, investments, receivables, liabilities, netWorth: income - expenses + assets + investments + receivables - liabilities };
  }
  function monthlyAverage() {
    const state = getState();
    const transactions = Array.isArray(state.transactions) ? state.transactions : [];
    const now = new Date();
    const months = [];
    for (let offset = 2; offset >= 0; offset -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = monthKey(date);
      const rows = transactions.filter((item) => String(item.date || "").slice(0, 7) === key);
      const income = rows.filter((item) => item.type === "income").reduce((sum, item) => sum + number(item.amount), 0);
      const expenses = rows.filter((item) => item.type === "expense").reduce((sum, item) => sum + number(item.amount), 0);
      months.push({ key, income, expenses, net: income - expenses });
    }
    return { months, income: months.reduce((sum, item) => sum + item.income, 0) / 3, expenses: months.reduce((sum, item) => sum + item.expenses, 0) / 3, net: months.reduce((sum, item) => sum + item.net, 0) / 3 };
  }
  function render() {
    const state = getState();
    if (!state || !page) return;
    state.assets = Array.isArray(state.assets) ? state.assets : [];
    state.investments = Array.isArray(state.investments) ? state.investments : [];
    const total = totals();
    const average = monthlyAverage();
    const assets = state.assets.slice().sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
    const investments = state.investments.slice().sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
    const assetRows = assets.length ? assets.map((item) => '<article class="mfi-record"><div><b>' + esc(item.name) + '</b><small>' + esc(item.category || "Other asset") + (item.note ? " · " + esc(item.note) : "") + '</small></div><strong>' + money(item.currentValue) + '</strong><button type="button" data-edit-asset="' + esc(item.id) + '">Update value</button><button type="button" data-remove-asset="' + esc(item.id) + '" aria-label="Delete ' + esc(item.name) + '">Delete</button></article>').join("") : '<p class="mfi-empty">No assets recorded yet. Add property, equipment, vehicles or other assets you own.</p>';
    const investmentRows = investments.length ? investments.map((item) => '<article class="mfi-record"><div><b>' + esc(item.name) + '</b><small>' + esc(item.type || "Investment record") + ' · Invested ' + money(item.investedAmount) + '</small></div><strong>' + money(item.currentValue) + '</strong><button type="button" data-edit-investment="' + esc(item.id) + '">Update value</button><button type="button" data-remove-investment="' + esc(item.id) + '" aria-label="Delete ' + esc(item.name) + '">Delete</button></article>').join("") : '<p class="mfi-empty">No investments recorded yet. Add an existing investment and update its estimated value when needed.</p>';
    const forecastRows = Array.from({ length: 6 }, (_, index) => {
      const month = new Date(new Date().getFullYear(), new Date().getMonth() + index + 1, 1);
      return '<tr><td>' + esc(month.toLocaleDateString(undefined, { month: "short", year: "numeric" })) + '</td><td>' + money(average.income) + '</td><td>' + money(average.expenses) + '</td><td>' + money(total.cash + average.net * (index + 1)) + '</td></tr>';
    }).join("");
    page.querySelector("#mfiNetWorth").textContent = money(total.netWorth);
    page.querySelector("#mfiCash").textContent = money(total.cash);
    page.querySelector("#mfiAssets").textContent = money(total.assets);
    page.querySelector("#mfiInvestments").textContent = money(total.investments);
    page.querySelector("#mfiReceivables").textContent = money(total.receivables);
    page.querySelector("#mfiLiabilities").textContent = money(total.liabilities);
    page.querySelector("#mfiAssetList").innerHTML = assetRows;
    page.querySelector("#mfiInvestmentList").innerHTML = investmentRows;
    page.querySelector("#mfiForecastRows").innerHTML = forecastRows;
    page.querySelector("#mfiForecastNote").textContent = average.months.some((item) => item.income || item.expenses)
      ? "Illustrative estimate using the average recorded income and expenses over the last three calendar months. It is not a guarantee."
      : "Not enough recent transaction history for a meaningful forecast. Add income and expense records first.";
    page.querySelector("#mfiAssetCount").textContent = assets.length + " assets";
    page.querySelector("#mfiInvestmentCount").textContent = investments.length + " investments";
    calculateScenario();
  }
  function calculateScenario() {
    if (!page) return;
    const state = getState();
    if (!state) return;
    const average = monthlyAverage();
    const total = totals();
    const extraIncome = Math.max(0, number(page.querySelector("#mfiExtraIncome").value));
    const expenseReduction = Math.max(0, number(page.querySelector("#mfiExpenseReduction").value));
    const months = Math.max(1, Math.min(60, Math.floor(number(page.querySelector("#mfiMonths").value) || 6)));
    const estimate = total.netWorth + (average.net + extraIncome + expenseReduction) * months;
    page.querySelector("#mfiScenarioResult").textContent = money(estimate);
    page.querySelector("#mfiScenarioFormula").textContent = "Estimated change over " + months + " months: " + money((average.net + extraIncome + expenseReduction) * months) + ". Your actual records are not changed.";
  }
  function save() {
    if (api && typeof api.save === "function") api.save();
    render();
  }
  function boot() {
    api = window.mfQuickActionsApi;
    const main = document.querySelector("main");
    const nav = document.querySelector(".mf-side-nav");
    if (!api || !main || !nav || document.getElementById("financial-intelligence")) return;
    page = document.createElement("section");
    page.className = "page";
    page.id = "financial-intelligence";
    page.innerHTML =
      '<div class="mfi-heading"><span>FINANCIAL INTELLIGENCE</span><h1>Assets, Net Worth & Forecast</h1><p>Track what you own, understand your position and explore possible financial outcomes.</p></div>' +
      '<div class="mfi-networth"><small>Estimated Net Worth · Thamani halisi ya mali</small><strong id="mfiNetWorth">—</strong><span>Calculated from recorded cash flow, assets, investments, receivables and liabilities.</span></div>' +
      '<div class="mfi-stats">' +
        '<article><small>Main Balance estimate</small><b id="mfiCash">—</b></article><article><small>Assets</small><b id="mfiAssets">—</b></article><article><small>Investments</small><b id="mfiInvestments">—</b></article><article><small>Money owed to you</small><b id="mfiReceivables">—</b></article><article><small>Debts owed by you</small><b id="mfiLiabilities">—</b></article>' +
      '</div>' +
      '<div class="mfi-grid">' +
        '<section class="mfi-panel"><div class="mfi-panel-head"><div><h2>Asset Register</h2><p>Record the current value of property and items you own.</p></div><span id="mfiAssetCount">0 assets</span></div>' +
          '<form id="mfiAssetForm" class="mfi-form"><label>Asset name<input name="name" required maxlength="80" placeholder="e.g. Laptop, land or vehicle"></label><label>Category<select name="category"><option>Property</option><option>Vehicle</option><option>Electronics</option><option>Equipment</option><option>Other</option></select></label><label>Current estimated value<input name="currentValue" type="number" min="0" step="1" required></label><label>Note (optional)<input name="note" maxlength="120" placeholder="Details"></label><button type="submit">Save asset record</button></form><div id="mfiAssetList" class="mfi-list"></div>' +
        '</section>' +
        '<section class="mfi-panel"><div class="mfi-panel-head"><div><h2>Investment Tracking</h2><p>Record existing investments and update their estimated value. No buying or selling.</p></div><span id="mfiInvestmentCount">0 investments</span></div>' +
          '<form id="mfiInvestmentForm" class="mfi-form"><label>Investment name<input name="name" required maxlength="80" placeholder="e.g. Shares, bond or fund"></label><label>Type<input name="type" maxlength="50" placeholder="e.g. Shares, bond, fund"></label><label>Amount originally invested<input name="investedAmount" type="number" min="0" step="1" required></label><label>Current estimated value<input name="currentValue" type="number" min="0" step="1" required></label><button type="submit">Save investment record</button></form><div id="mfiInvestmentList" class="mfi-list"></div>' +
        '</section>' +
      '</div>' +
      '<section class="mfi-panel mfi-wide"><div class="mfi-panel-head"><div><h2>Financial Forecast · 6 Months</h2><p>Projection based on the average recorded income and expenses from the last three months.</p></div></div><p id="mfiForecastNote" class="mfi-note"></p><div class="mfi-table-wrap"><table><thead><tr><th>Month</th><th>Avg. income</th><th>Avg. expenses</th><th>Projected Main Balance</th></tr></thead><tbody id="mfiForecastRows"></tbody></table></div></section>' +
      '<section class="mfi-panel mfi-wide"><div class="mfi-panel-head"><div><h2>Financial Scenario Simulator</h2><p>Test a possible plan without changing your real financial records.</p></div></div><div class="mfi-sim-grid"><label>Additional monthly income<input id="mfiExtraIncome" type="number" min="0" step="1" value="0"></label><label>Monthly expense reduction<input id="mfiExpenseReduction" type="number" min="0" step="1" value="0"></label><label>Projection period (months)<input id="mfiMonths" type="number" min="1" max="60" step="1" value="6"></label></div><div class="mfi-sim-result"><small>Simulated estimated net worth</small><strong id="mfiScenarioResult">—</strong><p id="mfiScenarioFormula"></p></div></section>' +
      '<p class="mfi-disclaimer">Savings goals and planned purchases are not added again as assets, preventing double counting. Values are estimates based only on records you enter. This centre does not connect to banks, trade investments, initiate payments or move money.</p>';
    main.appendChild(page);
    const style = document.createElement("style");
    style.id = "mfiFinancialIntelligenceStyles";
    style.textContent = [
      "#financial-intelligence{max-width:1120px;margin:0 auto;padding-bottom:34px;color:var(--ink)}",
      ".mfi-heading{margin:5px 0 20px}.mfi-heading>span{font-size:10px;letter-spacing:1.8px;font-weight:850;color:var(--purple)}.mfi-heading h1{font-size:clamp(25px,4vw,34px);letter-spacing:-1px;margin:6px 0}.mfi-heading p,.mfi-panel-head p{color:var(--muted);font-size:12px;margin:4px 0 0;line-height:1.6}",
      ".mfi-networth{padding:23px;border-radius:22px;color:#fff;background:linear-gradient(120deg,#7d3bb0,#bd4f9c 60%,#e477ad);box-shadow:0 16px 38px #7c3bb022;display:grid;gap:8px}.mfi-networth small{font-size:11px;opacity:.9}.mfi-networth strong{font-size:clamp(27px,5vw,40px);letter-spacing:-1px}.mfi-networth span{font-size:11px;opacity:.86}",
      ".mfi-stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:13px 0 18px}.mfi-stats article{padding:14px;border:1px solid var(--line);border-radius:15px;background:var(--panel);display:grid;gap:8px;min-width:0}.mfi-stats small{font-size:10px;color:var(--muted)}.mfi-stats b{font-size:14px;overflow-wrap:anywhere}",
      ".mfi-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.mfi-panel{padding:18px;border:1px solid var(--line);border-radius:18px;background:var(--panel);margin:0 0 14px;min-width:0}.mfi-wide{width:100%}.mfi-panel-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:15px}.mfi-panel-head h2{font-size:17px;margin:0}.mfi-panel-head>span{font-size:10px;color:var(--purple);font-weight:800;white-space:nowrap}",
      ".mfi-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.mfi-form label,.mfi-sim-grid label{display:grid;gap:6px;font-size:11px;font-weight:750;color:var(--muted)}.mfi-form input,.mfi-form select,.mfi-sim-grid input{width:100%;min-width:0;min-height:42px;border:1px solid var(--line);border-radius:11px;padding:9px 11px;background:var(--panel);color:var(--ink);font:inherit}.mfi-form button{grid-column:1/-1;min-height:43px;border-radius:11px;background:linear-gradient(110deg,#e83e9b,#7438c8);color:white;font-weight:800;padding:10px}",
      ".mfi-list{display:grid;gap:8px;margin-top:13px}.mfi-record{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:9px;padding:11px;border:1px solid var(--line);border-radius:12px}.mfi-record>div{min-width:0;display:grid;gap:4px}.mfi-record b{font-size:12px;overflow-wrap:anywhere}.mfi-record small{font-size:10px;color:var(--muted)}.mfi-record strong{font-size:12px;white-space:nowrap}.mfi-record button{font-size:10px;color:#b42336;padding:6px 8px;border-radius:8px;background:#b4233610}.mfi-empty,.mfi-note{font-size:11px;line-height:1.6;color:var(--muted)}",
      ".mfi-table-wrap{overflow:auto}#financial-intelligence table{width:100%;border-collapse:collapse;min-width:520px}#financial-intelligence th,#financial-intelligence td{text-align:left;padding:10px;border-bottom:1px solid var(--line);font-size:11px}#financial-intelligence th{color:var(--muted);font-weight:800}",
      ".mfi-sim-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.mfi-sim-result{margin-top:14px;padding:16px;border-radius:15px;background:var(--soft-purple);display:grid;gap:7px}.mfi-sim-result small{font-size:10px;color:var(--muted)}.mfi-sim-result strong{font-size:25px;color:var(--purple)}.mfi-sim-result p{font-size:11px;color:var(--muted);margin:0}.mfi-disclaimer{font-size:10px;line-height:1.6;color:var(--muted);margin:5px 0 0}",
      "@media(max-width:800px){.mfi-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.mfi-grid{grid-template-columns:1fr}}@media(max-width:520px){.mfi-panel{padding:14px}.mfi-form,.mfi-sim-grid{grid-template-columns:1fr}.mfi-record{grid-template-columns:minmax(0,1fr) auto}.mfi-record button{grid-column:1/-1;justify-self:end}.mfi-stats article{padding:11px}.mfi-stats b{font-size:12px}}"
    ].join("");
    document.head.appendChild(style);
    if (!nav.querySelector('[data-page="financial-intelligence"]')) {
      nav.insertAdjacentHTML("beforeend", '<button type="button" data-page="financial-intelligence" aria-label="Financial Intelligence"><span class="nav-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5m0 14h16M7 15l4-4 3 2 5-7"/><circle cx="19" cy="6" r="1"/></svg></span><span class="nav-label">Financial Intelligence</span></button>');
      nav.querySelector('[data-page="financial-intelligence"]').addEventListener("click", () => {
        window.showPage("financial-intelligence");
        render();
        const close = document.getElementById("sidebarClose");
        if (close && document.getElementById("mfSidebar")?.classList.contains("is-open")) close.click();
      });
    }
    page.addEventListener("submit", (event) => {
      const form = event.target;
      if (!form || !["mfiAssetForm", "mfiInvestmentForm"].includes(form.id)) return;
      event.preventDefault();
      const state = getState();
      if (!state) return;
      const values = new FormData(form);
      const name = String(values.get("name") || "").trim();
      const currentValue = Number(values.get("currentValue"));
      if (!name || !Number.isFinite(currentValue) || currentValue < 0) return;
      if (form.id === "mfiAssetForm") {
        state.assets.push({ id: id("asset"), name, category: String(values.get("category") || "Other"), currentValue, note: String(values.get("note") || "").trim(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      } else {
        const investedAmount = Number(values.get("investedAmount"));
        if (!Number.isFinite(investedAmount) || investedAmount < 0) return;
        state.investments.push({ id: id("investment"), name, type: String(values.get("type") || "Investment record").trim(), investedAmount, currentValue, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      }
      form.reset();
      save();
    });
    page.addEventListener("click", (event) => {
      const editAsset = event.target.closest("[data-edit-asset]");
      const editInvestment = event.target.closest("[data-edit-investment]");
      const assetButton = event.target.closest("[data-remove-asset]");
      const investmentButton = event.target.closest("[data-remove-investment]");
      const state = getState();
      if (editAsset || editInvestment) {
        const collection = editAsset ? state.assets : state.investments;
        const recordId = editAsset ? editAsset.dataset.editAsset : editInvestment.dataset.editInvestment;
        const record = collection.find((item) => String(item.id) === recordId);
        if (!record) return;
        const entered = window.prompt("Enter the updated estimated value:", String(record.currentValue));
        if (entered === null) return;
        const updated = Number(entered);
        if (!Number.isFinite(updated) || updated < 0) {
          MFPopup.MFPopup.alert("Enter a valid value of zero or more.");
          return;
        }
        record.currentValue = updated;
        record.updatedAt = new Date().toISOString();
        save();
        return;
      }
      if (!assetButton && !investmentButton) return;
      if (!window.confirm("Delete this record from your Financial Intelligence centre?")) return;
      if (assetButton) state.assets = state.assets.filter((item) => String(item.id) !== assetButton.dataset.removeAsset);
      if (investmentButton) state.investments = state.investments.filter((item) => String(item.id) !== investmentButton.dataset.removeInvestment);
      save();
    });
    ["mfiExtraIncome", "mfiExpenseReduction", "mfiMonths"].forEach((field) => page.querySelector("#" + field).addEventListener("input", calculateScenario));
    window.addEventListener("myfinance:data-changed", render);
    window.addEventListener("myfinance:cloud-loaded", render);
    window.renderFinancialIntelligence = render;
    render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();