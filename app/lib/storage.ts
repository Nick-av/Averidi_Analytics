import path from "path";

export function getUploadRoot() {
  return path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_ROOT || path.join(process.cwd(), "uploads"));
}

export function resolveUploadPath(storedPath: string) {
  const root = getUploadRoot();
  const normalized = storedPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const relativePath = normalized.startsWith("uploads/")
    ? normalized.slice("uploads/".length)
    : normalized;
  const resolved = path.resolve(root, relativePath);

  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error("Invalid stored file path.");
  }

  return resolved;
}
