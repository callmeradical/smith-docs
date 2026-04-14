# ADR-0027: Async Backup and Restore Service

- Status: Accepted
- Date: 2026-03-30

## Context

Smith stores critical state in etcd and documents in Postgres/Garage. Without a backup mechanism, data loss from cluster failure or operator error would be unrecoverable. Backup operations are I/O-heavy and should not block the API server.

## Decision

Introduce `smith-backup` as a dedicated service (`cmd/smith-backup/`) with its own Helm deployment. It exposes async backup/restore endpoints and runs independently from the API server.

- `POST /v1/backup/import` triggers async restore from a backup archive.
- `GET /v1/backup/status` reports current backup state.
- `GET /v1/backup/backups` lists available backup snapshots.
- Backup artifacts are stored in the document storage backend (Garage).
- Helm templates include `backup-deployment.yaml` and `backup-service.yaml`.

## Consequences

- Backup/restore runs without impacting API latency or availability.
- Backup service scales independently from the control plane.
- DR drill script (`scripts/integration/dr-restore-drill.sh`) validates end-to-end recovery.
- Operators manage backups via API or Console backup page.
