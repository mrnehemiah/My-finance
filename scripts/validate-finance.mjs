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
const moduleCheck = spawnSync(process.execPath, ["--check", "--input-type=module"], {
  input: savingsScript,
  encoding: "utf8",
});
if (moduleCheck.status !== 0) throw new Error("Standalone Savings runtime failed syntax check:\n" + moduleCheck.stderr);
if (html.includes('id="savings"') || html.includes('id="goalForm"') || html.includes('id="contributionForm"')) {
  throw new Error("Legacy Savings UI must not remain inside the Dashboard.");
}
for (const id of ["plannedForm"]) {
  if (!html.includes('id="' + id + '"')) throw new Error("Required Dashboard workflow control is missing: " + id);
}

console.log("Source validation passed: " + classicCount + " inline classic scripts, " + moduleCount + " inline modules, " + scriptSources.length + " external script references.");
