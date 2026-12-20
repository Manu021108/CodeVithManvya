# CodeVthManvya 0.3.0 | Private evaluation
Use synthetic users. Do not expose the app to the internet. The production guard intentionally rejects NODE_ENV=production.

## Docker Desktop
Stop any other app using port 3170. From the extracted root run Docker-Start.cmd or use the commands below with a Linux Docker engine.
  
    docker compose config --quiet
    docker compose up --build --wait --wait-timeout 120
    curl -fsS http://127.0.0.1:3170/healthz
    docker compose ps

The image build runs API tests. The health check expects status ok. This configuration uses an independent named volume, not local.sqlite. Stop with docker compose down and retain the volume. Never mount the Docker socket into the application. Do not expose the engine over unauthenticated TCP. If access is denied, confirm docker version reports a Server section from the same Windows account as Docker Desktop.

## Backups and rollback
For a Node installation, run these from the repository. Use fresh protected paths for each snapshot.

    node scripts/backup.mjs backup local.sqlite snapshot.sqlite
    node scripts/backup.mjs restore snapshot.sqlite recovered.sqlite

For Compose use docker compose exec web node scripts/backup.mjs backup /data/app.sqlite /data/snapshot.sqlite then docker compose cp web:/data/snapshot.sqlite ./snapshot.sqlite and protect that copy outside the host. Never distribute it. Snapshots contain password hashes and solution data. Encryption, offsite retention, scheduling and key management remain operator tasks. Restore into an isolated empty environment, verify scores and memberships, and rotate credentials if exposure is suspected. Restores revoke sessions and invitations. For rollback stop the writer and orchestrator, retain the failed database separately and start the previous release with its pre-upgrade snapshot. Do not restore a new schema over an older application.

## Execution gate
No Judge0 instance is included. Leave ENABLE_JUDGING unset. The API never runs user code. The optional orchestrator is a trusted database client, separate from the remote judge. It must not run inside an untrusted execution environment. The current queue expects one trusted orchestrator and local disk, with up to three attempts per job. Remote submissions may repeat after an interrupted request.

Before any real run provision a private HTTPS Judge0 CE service on dedicated isolated infrastructure. Verify sandbox boundaries, disabled egress, no host mounts or credentials, patch status, storage cleanup, resource caps, language IDs and tenant separation. Validate with non-sensitive fixtures first. Require explicit operator review before enabling. Never direct private submissions to a public demo. API reference https://ce.judge0.com/

For a reviewed test environment only, configure the orchestrator with DB pointing to the migrated database, JUDGE_URL as the dedicated HTTPS origin, JUDGE_TOKEN from secret storage, JUDGE_LANGUAGES as a JSON object mapping language names to verified numeric IDs, and EXECUTION_APPROVED=yes. Start node apps/execution-orchestrator/worker.mjs. The API separately requires ENABLE_JUDGING=yes. No token belongs in the API or client. Final release of grades remains manual. Stop the worker and unset ENABLE_JUDGING if checks fail. Review pending jobs before restarting.

## Public release gates
Follow sections 37 through 48 of CodeVthManvya.txt. Required before launch are a supported production persistence and identity stack, restore drills, tenant and payment reconciliation, audited execution, HTTPS, managed secrets, alerts, load and accessibility validation, privacy review and a staging pilot. No public deployment has taken place.
