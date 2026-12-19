import "server-only";
import { randomUUID } from "node:crypto";

const PERSON_KEY_PATTERN = /^private\/[A-Za-z0-9_-]+\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/i;
const PROFILE_KEY_PATTERN = /^private\/([A-Za-z0-9_-]+)\/profile\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/;

function ownerSegment(ownerId: string) {
  return Buffer.from(ownerId, "utf8").toString("base64url");
}

export function createImageKey(ownerId: string, personId: string) {
  return `private/${ownerSegment(ownerId)}/${personId}/${randomUUID()}.webp`;
}

export function createProfileImageKey(ownerId: string) {
  return `private/${ownerSegment(ownerId)}/profile/${randomUUID()}.webp`;
}

// Better Auth can also store provider URLs in user.image. Only accept our own namespace.
export function ownsProfileImage(ownerId: string, key: string | null): key is string {
  return key !== null && PROFILE_KEY_PATTERN.exec(key)?.[1] === ownerSegment(ownerId);
}

export function isManagedImageKey(key: string) {
  return PERSON_KEY_PATTERN.test(key) || PROFILE_KEY_PATTERN.test(key);
}
