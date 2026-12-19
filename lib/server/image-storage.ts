import "server-only";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ConfigurationError } from "./config";
import { isManagedImageKey } from "./image-keys";

export { createImageKey, isManagedImageKey } from "./image-keys";
let client: S3Client | undefined;

function storageConfig() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) throw new ConfigurationError("Private image storage is not configured on this server.");
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

function getClient() {
  const config = storageConfig();
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  return { client, bucket: config.bucket };
}

export async function putPrivateImage(key: string, bytes: Uint8Array) {
  if (!isManagedImageKey(key)) throw new Error("Refusing an unmanaged image key.");
  const storage = getClient();
  await storage.client.send(new PutObjectCommand({ Bucket: storage.bucket, Key: key, Body: bytes, ContentType: "image/webp", CacheControl: "private, no-store", Metadata: { private: "true" } }));
}

export async function getPrivateImage(key: string) {
  if (!isManagedImageKey(key)) throw new Error("Refusing an unmanaged image key.");
  const storage = getClient();
  return storage.client.send(new GetObjectCommand({ Bucket: storage.bucket, Key: key }));
}

export async function deletePrivateImage(key: string) {
  if (!isManagedImageKey(key)) throw new Error("Refusing an unmanaged image key.");
  const storage = getClient();
  await storage.client.send(new DeleteObjectCommand({ Bucket: storage.bucket, Key: key }));
}

export function resetImageStorageForTests() {
  client?.destroy();
  client = undefined;
}
