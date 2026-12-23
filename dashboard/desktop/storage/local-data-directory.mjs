import { execFileSync } from "node:child_process";
import { chmod, lstat, mkdir, realpath } from "node:fs/promises";
import path from "node:path";
import { verifyPrivateWindowsStorageDirectory } from "../../src/server/windows-storage-acl.mjs";

const SYSTEM_SID = "S-1-5-18";
const ADMINISTRATORS_SID = "S-1-5-32-544";

function windowsUserSid() {
  const output = execFileSync("whoami.exe", ["/user", "/fo", "csv", "/nh"], {
    encoding: "utf8",
    windowsHide: true,
    shell: false,
    timeout: 5000
  });
  const sid = output.match(/S-1-(?:\d+-){1,14}\d+/)?.[0];
  if (!sid) throw new Error("DASHBOARD_STORAGE_WINDOWS_USER_SID_UNAVAILABLE");
  return sid;
}

function applyPrivateWindowsAcl(directory, userSid) {
  execFileSync("icacls.exe", [
    directory,
    "/inheritance:r",
    "/grant:r",
    `*${userSid}:(OI)(CI)F`,
    `*${SYSTEM_SID}:(OI)(CI)F`,
    `*${ADMINISTRATORS_SID}:(OI)(CI)F`
  ], {
    encoding: "utf8",
    windowsHide: true,
    shell: false,
    timeout: 10000
  });
  verifyPrivateWindowsStorageDirectory(directory, userSid);
}

async function assertNoSymlinkPath(directory) {
  const root = path.parse(directory).root;
  if (!root) throw new Error("DASHBOARD_STORAGE_DIRECTORY_INVALID");
  let current = root;
  for (const segment of directory.slice(root.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    let info;
    try {
      info = await lstat(current);
    } catch (error) {
      if (error?.code === "ENOENT") break;
      throw error;
    }
    if (info.isSymbolicLink()) throw new Error("DASHBOARD_STORAGE_DIRECTORY_SYMLINK_REJECTED");
    if (!info.isDirectory()) throw new Error("DASHBOARD_STORAGE_DIRECTORY_NOT_DIRECTORY");
  }
}

async function preparePrivateDirectory(directory, userSid) {
  await assertNoSymlinkPath(directory);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await assertNoSymlinkPath(directory);
  const info = await lstat(directory);
  if (info.isSymbolicLink()) throw new Error("DASHBOARD_STORAGE_DIRECTORY_SYMLINK_REJECTED");
  if (!info.isDirectory()) throw new Error("DASHBOARD_STORAGE_DIRECTORY_NOT_DIRECTORY");

  if (process.platform !== "win32") {
    await chmod(directory, 0o700);
    const secured = await lstat(directory);
    if ((secured.mode & 0o077) !== 0) throw new Error("DASHBOARD_STORAGE_DIRECTORY_NOT_PRIVATE");
  } else {
    applyPrivateWindowsAcl(directory, userSid);
  }

  const canonical = await realpath(directory);
  const expected = path.resolve(directory);
  const samePath = process.platform === "win32"
    ? canonical.toLowerCase() === expected.toLowerCase()
    : canonical === expected;
  if (!samePath) throw new Error("DASHBOARD_STORAGE_DIRECTORY_PATH_CHANGED");
  return canonical;
}

/**
 * Prepare the desktop application's private data, database, file storage and log
 * directories. Each directory is checked for symlinks and receives restrictive
 * platform-specific permissions before it is returned to the runtime.
 */
export async function prepareDesktopDataDirectories(userDataPath) {
  if (typeof userDataPath !== "string" || !path.isAbsolute(userDataPath)) {
    throw new Error("DASHBOARD_STORAGE_USER_DATA_PATH_INVALID");
  }
  const root = path.resolve(userDataPath);
  const dataRoot = path.join(root, "data");
  const databaseRoot = path.join(dataRoot, "postgres");
  const storageRoot = path.join(dataRoot, "storage");
  const logRoot = path.join(dataRoot, "logs");
  const userSid = process.platform === "win32" ? windowsUserSid() : undefined;

  await preparePrivateDirectory(dataRoot, userSid);
  await preparePrivateDirectory(databaseRoot, userSid);
  await preparePrivateDirectory(storageRoot, userSid);
  await preparePrivateDirectory(logRoot, userSid);

  return { dataRoot, databaseRoot, storageRoot, logRoot };
}
