# Deployment Guide

## Production Target

- **Project ID:** `novapos-f60f2`
- **Region:** `asia-south1`
- **Cloud Run Service:** `lavish-garlands-web`
- **Runtime Service Account:** `lavish-runtime@novapos-f60f2.iam.gserviceaccount.com`
- **Artifact Registry:** `asia-south1-docker.pkg.dev/novapos-f60f2/cloud-run-source-deploy/lavish-garlands-web`
- **Custom Domain:** `https://lavishgarlands.com` (via Cloudflare Worker `lavish-garlands-proxy`)

## Safe Production Deployment Workflow

Every release follows an immutable-digest, staged-revision rollout:

1. Ensure `main` is clean and all `CI` checks pass.
2. Record the active production revision and traffic split:
   ```powershell
   gcloud run services describe lavish-garlands-web --project=novapos-f60f2 --region=asia-south1 --format="json(status.latestReadyRevisionName,status.traffic)"
   ```
3. Build and push the container image tagged with the Git commit SHA via Cloud Build:
   ```powershell
   $CommitSha = git rev-parse HEAD
   $ImageTag = "asia-south1-docker.pkg.dev/novapos-f60f2/cloud-run-source-deploy/lavish-garlands-web:$CommitSha"
   gcloud builds submit . --project=novapos-f60f2 --region=asia-south1 --tag=$ImageTag --quiet
   ```
4. Resolve the immutable `@sha256:...` digest:
   ```powershell
   $Digest = gcloud artifacts docker images describe $ImageTag --project=novapos-f60f2 --format="value(image_summary.digest)"
   $ImageRef = "asia-south1-docker.pkg.dev/novapos-f60f2/cloud-run-source-deploy/lavish-garlands-web@$Digest"
   ```
5. Deploy a zero-traffic tagged revision:
   ```powershell
   $RelTag = "rel-" + $CommitSha.Substring(0, 7)
   gcloud run deploy lavish-garlands-web --project=novapos-f60f2 --region=asia-south1 --image=$ImageRef --service-account=lavish-runtime@novapos-f60f2.iam.gserviceaccount.com --port=8080 --allow-unauthenticated --min-instances=0 --max-instances=3 --no-traffic --tag=$RelTag --quiet
   ```
6. Smoke-test the tagged revision URL (`GET /`, `/health`, `/css/main.css`, `/js/main.js`, `/images/lavish-logo.webp`, `POST /api/delivery/quote` returning `503`).
7. Promote `100%` traffic to the verified revision while keeping the previous revision for rollback:
   ```powershell
   gcloud run services update-traffic lavish-garlands-web --project=novapos-f60f2 --region=asia-south1 --to-revisions="<NEW_REVISION>=100" --quiet
   ```
8. Purge affected Cloudflare cache URLs and verify `https://lavishgarlands.com/`.

## Workload Identity Federation (Automated CD Prerequisites)

`.github/workflows/deploy.yml` uses passwordless Workload Identity Federation (`google-github-actions/auth@v2`). To enable automated pushes on `main`:

1. Create a Workload Identity Pool and OIDC Provider for `https://token.actions.githubusercontent.com` restricted to `digitalfoxagencycare-design/lavish-garlands`.
2. Create a least-privilege `github-deployer` service account with `roles/run.admin`, `roles/cloudbuild.builds.editor`, `roles/artifactregistry.writer`, and `roles/iam.serviceAccountUser` on `lavish-runtime`.
3. Configure GitHub `production` environment variables (`GCP_PROJECT_ID`, `GCP_WIF_PROVIDER`, `GCP_DEPLOYER_SA`, `GCP_RUNTIME_SA`, `CLOUDFLARE_ZONE_ID`) and secret (`CLOUDFLARE_API_TOKEN` scoped to `Zone:Cache Purge` for `lavishgarlands.com`).
