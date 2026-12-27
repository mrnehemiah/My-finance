const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("all inline JavaScript in index.html parses", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  const executable = scripts.filter((match) => {
    const attributes = match[1] || "";
    if (/\bsrc\s*=/i.test(attributes)) return false;
    const type = (attributes.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1] || "";
    return !type || /^(text|application)\/(java|ecma)script$/i.test(type);
  });
  assert.ok(executable.length > 0, "Expected at least one inline JavaScript block");
  executable.forEach((match, index) => {
    assert.doesNotThrow(
      () => new vm.Script(match[2], { filename: "index.html:inline-script-" + (index + 1) }),
      "Inline script " + (index + 1) + " should parse"
    );
  });
});
