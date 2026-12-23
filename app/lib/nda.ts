import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import { randomUUID } from "crypto";
import path from "path";
import { resolveUploadPath } from "@/lib/storage";
import { validateFileSignature } from "@/lib/orders/files";

export const NDA_MAX_FILE_SIZE = 10 * 1024 * 1024;
export const NDA_SOURCES = ["STANDARD_MUTUAL_SIGNED_BY_AVERIDI", "STANDARD_MUTUAL_COUNTERSIGNED", "CUSTOMER_PROVIDED", "CUSTOMER_PROVIDED_SIGNED_BY_AVERIDI"] as const;
export type NdaSource = (typeof NDA_SOURCES)[number];

export function isNdaSource(value: unknown): value is NdaSource {
  return NDA_SOURCES.includes(String(value) as NdaSource);
}

export function sanitizeNdaVersion(value: unknown) {
  return String(value ?? "").trim().slice(0, 80);
}

export async function storeNdaPdf(userId: string, file: File) {
  if (!file || file.size <= 0) throw new Error("Select an NDA PDF.");
  if (file.size > NDA_MAX_FILE_SIZE) throw new Error("The NDA PDF must be 10 MB or smaller.");
  if (!file.name.toLowerCase().endsWith(".pdf")) throw new Error("NDA documents must be uploaded as PDF files.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const signature = validateFileSignature(".pdf", bytes);
  if (!signature.ok) throw new Error(signature.error);

  const directory = resolveUploadPath(path.join("uploads", "nda", userId));
  await mkdir(directory, { recursive: true });
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const relativePath = path.join("uploads", "nda", userId, randomUUID() + "-" + safeName);
  await writeFile(resolveUploadPath(relativePath), bytes);
  return {
    name: file.name.slice(0, 255),
    path: relativePath,
    size: file.size,
    mimeType: "application/pdf",
  };
}

export async function readNdaPdf(storedPath: string) {
  return readFile(resolveUploadPath(storedPath));
}

export async function removeNdaPdf(storedPath: string) {
  await unlink(resolveUploadPath(storedPath)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}
