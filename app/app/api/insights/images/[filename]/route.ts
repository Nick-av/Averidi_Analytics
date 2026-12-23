import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { resolveUploadPath } from "@/lib/storage";

export const runtime = "nodejs";

const imageTypes: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

export async function GET(_req: Request, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;
  const match = filename.match(/^([0-9a-f-]{36})\.(jpg|png|webp|avif)$/i);
  if (!match) return NextResponse.json({ error: "Image not found." }, { status: 404 });

  try {
    const content = await readFile(resolveUploadPath(path.join("uploads/insights", filename)));
    return new Response(content, {
      headers: {
        "Content-Type": imageTypes[match[2].toLowerCase()],
        "Content-Length": String(content.length),
        "Content-Disposition": "inline; filename=\"" + filename + "\"",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }
}
