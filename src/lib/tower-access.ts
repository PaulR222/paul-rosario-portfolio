import { createHmac, timingSafeEqual } from "node:crypto";

export const towerPath = "/tower-defense";
export const towerCookie = "paulrosario_tower";
export const towerLifetime = 8 * 60 * 60;

function matches(value: string, expected: string) {
  const left = Buffer.from(value);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

function sign(expiry: string, password: string) {
  return createHmac("sha256", password).update(`tower-defense:v1:${expiry}`).digest("base64url");
}

export function unlockTower(input: FormDataEntryValue | null) {
  const password = process.env.TOWER_DEFENSE_PASSWORD;
  if (!password || typeof input !== "string" || !matches(input, password)) return;
  const expiry = String(Date.now() + towerLifetime * 1000);
  return `${expiry}.${sign(expiry, password)}`;
}

export function hasTowerAccess(cookie?: string) {
  const password = process.env.TOWER_DEFENSE_PASSWORD;
  if (!password || !cookie) return false;
  const [expiry, signature, extra] = cookie.split(".");
  return extra === undefined && !!signature && Number(expiry) > Date.now()
    && matches(signature, sign(expiry, password));
}
