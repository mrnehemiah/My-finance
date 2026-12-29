(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));
  const dateToday = () => { const now = new Date(); return [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-"); };
  let api, budgets = [], selectedId = null, members = [], expenses = [], invitations = [], busy = false;

  function money(amount, currency) {
    const value = Number(amount || 0);
    return esc(currency || "TZS") + " " + value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  function status(message, error = false) {
    const node = $("mfSharedStatus");
    if (node) { node.textContent = message; node.dataset.state = error ? "error" : "ok"; }
  }
  async function rpc(name, args = {}) {
    if (!api || typeof api.getToken !== "function" || !api.dataApiUrl) {
      throw new Error("Secure workspace session is not ready. Reload the Budget page.");
    }
    const token = await api.getToken();
    const response = await fetch(api.dataApiUrl + "/rpc/" + name, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store"
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error(payload?.message || payload?.details || "Shared Budget service is not available. No personal records were changed.");
    return payload;
  }
  function inviteUrl(id) {
    const url = new URL(window.location.href);
    url.searchParams.set("sharedInvite", id);
    return url.toString();
  }
  async function copyInvite(id) {
    const value = inviteUrl(id);
    try {
      await navigator.clipboard.writeText(value);
      status("Invitation link copied. Send it to the invited person's verified account email.");
    } catch {
      window.prompt("Copy this invitation link and send it to the invited person:", value);
    }
  }
  function mount() {
    const page = $("budgets");
    if (!page || $("mfSharedBudgetPanel")) return;
    const style = document.createElement("style");
    style.id = "mf-shared-budget-styles";
    style.textContent = `
      #mfSharedBudgetPanel{margin:0 0 16px;padding:18px;border:1px solid var(--line);border-radius:20px;background:var(--panel);box-shadow:var(--shadow);color:var(--ink)}
      #mfSharedBudgetPanel .sbud-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
      #mfSharedBudgetPanel h3{margin:0;font-size:16px;letter-spacing:-.3px}
      #mfSharedBudgetPanel p{margin:5px 0 0;color:var(--muted);font-size:11px;line-height:1.6}
      #mfSharedBudgetPanel .sbud-kicker{font-size:9px;font-weight:850;letter-spacing:.12em;color:var(--purple);text-transform:uppercase}
      #mfSharedBudgetPanel .sbud-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:14px}
      #mfSharedBudgetPanel .sbud-field{display:grid;gap:5px;min-width:0}
      #mfSharedBudgetPanel .sbud-field.full{grid-column:1/-1}
      #mfSharedBudgetPanel label{font-size:10px;font-weight:750;color:var(--muted)}
      #mfSharedBudgetPanel input,#mfSharedBudgetPanel select{width:100%;min-width:0;min-height:42px;padding:10px 11px;border:1px solid var(--line);border-radius:11px;background:var(--bg);color:var(--ink);font:inherit;font-size:12px}
      #mfSharedBudgetPanel .sbud-btn{border:0;border-radius:11px;padding:10px 13px;background:linear-gradient(110deg,#0D9488,#0F766E);color:#fff;font-size:11px;font-weight:850;cursor:pointer}
      #mfSharedBudgetPanel .sbud-btn.secondary{background:var(--soft-purple);border:1px solid var(--line);color:var(--purple)}
      #mfSharedBudgetPanel .sbud-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:11px}
      #mfSharedBudgetPanel .sbud-list{display:grid;gap:10px;margin-top:14px}
      #mfSharedBudgetPanel .sbud-card{padding:13px;border:1px solid var(--line);border-radius:15px;background:var(--bg);min-width:0}
      #mfSharedBudgetPanel .sbud-card-top{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
      #mfSharedBudgetPanel .sbud-card b{font-size:12px}
      #mfSharedBudgetPanel .sbud-meta{color:var(--muted);font-size:10px;margin-top:4px}
      #mfSharedBudgetPanel .sbud-progress{height:8px;border-radius:99px;background:var(--soft-purple);overflow:hidden;margin:10px 0 6px}
      #mfSharedBudgetPanel .sbud-progress span{display:block;height:100%;background:linear-gradient(90deg,#0D9488,#0F766E)}
      #mfSharedBudgetPanel .sbud-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:12px}
      #mfSharedBudgetPanel .sbud-subpanel{padding:11px;border:1px solid var(--line);border-radius:12px;background:var(--panel);min-width:0}
      #mfSharedBudgetPanel .sbud-subpanel h4{font-size:11px;margin:0 0 8px}
      #mfSharedBudgetPanel .sbud-member,#mfSharedBudgetPanel .sbud-expense,#mfSharedBudgetPanel .sbud-invite{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line);font-size:10px}
      #mfSharedBudgetPanel .sbud-member:first-of-type,#mfSharedBudgetPanel .sbud-expense:first-of-type,#mfSharedBudgetPanel .sbud-invite:first-of-type{border-top:0}
      #mfSharedBudgetPanel .sbud-muted{color:var(--muted);font-size:10px;line-height:1.55}
      #mfSharedBudgetPanel .sbud-error{color:#b42336}
      #mfSharedBudgetPanel [data-state=error]{color:#b42336}
      #mfSharedBudgetPanel button:disabled{opacity:.55;cursor:wait}
      @media(max-width:560px){#mfSharedBudgetPanel{padding:14px}#mfSharedBudgetPanel .sbud-form,#mfSharedBudgetPanel .sbud-grid{grid-template-columns:1fr}#mfSharedBudgetPanel .sbud-field.full{grid-column:auto}}
    `;
    document.head.appendChild(style);
    const panel = document.createElement("section");
    panel.id = "mfSharedBudgetPanel";
    panel.innerHTML = `
      <div class="sbud-head">
        <div><span class="sbud-kicker">Together, with clear boundaries</span><h3>Shared Budget · Bajeti ya Pamoja</h3>
        <p>Share only this budget and its expenses. Personal transactions, savings and account records remain private.</p></div>
        <button class="sbud-btn secondary" type="button" id="mfSharedRefresh">Refresh</button>
      </div>
      <div id="mfSharedStatus" class="sbud-muted" role="status" aria-live="polite" style="margin-top:10px">Loading shared budgets…</div>
      <div id="mfSharedInvitations"></div>
      <details id="mfSharedCreate">
        <summary style="margin-top:14px;color:var(--purple);font-size:12px;font-weight:850;cursor:pointer">＋ Create a shared budget</summary>
        <form id="mfSharedCreateForm" class="sbud-form">
          <div class="sbud-field full"><label for="mfSharedName">Budget name / Jina la bajeti</label><input id="mfSharedName" maxlength="100" required placeholder="e.g. Household budget"></div>
          <div class="sbud-field"><label for="mfSharedLimit">Budget limit / Kiwango</label><input id="mfSharedLimit" type="number" min="1" step="0.01" required placeholder="0"></div>
          <div class="sbud-field"><label for="mfSharedCurrency">Currency</label><input id="mfSharedCurrency" maxlength="3" value="TZS" required></div>
          <div class="sbud-field"><label for="mfSharedPeriod">Period / Kipindi</label><select id="mfSharedPeriod"><option value="monthly">Monthly</option><option value="weekly">Weekly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></div>
          <div class="sbud-field"><label for="mfSharedStart">Start date / Tarehe ya kuanza</label><input id="mfSharedStart" type="date" required value="${dateToday()}"></div>
          <div class="sbud-field"><label for="mfSharedEnd">End date (optional)</label><input id="mfSharedEnd" type="date"></div>
          <div class="sbud-field full"><button class="sbud-btn" type="submit">Create shared budget</button></div>
        </form>
      </details>
      <div id="mfSharedBudgetList" class="sbud-list"></div>
      <div id="mfSharedSelected" hidden></div>
    `;
    const templates = $("b2TemplatesPanel");
    if (templates) page.insertBefore(panel, templates); else page.prepend(panel);
    const nav = page.querySelector(".b2-topnav");
    if (nav && !nav.querySelector('[href="#mfSharedBudgetPanel"]')) {
      const link = document.createElement("a");
      link.href = "#mfSharedBudgetPanel";
      link.textContent = "Shared Budget";
      link.addEventListener("click", (event) => { event.preventDefault(); panel.scrollIntoView({ behavior: "smooth", block: "start" }); });
      nav.appendChild(link);
    }
    $("mfSharedRefresh").addEventListener("click", loadAll);
    $("mfSharedCreateForm").addEventListener("submit", createBudget);
    panel.addEventListener("click", handleClick);
    panel.addEventListener("submit", handleSubmit);
  }
  async function loadAll() {
    if (busy) return;
    busy = true;
    status("Loading shared budgets and invitations…");
    try {
      const [budgetRows, inviteRows] = await Promise.all([
        rpc("mf_shared_budget_list"),
        rpc("mf_shared_budget_invitations_list")
      ]);
      budgets = Array.isArray(budgetRows) ? budgetRows : [];
      invitations = Array.isArray(inviteRows) ? inviteRows : [];
      renderInvitations();
      renderBudgets();
      const pendingId = new URL(window.location.href).searchParams.get("sharedInvite");
      if (pendingId) {
        const invite = invitations.find((item) => String(item.id) === pendingId);
        if (invite && invite.email?.toLowerCase() === String(api.email || "").toLowerCase()) {
          status("You have a shared budget invitation. Review it below and accept when ready.");
        }
      }
      status("Shared Budget is up to date. Personal financial records were not accessed.");
    } catch (error) {
      status(error.message || "Could not load shared budgets.", true);
    } finally { busy = false; }
  }
  function renderInvitations() {
    const host = $("mfSharedInvitations");
    if (!host) return;
    const email = String(api.email || "").toLowerCase();
    const pendingId = new URL(window.location.href).searchParams.get("sharedInvite");
    const received = invitations.filter((item) => item.email?.toLowerCase() === email);
    const owned = invitations.filter((item) => item.email?.toLowerCase() !== email);
    const all = [...received, ...owned];
    if (!all.length) { host.innerHTML = ""; return; }
    host.innerHTML = '<div class="sbud-subpanel" style="margin-top:12px"><h4>Invitations · Mialiko</h4>' + all.map((item) => {
      const isMine = item.email?.toLowerCase() === email;
      return '<div class="sbud-invite"><span><b>' + esc(item.budgetName) + '</b><br><span class="sbud-muted">' + esc(item.email) + ' · ' + (isMine ? "Invited to join" : "Sent by you") + '</span></span>' +
        (isMine ? '<button class="sbud-btn" type="button" data-sbud-accept="' + esc(item.id) + '">Accept</button>' :
          '<button class="sbud-btn secondary" type="button" data-sbud-copy="' + esc(item.id) + '">Copy invite link</button>') + '</div>';
    }).join("") + '</div>';
    if (pendingId && received.some((item) => String(item.id) === pendingId)) {
      const button = host.querySelector('[data-sbud-accept="' + CSS.escape(pendingId) + '"]');
      button?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }
  function renderBudgets() {
    const host = $("mfSharedBudgetList");
    if (!host) return;
    host.innerHTML = budgets.length ? budgets.map((item) => {
      const ratio = item.limitAmount > 0 ? Math.round(Number(item.spent || 0) / Number(item.limitAmount) * 100) : 0;
      return '<article class="sbud-card"><div class="sbud-card-top"><div><b>' + esc(item.name) + '</b><div class="sbud-meta">' +
        esc(item.period) + ' · ' + esc(item.role) + ' · ' + Number(item.memberCount || 0) + ' members</div></div>' +
        '<button type="button" class="sbud-btn secondary" data-sbud-open="' + esc(item.id) + '">Open</button></div>' +
        '<div class="sbud-progress"><span style="width:' + Math.max(0,Math.min(100,ratio)) + '%"></span></div>' +
        '<div class="sbud-meta">' + money(item.spent,item.currency) + ' spent of ' + money(item.limitAmount,item.currency) + ' · ' + ratio + '%</div></article>';
    }).join("") : '<div class="sbud-muted" style="padding:14px 0">No shared budgets yet. Create one or accept an invitation.</div>';
  }
  async function openBudget(id) {
    selectedId = id;
    try {
      const [memberRows, expenseRows] = await Promise.all([
        rpc("mf_shared_budget_members_list", { p_budget_id: id }),
        rpc("mf_shared_budget_expenses_list", { p_budget_id: id })
      ]);
      members = Array.isArray(memberRows) ? memberRows : [];
      expenses = Array.isArray(expenseRows) ? expenseRows : [];
      renderSelected();
    } catch (error) { status(error.message, true); }
  }
  function renderSelected() {
    const host = $("mfSharedSelected"), budget = budgets.find((item) => String(item.id) === String(selectedId));
    if (!host || !budget) return;
    const owner = budget.role === "owner";
    host.hidden = false;
    host.innerHTML = '<div class="sbud-card" style="margin-top:12px"><div class="sbud-card-top"><div><span class="sbud-kicker">Shared workspace</span><h3 style="margin:4px 0">' + esc(budget.name) + '</h3><p>' + esc(budget.role) + ' · ' + esc(budget.currency) + '</p></div><button class="sbud-btn secondary" type="button" data-sbud-close>Close</button></div>' +
      (owner ? '<section class="sbud-subpanel" style="margin:10px 0"><h4>Budget settings · Mipangilio ya bajeti</h4><form class="sbud-form" data-sbud-settings-form><div class="sbud-field full"><label>Budget name</label><input name="name" maxlength="100" required value="' + esc(budget.name) + '"></div><div class="sbud-field"><label>Limit (' + esc(budget.currency) + ')</label><input name="limitAmount" type="number" min="1" step="0.01" required value="' + esc(budget.limitAmount) + '"></div><div class="sbud-field"><label>Period</label><select name="period"><option value="weekly" ' + (budget.period === "weekly" ? "selected" : "") + '>Weekly</option><option value="monthly" ' + (budget.period === "monthly" ? "selected" : "") + '>Monthly</option><option value="quarterly" ' + (budget.period === "quarterly" ? "selected" : "") + '>Quarterly</option><option value="yearly" ' + (budget.period === "yearly" ? "selected" : "") + '>Yearly</option></select></div><div class="sbud-field"><label>Currency</label><input name="currency" maxlength="3" required value="' + esc(budget.currency) + '"></div><div class="sbud-field full"><button class="sbud-btn secondary" type="submit">Save budget settings</button></div></form></section>' : '') +
      '<div class="sbud-grid"><section class="sbud-subpanel"><h4>Members · Wanachama</h4>' +
      (members.length ? members.map((member) => '<div class="sbud-member"><span><b>' + esc(member.name || member.email || "Member") + '</b><br><span class="sbud-muted">' + esc(member.email || "") + ' · ' + esc(member.role) + '</span></span>' +
        (owner && member.role === "member" ? '<button class="sbud-btn secondary" type="button" data-sbud-remove="' + esc(member.userId) + '">Remove</button>' : '') + '</div>').join("") : '<p class="sbud-muted">No members found.</p>') +
      (owner ? '<form class="sbud-form" data-sbud-invite-form><div class="sbud-field full"><label>Invite by verified account email</label><input type="email" name="email" maxlength="254" required placeholder="name@example.com"></div><div class="sbud-field full"><button class="sbud-btn" type="submit">Invite member</button></div></form>' : '') +
      '</section><section class="sbud-subpanel"><h4>Record shared expense</h4><form class="sbud-form" data-sbud-expense-form><div class="sbud-field"><label>Amount (' + esc(budget.currency) + ')</label><input name="amount" type="number" min="0.01" step="0.01" required></div><div class="sbud-field"><label>Category</label><input name="category" maxlength="80" required placeholder="Food, transport…"></div><div class="sbud-field full"><label>Description (optional)</label><input name="description" maxlength="300"></div><div class="sbud-field"><label>Date</label><input name="spent_on" type="date" value="' + dateToday() + '" required></div><div class="sbud-field full"><button class="sbud-btn" type="submit">Save shared expense</button></div></form><p class="sbud-muted">This is a record only. It does not make a payment or change anyone's personal balance.</p></section></div>' +
      '<section class="sbud-subpanel" style="margin-top:10px"><h4>Shared expenses · Matumizi ya pamoja</h4>' +
      (expenses.length ? expenses.map((expense) => '<div class="sbud-expense"><span><b>' + esc(expense.category) + '</b><br><span class="sbud-muted">' + esc(expense.description || "") + ' · ' + esc(expense.spentOn) + '</span></span><b>' + money(expense.amount,budget.currency) + '</b></div>').join("") : '<p class="sbud-muted">No shared expenses recorded yet.</p>') + '</section></div>';
  }
  async function createBudget(event) {
    event.preventDefault();
    const form = event.currentTarget, button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const name = $("mfSharedName").value.trim(), amount = Number($("mfSharedLimit").value);
      const currency = $("mfSharedCurrency").value.trim().toUpperCase();
      const start = $("mfSharedStart").value, end = $("mfSharedEnd").value || null;
      if (!name || !Number.isFinite(amount) || amount <= 0 || !/^[A-Z]{3}$/.test(currency) || !start || (end && end < start)) throw new Error("Enter a valid name, amount, currency and date range.");
      await rpc("mf_shared_budget_create", { p_name:name, p_limit_amount:amount, p_period:$("mfSharedPeriod").value, p_currency:currency, p_start_date:start, p_end_date:end });
      form.reset(); $("mfSharedCurrency").value = api.state.currency || "TZS"; $("mfSharedStart").value = dateToday();
      await loadAll();
      status("Shared budget created. You are its owner; only you can invite or remove members.");
    } catch (error) { status(error.message, true); }
    finally { button.disabled = false; }
  }
  async function handleClick(event) {
    const open = event.target.closest("[data-sbud-open]");
    const accept = event.target.closest("[data-sbud-accept]");
    const copy = event.target.closest("[data-sbud-copy]");
    const remove = event.target.closest("[data-sbud-remove]");
    if (open) return openBudget(open.dataset.sbudOpen);
    if (accept) {
      accept.disabled = true;
      try {
        await rpc("mf_shared_budget_accept_invitation", { p_invitation_id:accept.dataset.sbudAccept });
        const url = new URL(window.location.href); url.searchParams.delete("sharedInvite"); history.replaceState({}, "", url);
        await loadAll(); status("Invitation accepted. You can now view this budget and record shared expenses.");
      } catch (error) { status(error.message, true); accept.disabled = false; }
    }
    if (copy) return copyInvite(copy.dataset.sbudCopy);
    if (remove) {
      if (!confirm("Remove this member from the shared budget? Their past shared expense records will remain.")) return;
      remove.disabled = true;
      try { await rpc("mf_shared_budget_remove_member", { p_budget_id:selectedId, p_user_id:remove.dataset.sbudRemove }); await openBudget(selectedId); await loadAll(); status("Member removed. Existing shared expense history was preserved."); }
      catch (error) { status(error.message, true); remove.disabled = false; }
    }
    if (event.target.closest("[data-sbud-close]")) { $("mfSharedSelected").hidden = true; selectedId = null; }
  }
  async function handleSubmit(event) {
    const inviteForm = event.target.closest("[data-sbud-invite-form]");
    const expenseForm = event.target.closest("[data-sbud-expense-form]");
    const settingsForm = event.target.closest("[data-sbud-settings-form]");
    if (inviteForm) {
      event.preventDefault();
      const button = inviteForm.querySelector('button[type="submit"]'); button.disabled = true;
      try {
        const email = new FormData(inviteForm).get("email");
        const result = await rpc("mf_shared_budget_invite", { p_budget_id:selectedId, p_email:String(email || "").trim() });
        await loadAll();
        await copyInvite(result.invitationId);
        status("Invitation created. Share the copied link with the invited person.");
      } catch (error) { status(error.message, true); }
      finally { button.disabled = false; }
    }
    if (settingsForm) {
      event.preventDefault();
      const button = settingsForm.querySelector('button[type="submit"]'); button.disabled = true;
      try {
        const data = new FormData(settingsForm), currency = String(data.get("currency") || "").trim().toUpperCase();
        const limitAmount = Number(data.get("limitAmount"));
        if (!Number.isFinite(limitAmount) || limitAmount <= 0 || !/^[A-Z]{3}$/.test(currency)) throw new Error("Enter a valid budget limit and three-letter currency code.");
        await rpc("mf_shared_budget_update", { p_budget_id:selectedId, p_name:String(data.get("name") || "").trim(), p_limit_amount:limitAmount, p_period:String(data.get("period") || "monthly"), p_currency:currency });
        await loadAll(); await openBudget(selectedId);
        status("Budget settings updated by the owner.");
      } catch (error) { status(error.message, true); }
      finally { button.disabled = false; }
    }
    if (expenseForm) {
      event.preventDefault();
      const button = expenseForm.querySelector('button[type="submit"]'); button.disabled = true;
      try {
        const data = new FormData(expenseForm);
        const amount = Number(data.get("amount"));
        if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter an expense amount above zero.");
        await rpc("mf_shared_budget_add_expense", {
          p_budget_id:selectedId, p_amount:amount, p_category:String(data.get("category") || "").trim(),
          p_description:String(data.get("description") || "").trim() || null, p_spent_on:String(data.get("spent_on") || dateToday())
        });
        await openBudget(selectedId); await loadAll();
        status("Shared expense recorded. No payment was made and personal records were not changed.");
      } catch (error) { status(error.message, true); }
      finally { button.disabled = false; }
    }
  }
  function init() {
    api = window.mfWorkspaceApi;
    if (!api) return;
    mount();
    loadAll();
  }
  if (window.mfWorkspaceApi) init();
  else window.addEventListener("myfinance:api-ready", init, { once:true });
})();
