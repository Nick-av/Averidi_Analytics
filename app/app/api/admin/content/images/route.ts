import { NextResponse } from "next/server";
import { lstat, mkdir, readdir, stat, unlink, writeFile } from "fs/promises";
import { randomUUID } from "crypto";
import path from "path";
import { isAdmin } from "../../auth";
import { sameOrigin, getClientIp, consumeRateLimit } from "@/lib/auth";
import { resolveUploadPath } from "@/lib/storage";
import { db } from "@/lib/db/prisma";

export const runtime = "nodejs";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const imageTypes = {
  "image/jpeg": { extension: "jpg", valid: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  "image/png": { extension: "png", valid: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  "image/webp": { extension: "webp", valid: (bytes: Buffer) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" },
  "image/avif": { extension: "avif", valid: (bytes: Buffer) => bytes.toString("ascii", 4, 12).includes("ftyp") && /avif|avis/.test(bytes.toString("ascii", 8, 16)) },
} as const;

async function publicInsightImages(directory: string, relative = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  const images: Array<{ name: string; url: string; size: number; updatedAt: string; deletable: boolean }> = [];
  for (const entry of entries) {
    const childRelative = relative ? path.join(relative, entry.name) : entry.name;
    const childPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      images.push(...await publicInsightImages(childPath, childRelative));
    } else if (entry.isFile() && /\.(jpg|jpeg|png|webp|avif|svg)$/i.test(entry.name)) {
      const details = await stat(childPath);
      const webPath = childRelative.split(path.sep).join("/");
      images.push({ name: webPath, url: "/insights/" + webPath, size: details.size, updatedAt: details.mtime.toISOString(), deletable: false });
    }
  }
  return images;
}

export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const uploadDirectory = resolveUploadPath("uploads/insights");
    const publicDirectory = path.resolve(process.cwd(), "public", "insights");
    const [uploadNames, publicImages] = await Promise.all([
      readdir(uploadDirectory).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return [];
        throw error;
      }),
      publicInsightImages(publicDirectory).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return [];
        throw error;
      }),
    ]);
    const uploaded = await Promise.all(uploadNames.filter((name) => /^[0-9a-f-]{36}\.(jpg|png|webp|avif)$/i.test(name)).map(async (name) => {
      const details = await stat(path.join(uploadDirectory, name));
      return { name, url: "/api/insights/images/" + name, size: details.size, updatedAt: details.mtime.toISOString(), deletable: true };
    }));
    const images = [...uploaded, ...publicImages].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return NextResponse.json(images, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to load the image library." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const contentLength = Number(req.headers.get("content-length") || 0);
  if (contentLength > MAX_IMAGE_SIZE + 1024 * 1024) return NextResponse.json({ error: "Images must be 5 MB or smaller." }, { status: 413 });
    const limit = await consumeRateLimit("admin:insight-image:" + getClientIp(req), 20, 60 * 60 * 1000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many image uploads. Please try again later." }, { status: 429, headers: { "Retry-After": String(limit.retryAfter) } });

  try {
    const data = await req.formData();
    const file = data.get("file");
    if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
    if (file.size > MAX_IMAGE_SIZE) return NextResponse.json({ error: "Images must be 5 MB or smaller." }, { status: 400 });
    const type = imageTypes[file.type as keyof typeof imageTypes];
    if (!type) return NextResponse.json({ error: "Use a JPEG, PNG, WebP or AVIF image." }, { status: 400 });
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!type.valid(bytes)) return NextResponse.json({ error: "The file contents do not match the selected image type." }, { status: 400 });
    const filename = randomUUID() + "." + type.extension;
    const directory = resolveUploadPath("uploads/insights");
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, filename), bytes, { flag: "wx" });
    return NextResponse.json({ name: filename, url: "/api/insights/images/" + filename }, { status: 201 });
  } catch (error) {
    console.error("Insights image upload failed.", error);
    return NextResponse.json({ error: "Unable to upload image." }, { status: 500 });
  }
}


export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const name = new URL(req.url).searchParams.get("name") || "";
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp|avif)$/i.test(name)) {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }

  const url = "/api/insights/images/" + name;
  const usedBy = await db.article.findFirst({
    where: { OR: [{ featuredImageUrl: { contains: url } }, { content: { contains: url } }] },
    select: { title: true },
  });
  if (usedBy) {
    return NextResponse.json({ error: "This image is still used by article: " + usedBy.title + ". Replace it before deleting." }, { status: 409 });
  }

  try {
    const filePath = resolveUploadPath(path.join("uploads/insights", name));
    const details = await lstat(filePath);
    if (!details.isFile() || details.isSymbolicLink()) return NextResponse.json({ error: "Image not found." }, { status: 404 });
    await unlink(filePath);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return NextResponse.json({ error: "Image not found." }, { status: 404 });
    return NextResponse.json({ error: "Unable to delete image." }, { status: 500 });
  }
}
