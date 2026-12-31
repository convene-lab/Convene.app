export interface Release {
  build: number;
  native: string;
  url: string;
  checksum: string;
}

export function updateKind(release: Release, build: number, native: string): "none" | "web" | "apk" {
  if (!(release.build > build)) return "none";
  return release.native === native ? "web" : "apk";
}
