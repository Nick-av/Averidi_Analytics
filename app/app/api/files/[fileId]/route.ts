import { NextResponse } from "next/server";
import { getAuthorizedOrderForFile } from "@/lib/orders/authorization";
import { resolveUploadPath } from "@/lib/storage";
import { readFile } from "fs/promises";

export async function GET(req: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  const authorized = await getAuthorizedOrderForFile(
    req,
    fileId,
    new URL(req.url).searchParams.get("token") ?? "",
  );

  if (!authorized) return NextResponse.json({ error: "File not found." }, { status: 404 });

  try {
    const filePath = resolveUploadPath(authorized.file.path);
    const content = await readFile(filePath);
    const safeName = authorized.file.name.replace(/["\\\r\n]/g, "_");
    const asciiName = safeName.replace(/[^\x20-\x7E]/g, "_");
    const encodedName = encodeURIComponent(safeName);

    return new Response(content, {
      headers: {
        "Content-Type": authorized.file.mimeType,
        "Content-Disposition":
          'attachment; filename="' +
          asciiName +
          '"; filename*=UTF-8\'\'' +
          encodedName,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Protected file download failed", {
      fileId,
      storedPath: authorized.file.path,
      uploadRoot: process.env.UPLOAD_ROOT || null,
      cwd: process.cwd(),
      resolvedPath: (() => {
        try {
          return resolveUploadPath(authorized.file.path);
        } catch {
          return null;
        }
      })(),
      error:
        error instanceof Error
          ? {
              name: error.name,
              message: error.message,
              code: (error as NodeJS.ErrnoException).code,
            }
          : error,
    });
    return NextResponse.json({ error: "File is unavailable." }, { status: 404 });
  }
}
