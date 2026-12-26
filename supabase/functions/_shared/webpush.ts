const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY") || "";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") || "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") || "mailto:contato@coopergestao.app";
// ---- base64url helpers ----
function b64urlToBytes(s: string): Uint8Array {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64Url(buf: ArrayBuffer | Uint8Array): string {
  const arr = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

// DER-encoded ECDSA signature -> raw r||s (64 bytes)
function derToJoseEcdsa(der: Uint8Array): Uint8Array {
  // already raw? (WebCrypto sign returns raw 64-byte for P-256)
  if (der.length === 64) return der;
  // Parse DER
  let offset = 2;
  if (der[1] & 0x80) offset += der[1] & 0x7f;
  if (der[offset] !== 0x02) throw new Error("Invalid DER");
  let rLen = der[offset + 1];
  let rStart = offset + 2;
  let r = der.slice(rStart, rStart + rLen);
  offset = rStart + rLen;
  if (der[offset] !== 0x02) throw new Error("Invalid DER");
  let sLen = der[offset + 1];
  let sStart = offset + 2;
  let s = der.slice(sStart, sStart + sLen);
  // Strip leading zeros / pad to 32
  const pad = (b: Uint8Array) => {
    if (b.length > 32) b = b.slice(b.length - 32);
    const out = new Uint8Array(32);
    out.set(b, 32 - b.length);
    return out;
  };
  const out = new Uint8Array(64);
  out.set(pad(r), 0);
  out.set(pad(s), 32);
  return out;
}

async function importVapidPrivate(): Promise<CryptoKey> {
  const d = b64urlToBytes(VAPID_PRIVATE);
  const pub = b64urlToBytes(VAPID_PUBLIC); // 0x04 || X || Y (65 bytes)
  if (pub.length !== 65 || pub[0] !== 0x04) throw new Error("Invalid VAPID public key");
  const x = pub.slice(1, 33);
  const y = pub.slice(33, 65);
  const jwk = {
    kty: "EC",
    crv: "P-256",
    d: bytesToB64Url(d),
    x: bytesToB64Url(x),
    y: bytesToB64Url(y),
    ext: true,
  };
  return await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}

async function buildVapidJwt(audience: string): Promise<string> {
  const header = { typ: "JWT", alg: "ES256" };
  const payload = {
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 11,
    sub: VAPID_SUBJECT,
  };
  const enc = (o: unknown) => bytesToB64Url(new TextEncoder().encode(JSON.stringify(o)));
  const signingInput = `${enc(header)}.${enc(payload)}`;
  const key = await importVapidPrivate();
  const sigDer = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(signingInput)));
  const sig = derToJoseEcdsa(sigDer);
  return `${signingInput}.${bytesToB64Url(sig)}`;
}

// ---- aes128gcm payload encryption (RFC 8291) ----
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", salt, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const prk = new Uint8Array(await crypto.subtle.sign("HMAC", key, ikm));
  const prkKey = await crypto.subtle.importKey("raw", prk, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const t1Input = new Uint8Array(info.length + 1);
  t1Input.set(info, 0);
  t1Input[info.length] = 0x01;
  const t1 = new Uint8Array(await crypto.subtle.sign("HMAC", prkKey, t1Input));
  return t1.slice(0, length);
}

async function encryptPayload(payload: string, subscription: any): Promise<{ body: Uint8Array }> {
  const userPub = b64urlToBytes(subscription.keys.p256dh); // 65 bytes uncompressed
  const auth = b64urlToBytes(subscription.keys.auth);
  const plaintext = new TextEncoder().encode(payload);

  // Local ECDH keypair
  const localKeyPair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const localPubJwk: any = await crypto.subtle.exportKey("jwk", localKeyPair.publicKey);
  const localPubRaw = new Uint8Array(65);
  localPubRaw[0] = 0x04;
  localPubRaw.set(b64urlToBytes(localPubJwk.x), 1);
  localPubRaw.set(b64urlToBytes(localPubJwk.y), 33);

  // Import user public key
  const userJwk = {
    kty: "EC", crv: "P-256",
    x: bytesToB64Url(userPub.slice(1, 33)),
    y: bytesToB64Url(userPub.slice(33, 65)),
    ext: true,
  };
  const userKey = await crypto.subtle.importKey("jwk", userJwk, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: userKey }, localKeyPair.privateKey, 256));

  // RFC8291: PRK_key = HKDF(auth, ECDH, "WebPush: info\0" || ua_public || as_public, 32)
  const keyInfo = new Uint8Array(
    new TextEncoder().encode("WebPush: info\0").length + userPub.length + localPubRaw.length,
  );
  let off = 0;
  const wp = new TextEncoder().encode("WebPush: info\0");
  keyInfo.set(wp, off); off += wp.length;
  keyInfo.set(userPub, off); off += userPub.length;
  keyInfo.set(localPubRaw, off);
  const ikm = await hkdf(auth, ecdh, keyInfo, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, new TextEncoder().encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, new TextEncoder().encode("Content-Encoding: nonce\0"), 12);

  // padded plaintext: data || 0x02 (last record delimiter)
  const padded = new Uint8Array(plaintext.length + 1);
  padded.set(plaintext, 0);
  padded[plaintext.length] = 0x02;

  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, padded),
  );

  // aes128gcm header: salt(16) || rs(4 BE = 4096) || idlen(1) || keyid(idlen)
  const rs = 4096;
  const header = new Uint8Array(16 + 4 + 1 + localPubRaw.length);
  header.set(salt, 0);
  const dv = new DataView(header.buffer);
  dv.setUint32(16, rs, false);
  header[20] = localPubRaw.length;
  header.set(localPubRaw, 21);

  const body = new Uint8Array(header.length + ciphertext.length);
  body.set(header, 0);
  body.set(ciphertext, header.length);
  return { body };
}

export async function sendOne(subscription: any, payload: string): Promise<{ ok: boolean; status: number }> {
  const audience = new URL(subscription.endpoint).origin;
  const jwt = await buildVapidJwt(audience);
  const { body } = await encryptPayload(payload, subscription);

  const res = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Encoding": "aes128gcm",
      "TTL": "86400",
      "Authorization": `vapid t=${jwt}, k=${VAPID_PUBLIC}`,
      "Urgency": "normal",
    },
    body,
  });
  return { ok: res.ok, status: res.status };
}
