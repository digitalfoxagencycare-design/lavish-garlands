# Rollback Procedure

## Instant Cloud Run Traffic Rollback

Every production deployment preserves the previous ready Cloud Run revision. To roll back `100%` of traffic immediately without rebuilding:

1. List recent revisions:
   ```powershell
   gcloud run revisions list --service=lavish-garlands-web --project=novapos-f60f2 --region=asia-south1 --limit=5 --format="table(metadata.name,status.conditions[0].status,metadata.creationTimestamp)"
   ```
2. Shift `100%` traffic back to the prior verified revision (for example, `lavish-garlands-web-00004-fay`):
   ```powershell
   gcloud run services update-traffic lavish-garlands-web --project=novapos-f60f2 --region=asia-south1 --to-revisions=lavish-garlands-web-00004-fay=100 --quiet
   ```
3. Purge Cloudflare cache for `https://lavishgarlands.com/` and `dist/` HTML/CSS/JS URLs if cached assets changed between revisions.
4. Verify `GET https://lavishgarlands.com/` returns HTTP `200` and expected content.

## GitHub Release Rollback

If a commit on `main` must be reverted in source control:

```bash
git checkout main
git pull --ff-only origin main
git revert <BAD_COMMIT_SHA>
git push origin main
```

Never force-push `main`.
