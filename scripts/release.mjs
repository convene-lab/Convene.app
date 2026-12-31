import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";

const { GITHUB_REPOSITORY: repo, NEXT_PUBLIC_BUILD: build, NEXT_PUBLIC_NATIVE_ID: native } = process.env;
if (!repo || !build || !native) throw new Error("Missing release environment.");

const tag = `build-${build}`;
const apk = `convene-${build}.apk`;

execFileSync("zip", ["-qr", "../web.zip", "."], { cwd: "out" });
copyFileSync("android/app/build/outputs/apk/release/app-release.apk", apk);

writeFileSync("latest.json", JSON.stringify({
  build: Number(build),
  native,
  url: `https://github.com/${repo}/releases/download/${tag}/web.zip`,
  checksum: createHash("sha256").update(readFileSync("web.zip")).digest("hex"),
}));

execFileSync("gh", [
  "release", "create", tag, "web.zip", "latest.json", apk,
  "--title", `Build ${build}`, "--generate-notes", "--latest", "--target", process.env.GITHUB_SHA,
], { stdio: "inherit" });
