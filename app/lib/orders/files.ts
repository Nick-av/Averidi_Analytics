import { db } from "@/lib/db/prisma";
import { mkdir, unlink, writeFile } from "fs/promises";
import { randomUUID } from "crypto";
import path from "path";
import { resolveUploadPath } from "@/lib/storage";
import {
  DEFAULT_ALLOWED_EXTENSIONS,
  DEFAULT_MAX_FILE_SIZE_MB,
  MAX_FILES_PER_ORDER,
  MAX_TOTAL_FILE_SIZE,
  normalizeExtension,
} from "./constants";

export class FileValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileValidationError";
  }
}

export type UploadValidationResult =
  | { ok: true }
  | { ok: false; error: string };

export function extensionOf(name: string) {
  const lastDot = name.lastIndexOf(".");
  return lastDot >= 0 ? name.slice(lastDot).toLowerCase() : "";
}

export type FilePolicyService = { supportedFileTypes: string; maxFileSizeMb: number };

export function getFilePolicy(service: FilePolicyService) {
  let supported: string[] = [];
  try {
    const parsed = JSON.parse(service.supportedFileTypes);
    if (Array.isArray(parsed)) supported = parsed.filter((item): item is string => typeof item === "string");
  } catch {}

  const extensions = (supported.length ? supported : DEFAULT_ALLOWED_EXTENSIONS)
    .map(normalizeExtension)
    .filter(Boolean);

  return {
    extensions,
    maxFileSizeBytes:
      (service.maxFileSizeMb > 0 ? service.maxFileSizeMb : DEFAULT_MAX_FILE_SIZE_MB) * 1024 * 1024,
  };
}

export function getProjectFilePolicy(services: FilePolicyService[]) {
  const source = services.length
    ? services
    : [{ supportedFileTypes: "[]", maxFileSizeMb: DEFAULT_MAX_FILE_SIZE_MB }];
  const policies = source.map(getFilePolicy);
  return {
    extensions: [...new Set(policies.flatMap((policy) => policy.extensions))],
    maxFileSizeBytes: Math.max(...policies.map((policy) => policy.maxFileSizeBytes)),
  };
}

function hasPdfSignature(buffer: Buffer) {
  return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
}

function hasZipSignature(buffer: Buffer) {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
}

function hasOleSignature(buffer: Buffer) {
  return buffer.length >= 8 &&
    buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 && buffer[5] === 0xb1 && buffer[6] === 0x1a && buffer[7] === 0xe1;
}

function isTextLike(buffer: Buffer) {
  const sample = buffer.subarray(0, Math.min(buffer.length, 8192));
  return !sample.some((byte) => byte === 0);
}

export function validateFileSignature(extension: string, buffer: Buffer): UploadValidationResult {
  if (extension === ".pdf" && !hasPdfSignature(buffer)) {
    return { ok: false, error: "The uploaded PDF does not have a valid PDF signature." };
  }
  if ((extension === ".xlsx" || extension === ".xls") &&
      !hasZipSignature(buffer) && !hasOleSignature(buffer)) {
    return { ok: false, error: "The uploaded Excel file does not have a recognized file signature." };
  }
  if (extension === ".json" || extension === ".txt" || extension === ".csv") {
    if (!isTextLike(buffer)) return { ok: false, error: "The uploaded text file contains binary data." };
  }
  return { ok: true };
}

export async function validateUploadFiles(
  files: File[],
  services: FilePolicyService | FilePolicyService[],
  existingCount = 0,
  existingSize = 0,
): Promise<UploadValidationResult> {
  if (!files.length) return { ok: false, error: "Select at least one file." };

  const policy = Array.isArray(services) ? getProjectFilePolicy(services) : getFilePolicy(services);
  if (existingCount + files.length > MAX_FILES_PER_ORDER) {
    return { ok: false, error: "This order can contain a maximum of " + MAX_FILES_PER_ORDER + " files." };
  }

  let total = existingSize;
  for (const file of files) {
    const extension = extensionOf(file.name);
    if (!policy.extensions.includes(extension)) {
      return { ok: false, error: "Unsupported file type for " + file.name + "." };
    }
    if (file.size > policy.maxFileSizeBytes) {
      return { ok: false, error: file.name + " exceeds the " + policy.maxFileSizeBytes / 1024 / 1024 + " MB file limit." };
    }
    total += file.size;
    if (total > MAX_TOTAL_FILE_SIZE) {
      return { ok: false, error: "The total data attached to one order cannot exceed 100 MB." };
    }
    const signature = validateFileSignature(extension, Buffer.from(await file.arrayBuffer()));
    if (!signature.ok) return signature;
  }

  return { ok: true };
}

export async function storeOrderFiles(
  orderId: string,
  files: File[],
  services: FilePolicyService | FilePolicyService[],
) {
  const existing = await db.file.aggregate({
    where: { orderId },
    _count: { _all: true },
    _sum: { size: true },
  });
  const validation = await validateUploadFiles(files, services, existing._count._all, existing._sum.size ?? 0);
  if (!validation.ok) throw new FileValidationError(validation.error);

  const uploadDirectory = resolveUploadPath(path.join("uploads", orderId));
  await mkdir(uploadDirectory, { recursive: true });

  const writtenPaths: string[] = [];
  const createdIds: string[] = [];

  try {
    for (const file of files) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storedName = randomUUID() + "-" + safeName;
      const relativePath = path.join("uploads", orderId, storedName);
      const absolutePath = resolveUploadPath(relativePath);
      await writeFile(absolutePath, Buffer.from(await file.arrayBuffer()));
      writtenPaths.push(absolutePath);

      const created = await db.file.create({
        data: {
          orderId,
          name: file.name,
          path: relativePath,
          size: file.size,
          mimeType: file.type || "application/octet-stream",
        },
      });
      createdIds.push(created.id);
    }

    return db.file.findMany({
      where: { id: { in: createdIds } },
      orderBy: { createdAt: "asc" },
    });
  } catch (error) {
    if (createdIds.length) await db.file.deleteMany({ where: { id: { in: createdIds } } }).catch(() => undefined);
    await Promise.all(writtenPaths.map((filePath) => unlink(filePath).catch(() => undefined)));
    throw error;
  }
}

export async function removeStoredOrderFiles(files: Array<{ id: string; path: string }>) {
  if (!files.length) return;
  await db.file.deleteMany({ where: { id: { in: files.map((file) => file.id) } } }).catch(() => undefined);
  await Promise.all(files.map((file) => unlink(resolveUploadPath(file.path)).catch(() => undefined)));
}
