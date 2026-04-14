# ADR-0020: Release Attestations, SBOM, and Provenance Signing

- Status: Accepted
- Date: 2026-03-22

## Context

Smith publishes container images to GHCR. Without supply chain attestations, there is no verifiable proof that a deployed image was built by the CI pipeline from a known commit. Vulnerability scanning without enforcement is advisory-only.

## Decision

Add build provenance attestations, SBOM generation, and cosign signatures to the release pipeline. The deploy pipeline verifies provenance before rolling out images.

- `actions/attest-build-provenance` emits SLSA provenance attestations per image.
- `anchore/sbom-action` generates Software Bill of Materials.
- `sigstore/cosign-installer` + `cosign sign-blob` signs release artifacts.
- `gh attestation verify` in the deploy pipeline gates rollout on valid provenance.
- Trivy scans run with configurable exit-code for enforcement.

## Consequences

- Every published image has a verifiable provenance chain from commit to artifact.
- Deploy pipeline rejects images without valid attestations from the expected signer workflow.
- SBOM artifacts are attached to releases for dependency auditing.
