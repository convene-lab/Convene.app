export const CLIENT_LOG_MAX_BYTES = 64 * 1024 * 1024;

const URL_PATTERN = /https?:\/\/[^\s"'<>]*aki-gm-resources[^\s"'<>]*gacha[^\s"'<>]*/gi;

export function decodeClientLog(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    out[i] = b ^ ((b & 1) === 0 ? 0xef : 0xa5);
  }
  return out;
}

export function findConveneUrl(text: string): string | null {
  const matches = text.match(URL_PATTERN);
  return matches && matches.length > 0 ? matches[matches.length - 1] : null;
}

export type ClientLogResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

export async function readConveneUrlFromLog(file: File): Promise<ClientLogResult> {
  if (file.size > CLIENT_LOG_MAX_BYTES) {
    return { ok: false, error: "File is larger than 64MB." };
  }
  if (file.size === 0) {
    return { ok: false, error: "File is empty." };
  }
  try {
    const raw = new Uint8Array(await file.arrayBuffer());
    const decoder = new TextDecoder("utf-8");
    const fromDecoded = findConveneUrl(decoder.decode(decodeClientLog(raw)));
    if (fromDecoded) return { ok: true, url: fromDecoded };
    const fromPlain = findConveneUrl(decoder.decode(raw));
    if (fromPlain) return { ok: true, url: fromPlain };
    return {
      ok: false,
      error: "No convene link found. Open Menu → Convene → History in-game, then upload a fresh Client.log.",
    };
  } catch {
    return { ok: false, error: "Couldn't read this file." };
  }
}
