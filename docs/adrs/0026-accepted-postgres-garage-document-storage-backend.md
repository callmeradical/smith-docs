# ADR-0026: Postgres + Garage as Document Storage Backend

- Status: Accepted
- Date: 2026-03-30

## Context

Smith needed persistent document storage for PRDs, task contracts, and issue snapshots. The storage layer needed to support structured metadata queries (Postgres) and large blob storage (S3-compatible) without cloud vendor lock-in.

## Decision

Adopt a dual-backend document storage architecture: Postgres for metadata and relational queries, Garage (self-hosted S3-compatible object store) for document content blobs. The `internal/source/docstore` package abstracts both behind a unified interface.

- `postgres_garage.go` implements the combined backend.
- `scripts/bootstrap-document-storage.sh` provisions Postgres credentials, Garage keys, buckets, and permissions.
- Helm chart includes optional in-cluster Postgres and Garage deployments for local/dev.
- Staging/prod use external managed instances with credentials from Doppler.

## Consequences

- Documents are durable across restarts and cluster migrations.
- Garage runs in-cluster for local dev (zero cloud dependency) or externally for prod.
- Bootstrap script is idempotent — safe to rerun on upgrades.
- Credential management for two backends adds operational surface (mitigated by Doppler).
