import { readFileSync, existsSync } from "node:fs";
import { resolve, relative, sep } from "node:path";
import { spawnSync } from "node:child_process";
import vm from "node:vm";

const root = process.cwd();
const htmlPath = resolve(root, "index.html");
if (!existsSync(htmlPath)) throw new Error("index.html was not found.");
const html = readFileSync(htmlPath, "utf8");
const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter((match) => !/\bsrc\s*=/.test(match[1]));
let classicCount = 0;
let moduleCount = 0;

for (const [index, match] of inlineScripts.entries()) {
  const attrs = match[1];
  const source = match[2];
  const isModule = /\btype\s*=\s*["']module["']/i.test(attrs);
  if (isModule) {
    moduleCount += 1;
    const checked = spawnSync(process.execPath, ["--check", "--input-type=module"], {
      input: source,
      encoding: "utf8",
    });
    if (checked.status !== 0) {
      throw new Error("Inline module " + index + " failed syntax check:\n" + checked.stderr);
    }
  } else {
    classicCount += 1;
    try {
      new vm.Script(source, { filename: "index.html:inline-script-" + index });
    } catch (error) {
      throw new Error("Inline classic script " + index + " failed syntax check: " + error.message);
    }
  }
}

const scriptSources = [...html.matchAll(/<script\b([^>]*)\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)]
  .map((match) => match[2]);
const duplicates = scriptSources.filter((src, index) => scriptSources.indexOf(src) !== index);
if (duplicates.length) throw new Error("Duplicate script references: " + [...new Set(duplicates)].join(", "));

for (const src of scriptSources) {
  if (src.startsWith("https://") || src.startsWith("http://") || src.startsWith("//")) continue;
  let clean = src.split(/[?#]/, 1)[0];
  if (clean.startsWith("./")) clean = clean.slice(2);
  if (clean.startsWith("/")) clean = clean.slice(1);
  const candidate = resolve(root, clean);
  const rel = relative(root, candidate);
  if (rel.startsWith(".." + sep) || rel === "..") throw new Error("Script path escapes repository: " + src);
  if (!existsSync(candidate)) throw new Error("Referenced local script is missing: " + src);
  if (candidate.endsWith(".js") || candidate.endsWith(".mjs")) {
    try {
      new vm.Script(readFileSync(candidate, "utf8"), { filename: src });
    } catch (error) {
      throw new Error("External script failed syntax check (" + src + "): " + error.message);
    }
  }
}

const workerPath = resolve(root, "notification-sw.js");
if (existsSync(workerPath)) {
  new vm.Script(readFileSync(workerPath, "utf8"), { filename: "notification-sw.js" });
}
const savingsHtmlPath = resolve(root, "savings.html");
const savingsScriptPath = resolve(root, "savings-page.js");
if (!existsSync(savingsHtmlPath) || !existsSync(savingsScriptPath)) {
  throw new Error("Standalone Savings page or its runtime is missing.");
}
const savingsHtml = readFileSync(savingsHtmlPath, "utf8");
const savingsScript = readFileSync(savingsScriptPath, "utf8");
if (!savingsHtml.includes('src="./savings-page.js"')) throw new Error("Savings page runtime is not linked.");
if (!savingsHtml.includes('id="goalForm"') || !savingsHtml.includes('id="contributionForm"')) {
  throw new Error("Savings goal and contribution forms must remain on savings.html.");
}
if (!savingsScript.includes('from "./workspace-runtime.mjs"') || !savingsScript.includes("api.save()")) {
  throw new Error("Savings page must use the shared authenticated workspace and save lifecycle.");
}
const savingsCheck = spawnSync(process.execPath, ["--check", "--input-type=module"], {
  input: savingsScript,
  encoding: "utf8",
});
if (savingsCheck.status !== 0) throw new Error("Standalone Savings runtime failed syntax check:\\n" + savingsCheck.stderr);
if (html.includes('id="savings"') || html.includes('id="goalForm"') || html.includes('id="contributionForm"')) {
  throw new Error("Legacy Savings UI must not remain inside the Dashboard.");
}
if (!html.includes("if(id==='savings'){window.location.href='./savings.html';return true;}")) {
  throw new Error("Dashboard Savings navigation is not routed to savings.html.");
}

const plannedHtmlPath = resolve(root, "planned.html");
const plannedPageScriptPath = resolve(root, "planned-page.js");
const plannedRuntimePath = resolve(root, "planned-purchase-runtime.js");
if (![plannedHtmlPath, plannedPageScriptPath, plannedRuntimePath].every(existsSync)) {
  throw new Error("Standalone Planned Purchases page or runtime is missing.");
}
const plannedHtml = readFileSync(plannedHtmlPath, "utf8");
const plannedPageScript = readFileSync(plannedPageScriptPath, "utf8");
const plannedRuntime = readFileSync(plannedRuntimePath, "utf8");
if (!plannedHtml.includes('src="./finance-integrity-core.js"') || !plannedHtml.includes('src="./planned-page.js"')) {
  throw new Error("Planned Purchases page dependencies are not linked.");
}
if (!plannedHtml.includes('id="plannedForm"') || !plannedHtml.includes('id="plannedRecords"') || !plannedHtml.includes('id="plannedSavingsGoal"')) {
  throw new Error("Planned Purchases page is missing required workflow controls.");
}
if (!plannedPageScript.includes('from "./workspace-runtime.mjs"') || !plannedRuntime.includes("api.save()")) {
  throw new Error("Planned Purchases must use the shared authenticated workspace and save lifecycle.");
}
const plannedModuleCheck = spawnSync(process.execPath, ["--check", "--input-type=module"], {
  input: plannedPageScript,
  encoding: "utf8",
});
if (plannedModuleCheck.status !== 0) throw new Error("Planned page module failed syntax check:\\n" + plannedModuleCheck.stderr);
try {
  new vm.Script(plannedRuntime, { filename: "planned-purchase-runtime.js" });
} catch (error) {
  throw new Error("Planned purchase runtime failed syntax check: " + error.message);
}
if (html.includes('id="planned"') || html.includes('id="plannedForm"') || html.includes("mfIntegratedPlannedPurchaseRuntime") || html.includes("mfReliableSavingsPurchaseSave")) {
  throw new Error("Legacy Planned Purchases UI and runtime must not remain inside the Dashboard.");
}
if (!html.includes("if(id==='planned'){window.location.href='./planned.html';return true;}")) {
  throw new Error("Dashboard Planned Purchases navigation is not routed to planned.html.");
}
const debitHtmlPath = resolve(root, "debit.html");
const debitScriptPath = resolve(root, "debit-page.js");
const loanHtmlPath = resolve(root, "loan.html");
const loanScriptPath = resolve(root, "loan-page.js");
if (![debitHtmlPath, debitScriptPath, loanHtmlPath, loanScriptPath].every(existsSync)) {
  throw new Error("Standalone Debit or Loan page/runtime is missing.");
}
const debitHtml = readFileSync(debitHtmlPath, "utf8");
const debitScript = readFileSync(debitScriptPath, "utf8");
const loanHtml = readFileSync(loanHtmlPath, "utf8");
const loanScript = readFileSync(loanScriptPath, "utf8");
if (!debitHtml.includes('src="./debit-page.js"') || !debitHtml.includes('id="debitForm"') || !debitHtml.includes('id="repaymentForm"')) {
  throw new Error("Standalone Debit page is missing its form/runtime.");
}
if (!loanHtml.includes('src="./loan-page.js"') || !loanHtml.includes('id="loanForm"') || !loanHtml.includes('id="loanRepaymentForm"')) {
  throw new Error("Standalone Loan page is missing its form/runtime.");
}
for (const [name, source] of [["Debit", debitScript], ["Loan", loanScript]]) {
  if (!source.includes('from "./workspace-runtime.mjs"') || !source.includes("api.save()")) {
    throw new Error(name + " page must use the shared authenticated workspace and save lifecycle.");
  }
  const checked = spawnSync(process.execPath, ["--check", "--input-type=module"], {
    input: source,
    encoding: "utf8",
  });
  if (checked.status !== 0) throw new Error(name + " page module failed syntax check:\\n" + checked.stderr);
}
if (html.includes('id="debit"') || html.includes('id="loan"') || html.includes('id="mfDebitForm"') || html.includes('id="mfLoanForm"')) {
  throw new Error("Legacy Debit and Loan UI must not remain inside the Dashboard.");
}
if (!html.includes("window.location.href='./debit.html'") || !html.includes("window.location.href='./loan.html'")) {
  throw new Error("Dashboard Debit and Loan navigation is not routed to standalone pages.");
}
const activityRuntimePath = resolve(root, "financial-records-runtime.js");
const activityRuntime = readFileSync(activityRuntimePath, "utf8");
if (!activityRuntime.includes("source:'Repayment'") || !activityRuntime.includes("repayments.filter(x=>x.type==='expense')")) {
  throw new Error("Activity must include recorded debt and loan repayments.");
}
const paymentPagePath = resolve(root, "payment-plans.html");
const paymentPageScriptPath = resolve(root, "payment-plans-page.js");
const paymentRuntimePath = resolve(root, "payment-plans.js");
const paymentCorePath = resolve(root, "payment-plans-core.js");
if (![paymentPagePath, paymentPageScriptPath, paymentRuntimePath, paymentCorePath].every(existsSync)) {
  throw new Error("Standalone Plan for Payment page or runtime is missing.");
}
const paymentHtml = readFileSync(paymentPagePath, "utf8");
const paymentPageScript = readFileSync(paymentPageScriptPath, "utf8");
const paymentRuntime = readFileSync(paymentRuntimePath, "utf8");
const paymentCore = readFileSync(paymentCorePath, "utf8");
if (!paymentHtml.includes('src="./payment-plans-core.js"') || !paymentHtml.includes('src="./payment-plans-page.js"')) {
  throw new Error("Plan for Payment page dependencies are not linked.");
}
if (!paymentPageScript.includes('from "./workspace-runtime.mjs"') || !paymentPageScript.includes('script.src="./payment-plans.js"')) {
  throw new Error("Plan for Payment must initialize the shared workspace before loading its page runtime.");
}
const paymentModuleCheck = spawnSync(process.execPath, ["--check", "--input-type=module"], {
  input: paymentPageScript,
  encoding: "utf8",
});
if (paymentModuleCheck.status !== 0) throw new Error("Plan for Payment page module failed syntax check:\\n" + paymentModuleCheck.stderr);
try {
  new vm.Script(paymentRuntime, { filename: "payment-plans.js" });
  new vm.Script(paymentCore, { filename: "payment-plans-core.js" });
} catch (error) {
  throw new Error("Plan for Payment runtime failed syntax check: " + error.message);
}
if (html.includes("./payment-plans.js") || html.includes("./payment-plans-core.js")) {
  throw new Error("Plan for Payment page runtime must not be loaded by the Dashboard.");
}
if (!html.includes("window.location.href='./payment-plans.html'") || !html.includes('data-page="payment-plans"')) {
  throw new Error("Dashboard Plan for Payment navigation is not routed to its standalone page.");
}
if (!activityRuntime.includes("source:'Plan for Payment'") || !activityRuntime.includes("x.paymentRecords")) {
  throw new Error("Activity must include completed external payment records.");
}
const categoriesHtmlPath = resolve(root, "categories.html");
const categoriesScriptPath = resolve(root, "categories-page.js");
if (![categoriesHtmlPath, categoriesScriptPath].every(existsSync)) {
  throw new Error("Standalone Categories page or runtime is missing.");
}
const categoriesHtml = readFileSync(categoriesHtmlPath, "utf8");
const categoriesScript = readFileSync(categoriesScriptPath, "utf8");
if (!categoriesHtml.includes('src="./categories-page.js"') || !categoriesHtml.includes('id="categoryForm"') || !categoriesHtml.includes('id="categoryRecords"')) {
  throw new Error("Standalone Categories page is missing its form/runtime.");
}
if (!categoriesScript.includes('from "./workspace-runtime.mjs"') || !categoriesScript.includes("api.save()") || !categoriesScript.includes('api.markDeleted("categories"')) {
  throw new Error("Categories must use the shared authenticated workspace and tombstone-safe save lifecycle.");
}
const categoriesModuleCheck = spawnSync(process.execPath, ["--check", "--input-type=module"], {
  input: categoriesScript,
  encoding: "utf8",
});
if (categoriesModuleCheck.status !== 0) throw new Error("Categories page module failed syntax check:\\n" + categoriesModuleCheck.stderr);
if (html.includes('id="categories"') || html.includes('id="categoryForm"') || html.includes('id="categoryRecords"')) {
  throw new Error("Legacy Categories UI must not remain inside the Dashboard.");
}
if (!html.includes("window.location.href='./categories.html'")) {
  throw new Error("More / Dashboard Categories navigation is not routed to categories.html.");
}
console.log("Source validation passed: " + classicCount + " inline classic scripts, " + moduleCount + " inline modules, " + scriptSources.length + " external script references.");
