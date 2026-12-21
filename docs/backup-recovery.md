# Backup and recovery operations — checklist item 39

**Priority: Critical.** This runbook defines the Dashboard's coordinated database and file-storage recovery process. It does not claim that a production backup destination or production schedule has already been provisioned.

## Recovery objectives

Initial operating targets (not a customer SLA):

- **RPO: 24 hours.** A successful full backup must complete at least once every 24 hours.
- **RTO: 4 hours.** Restore the database and referenced file objects into an isolated recovery environment within four hours.

The runner records the configured objectives in each completed backup manifest. Set `DASHBOARD_BACKUP_RPO_MINUTES` and `DASHBOARD_BACKUP_RTO_MINUTES` to revise the targets; accepted values are 1–10,080 minutes. These targets must be validated against the actual database size, storage volume, network and provider restore speed before release.

## What a backup contains

Run `npm run backup:run` from the repository root using Node 22 and PostgreSQL 17 client tools.

The runner creates one timestamped, uniquely named backup directory containing:

- `database.dump.enc` and its authenticated metadata: a PostgreSQL custom-format dump encrypted with AES-256-GCM. The dump is streamed directly through encryption to disk; no plaintext database dump file is written.
- `storage/`: the existing encrypted storage backup, including its manifest, checksums, object sizes and exact database references.
- `manifest.json`: completion status, timestamp, database checksum/size, storage object counts and configured RPO/RTO.

The database dump uses the dedicated read-only `DASHBOARD_BACKUP_DATABASE_URL` role. It must point to the same Dashboard database as `DASHBOARD_DATABASE_URL`, but use a different database user. The application runtime role is not granted database-owner privileges for backup.

The storage backup holds the existing renewable storage-maintenance lease while it inventories and copies file objects and while `pg_dump` runs. Storage-reference changes and retention deletion are fenced during that interval. The backup is published as COMPLETE only after both parts succeed. An incomplete run is removed and is never considered a recovery point.

## Encryption, access and retention

Required independent secrets:

- `DASHBOARD_DATABASE_BACKUP_KEY`: 32-byte (64 hexadecimal character) AES-256-GCM key for the database dump.
- `DASHBOARD_STORAGE_BACKUP_KEY`: separate 32-byte hexadecimal key for file objects and the storage manifest.

Do not reuse the session, connector, billing, account-erasure or other application's keys. Keep both backup keys in a restricted secrets manager or root-readable environment file, separately from the backup destination. A backup without its matching keys is not recoverable.

Configure `DASHBOARD_BACKUP_ROOT` as an absolute, private directory on a dedicated encrypted backup volume or restricted remote-mounted backup vault. It must not overlap `DASHBOARD_STORAGE_ROOT`. The runner requires directory mode 0700 and creates backup directories/files with 0700/0600 permissions. Restrict the backup destination to the backup operator identity; do not expose it through the web server or static file routes.

`DASHBOARD_BACKUP_RETENTION_DAYS` defaults to 30 days and is bounded to 7–3650 days. After a new backup is complete, the runner removes only expired, completed directories matching its own backup naming convention. Incomplete or unrecognized directories are not automatically deleted. Keep any required longer-term or regulatory retention in the external backup vault policy.

The code encrypts backup contents and restricts local permissions. The application now includes a separate off-site replication step, but it does not create the cloud account, bucket, credentials, provider-side versioning, immutable/WORM retention, or encryption-at-rest policy. Those provider controls must be configured before production release. A backup stored only on the same host or disk is not disaster recovery.

## Off-site replication and immutable retention

Install a supported current version of **rclone** on the backup host. For Averidi's deployment, use the same Cloudflare account/provider and R2 S3-compatible API used by the website, but create a separate private backup bucket (for example, `averidi-dashboard-backups`) and a separate R2 access-key pair scoped only to that bucket. Never point the backup remote at the website bucket or the Dashboard live customer-upload bucket. A separate bucket protects against application-level cross-access, but it is not an independent provider or account failure domain; if stronger disaster isolation is required, replicate a second copy to a separately controlled provider/account as an additional recovery layer.

Set these values in the protected backup-job environment (never in the repository):

- `DASHBOARD_BACKUP_OFFSITE_REMOTE`: a named rclone destination and non-root path, for example `averidi-vault:dashboard/production`.
- `RCLONE_CONFIG`: optional absolute path to the protected rclone configuration file. Keep its credentials readable only by the backup operator.
- `DASHBOARD_RCLONE_BIN`: optional absolute path to the rclone executable; defaults to `rclone`.

For Cloudflare R2, configure the named rclone remote in the backup operator's protected `rclone.conf` (never commit it):

```ini
[averidi-r2-backup]
type = s3
provider = Cloudflare
access_key_id = <Dashboard-backup-R2-access-key>
secret_access_key = <Dashboard-backup-R2-secret>
endpoint = https://<CLOUDFLARE_ACCOUNT_ID>.r2.cloudflarestorage.com
region = auto
acl = private
```

Then set `DASHBOARD_BACKUP_OFFSITE_REMOTE=averidi-r2-backup:dashboard/production` and `RCLONE_CONFIG` to the protected config file path. The R2 backup token must be scoped to the backup bucket only, with list/read/write permissions required for upload and verification. Keep it distinct from both the website token and the Dashboard live-storage token.

The scheduled job now performs the local coordinated backup, restarts the worker if it had been running, and then invokes `npm run backup:replicate`. Replication enumerates only complete Dashboard backup directories. Each backup is copied to a unique remote staging directory, checked with rclone's download verification, copied into its final remote directory, and checked again. Only after that second check does the job create an `.offsite-verified` marker in the remote backup directory. If a previous run left a partial final directory, the next run resumes the immutable copy and verifies it before adding the marker. The local backup is retained; replication never deletes local recovery points or prunes remote objects. A failed transfer or verification returns a non-zero status so the scheduled job is reported as failed. Re-running is safe: an existing final object is not silently overwritten; resolve any incomplete or conflicting remote backup through the vault operator's recovery procedure.

Before enabling the production schedule:

1. Create the dedicated private Cloudflare R2 backup bucket and configure provider-side versioning, retention and lifecycle controls supported by the account and bucket. Ensure lifecycle expiry cannot remove backups before the required recovery period. Do not claim WORM/Object Lock protection unless the chosen R2 feature and the exact rclone staging/finalization behavior have been tested against the live bucket. If strict immutable retention or independent-provider disaster isolation is required, add a second vault in a provider/account that supports the required controls.
2. Use a dedicated R2 token with the minimum permissions needed to list the backup bucket, upload new objects, verify/download them and complete staging-to-final moves. Do not grant it access to website uploads, Dashboard live objects or unrelated buckets. Protect its credentials and the rclone config file.
3. Configure `DASHBOARD_BACKUP_OFFSITE_REMOTE` and any `RCLONE_CONFIG` value in the scheduler's protected environment. Confirm the backup host can reach the vault and that the configured remote name appears in `rclone listremotes`.
4. Run `npm run backup:replicate` manually after at least one successful local backup. Confirm the command reports `status: VERIFIED`, and independently inspect the remote objects and provider retention/lock metadata in the provider console.
5. Perform a recovery test using a copy downloaded from the off-site vault, not the local backup directory. Confirm both encryption keys can be recovered independently of the application host and complete the database-and-storage restore into an isolated recovery environment.

Rclone's transfer verification confirms the copied bytes match the local encrypted backup. It does **not** prove the provider has enforced immutability, versioning, geographic separation or retention. Those are external provider settings and must be independently checked. Using the same Cloudflare provider as the website satisfies the shared-provider/API requirement, while the separate bucket and token maintain application isolation; it does not by itself provide protection from a Cloudflare-account-wide incident. The production off-site destination is not considered provisioned merely because the application replication script exists.

## Schedule the backup

Run the job at least daily, for example at 02:00 UTC, using the host's system scheduler. Configure `DASHBOARD_BACKUP_WORKER_UNIT` with the actual systemd worker service name and grant the scheduler permission to call `systemctl`. `npm run backup:scheduled` checks whether that worker is active, stops it for the backup window, runs the coordinated backup with `DASHBOARD_WORKER_ENABLED=false`, and restarts it only if it was active beforehand. If active jobs or storage cleanup make the storage-maintenance lease unsafe, the backup fails; the worker is still restarted. The web application can remain online: storage mutation paths are fenced by that lease while the combined snapshot is taken.

Example cron entry (run as the dedicated backup operator; the protected environment file contains the backup keys, database URLs, backup root and worker unit):

```cron
0 2 * * * cd /opt/averidi-dashboard && set -a && . /etc/averidi-dashboard/backup.env && set +a && npm run backup:scheduled
```

The path and service name above are deployment examples, not values installed by this repository. Configure scheduler failure notifications and verify that each scheduled run produces a new COMPLETE manifest. Do not treat a configured cron entry alone as evidence that backups are succeeding.

## Restore into a separate environment

Never restore over the live database or live storage.

1. Provision a separate, empty Dashboard recovery database. Create distinct migration-owner and restricted runtime roles for it. Set `DASHBOARD_RECOVERY_MIGRATION_DATABASE_URL` and `DASHBOARD_RECOVERY_DATABASE_URL` to those credentials for the same recovery database. The recovery database must differ from the source database.
2. Provision a separate, empty storage destination. For local storage set `DASHBOARD_RECOVERY_STORAGE_ROOT` to an absolute path distinct from `DASHBOARD_STORAGE_ROOT`. For S3-compatible storage, set all five `DASHBOARD_RECOVERY_OBJECT_*` variables and use a different bucket from the source bucket.
3. Supply both original backup keys, set `DASHBOARD_WORKER_ENABLED=false`, and run:

   ```sh
   npm run backup:restore -- /absolute/path/to/dashboard-backup-YYYYMMDDTHHMMSSZ-UUID
   ```

4. The restore command verifies the encrypted database dump, refuses a non-empty or source database, restores without overwriting existing tables, reapplies restricted runtime grants, then restores and verifies the file objects against the restored database's exact references and checksums.
5. Run the database, storage, worker, health/readiness and customer-journey acceptance checks against the recovery environment before declaring service restored.

If the database restore succeeds but storage restoration fails, the recovery database is left in place for diagnosis; do not point the application at it. Drop and recreate that isolated target before a clean retry. The restore command never drops or modifies the source database or source storage.

## Verification

Run:

```sh
npm run verify:backup
```

This runs the backup encryption/retention/connection-boundary tests, the storage lifecycle backup/restore suite, and the PostgreSQL 17 database dump/restore fingerprint check against the disposable Dashboard test database. The database recovery check restores into a newly created separate database and removes only that generated test database afterward.

A passing local verification is not a production restore drill. Before launch, execute one scheduled backup and a full restore drill using production-equivalent database and storage providers, measure actual elapsed time and data-loss window, confirm key recovery, and retain the evidence with the deployment runbook.
