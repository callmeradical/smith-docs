# ADR-0034: Retire gRPC API Surface

## Status

Accepted

## Context

ADR-0009 established a contract-first API strategy with Swagger, gRPC, Go client, and MCP as integration surfaces. Over time, the gRPC server (780 lines), proto definitions (455 lines), and generated code accumulated without any consumers. No internal services, CLI tools, or external clients used the gRPC surface — all integration happened through HTTP/OpenAPI and the Go client.

## Decision

Remove the gRPC surface entirely: delete `proto/v1/` (proto definitions and generated code), `cmd/smith-api/grpc.go` (gRPC server implementation), `cmd/smith-api/grpc_server_test.go`, the `startGRPCServer` bootstrap wiring, and the `grpcPort` config field. The `google.golang.org/grpc` dependency becomes indirect-only (pulled by etcd client).

The contract-first strategy from ADR-0009 continues via Swagger/OpenAPI, the typed Go client (`pkg/client/v1`), and the MCP server.

## Consequences

- ~1,450 lines of dead code removed.
- One fewer port to configure and expose in deployments.
- No consumer impact — gRPC was never adopted externally.
- If gRPC is needed in the future, it should be driven by a concrete consumer requirement.

## Supersedes

- Partially supersedes ADR-0009 (gRPC portion only).
