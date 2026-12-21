import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, lstat, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { prepareDesktopDataDirectories } from "../local-data-directory.mjs";
import { verifyPrivateWindowsStorageDirectory } from "../../../src/server/windows-storage-acl.mjs";

async function temporaryDirectory() {
  return mkdtemp(path.join(tmpdir(), "averidi-desktop-storage-"));
}

test("desktop data directories are created privately and preparation is repeatable", async () => {
  const root = await temporaryDirectory();
  try {
    const directories = await prepareDesktopDataDirectories(root);
    assert.deepEqual(Object.keys(directories).sort(), ["dataRoot", "databaseRoot", "logRoot", "storageRoot"]);
    for (const directory of Object.values(directories)) {
      const info = await lstat(directory);
      assert.equal(info.isDirectory(), true);
      assert.equal(info.isSymbolicLink(), false);
      if (process.platform !== "win32") assert.equal(info.mode & 0o077, 0);
    }
    assert.deepEqual(await prepareDesktopDataDirectories(root), directories);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("desktop storage refuses a symlink in the private data path", async () => {
  const root = await temporaryDirectory();
  const outside = await temporaryDirectory();
  try {
    await mkdir(path.join(root, "data"));
    await symlink(outside, path.join(root, "data", "postgres"), process.platform === "win32" ? "junction" : "dir");
    await assert.rejects(
      prepareDesktopDataDirectories(root),
      /DASHBOARD_STORAGE_DIRECTORY_SYMLINK_REJECTED/
    );
    assert.equal((await lstat(outside)).isDirectory(), true);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test("desktop storage refuses a file where a private directory is required", async () => {
  const root = await temporaryDirectory();
  try {
    await writeFile(path.join(root, "data"), "not a directory");
    await assert.rejects(
      prepareDesktopDataDirectories(root),
      /DASHBOARD_STORAGE_DIRECTORY_NOT_DIRECTORY/
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Windows desktop storage has a protected ACL for the user, System and Administrators", {
  skip: process.platform !== "win32"
}, async () => {
  const root = await temporaryDirectory();
  try {
    const directories = await prepareDesktopDataDirectories(root);
    for (const directory of Object.values(directories)) {
      verifyPrivateWindowsStorageDirectory(directory);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("non-Windows desktop storage uses owner-only directory permissions", {
  skip: process.platform === "win32"
}, async () => {
  const root = await temporaryDirectory();
  try {
    const directories = await prepareDesktopDataDirectories(root);
    for (const directory of Object.values(directories)) {
      assert.equal((await lstat(directory)).mode & 0o077, 0);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
