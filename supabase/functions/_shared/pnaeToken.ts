const enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));

async function key() {
  const secret = Deno.env.get("PNAE_TOKEN_SECRET");
  if (!secret) throw new Error("PNAE_TOKEN_SECRET ausente");
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export type PnaeClaims = { id: string; tipo: string; email: string; prefeitura_id: string | null; src: "usuario" | "ponto"; exp: number };

export async function signPnaeToken(c: Omit<PnaeClaims, "exp">, days = 7) {
  const body = b64(enc.encode(JSON.stringify({ ...c, exp: Date.now() + days * 86400000 })));
  const sig = b64(await crypto.subtle.sign("HMAC", await key(), enc.encode(body)));
  return `${body}.${sig}`;
}

export async function verifyPnaeToken(token: string | null | undefined): Promise<PnaeClaims | null> {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  try {
    const sigBytes = Uint8Array.from(unb64(sig), (ch) => ch.charCodeAt(0));
    const ok = await crypto.subtle.verify("HMAC", await key(), sigBytes, enc.encode(body));
    if (!ok) return null;
    const c = JSON.parse(unb64(body)) as PnaeClaims;
    return c.exp > Date.now() ? c : null;
  } catch { return null; }
}
