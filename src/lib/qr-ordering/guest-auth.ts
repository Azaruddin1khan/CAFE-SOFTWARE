import crypto from "node:crypto";
import { cookies } from "next/headers";

export const GUEST_SESSION_COOKIE = "df_guest_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export type GuestSessionPayload = {
  customerId: string;
  restaurantId: string;
  name: string;
  phone: string;
  exp: number;
};

function getSigningSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.SESSION_SECRET ||
    "dineflow-guest-session-dev-secret"
  );
}

export function normalizeGuestPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  return digits;
}

export function signGuestSession(
  payload: Omit<GuestSessionPayload, "exp">
): string {
  const full: GuestSessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const data = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifyGuestSessionToken(
  token: string | undefined | null
): GuestSessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [data, sig] = token.split(".");
  if (!data || !sig) return null;

  const expected = crypto
    .createHmac("sha256", getSigningSecret())
    .update(data)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(data, "base64url").toString("utf8")
    ) as GuestSessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getGuestSessionFromCookie(): Promise<GuestSessionPayload | null> {
  const store = await cookies();
  const raw = store.get(GUEST_SESSION_COOKIE)?.value;
  return verifyGuestSessionToken(raw);
}
