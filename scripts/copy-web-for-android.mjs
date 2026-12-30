import { cp, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const output = path.join(root, "www");
const excluded = new Set([
  ".git", ".github", "node_modules", "android", "www",
  "backend", "cloudflare", "tests", "scripts"
]);

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

for (const entry of await readdir(root, { withFileTypes: true })) {
  if (excluded.has(entry.name) || entry.name.startsWith(".env")) continue;
  if (entry.isDirectory()) {
    await cp(path.join(root, entry.name), path.join(output, entry.name), {
      recursive: true,
      filter: (source) => {
        const relative = path.relative(root, source).split(path.sep);
        return !relative.some((part) => excluded.has(part) || part.startsWith(".env"));
      }
    });
  } else if (!["package.json", "package-lock.json", "capacitor.config.json"].includes(entry.name)) {
    await cp(path.join(root, entry.name), path.join(output, entry.name));
  }
}

console.log("Prepared the existing My Finance web app for Android.");
