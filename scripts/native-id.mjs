import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const files = execSync("git ls-files -s android capacitor.config.ts", { encoding: "utf8" });
const plugins = Object.entries(JSON.parse(readFileSync("package-lock.json", "utf8")).packages)
  .filter(([name]) => /node_modules\/@(capacitor|capgo)\//.test(name))
  .map(([name, info]) => `${name}@${info.version}`)
  .join("\n");

console.log(`NEXT_PUBLIC_NATIVE_ID=${createHash("sha256").update(files + plugins).digest("hex").slice(0, 12)}`);
