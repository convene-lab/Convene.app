// Fails the build if the manifest is invalid or an `art` path has no file on
// disk. Runs via `npm run check-manifest` and before every build.
// Notes: docs/InfoStack.md, "Build check". The [cm-N] tags are explained inline.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { normalizeManifest } from "../lib/domain/banner-manifest";

const MANIFEST_PATH = join(process.cwd(), "data/Manifest/convene-manifest.json");
const PUBLIC_DIR = join(process.cwd(), "public");

async function main() {
  const raw = await import(MANIFEST_PATH, { with: { type: "json" } }).then((m) => m.default);
  const { events, issues } = normalizeManifest(raw);

  // [cm-1] Schema issues (bad type, duplicate id, etc.) fail the build outright.
  for (const issue of issues) {
    // A banner with no `art` is only a warning (the card renders without an image).
    if (issue.message.startsWith("no art set")) continue;
    console.error(`✖ convene-manifest: ${issue.path}: ${issue.message}`);
  }
  const hardIssues = issues.filter((i) => !i.message.startsWith("no art set"));

  // [cm-2] normalizeManifest can't see the filesystem, so missing files are checked here.
  const missingArt = events.filter((e) => e.art && !existsSync(join(PUBLIC_DIR, e.art)));
  for (const e of missingArt) {
    console.error(`✖ convene-manifest: banner "${e.id}" points at missing art: ${e.art}`);
  }

  if (hardIssues.length > 0 || missingArt.length > 0) {
    console.error(
      `\nconvene-manifest check failed: ${hardIssues.length} schema issue(s), ${missingArt.length} missing art file(s).`
    );
    process.exit(1);
  }
  console.log(`convene-manifest check passed (${events.length} banners).`);
}

main().catch((err) => {
  console.error("convene-manifest check crashed:", err);
  process.exit(1);
});