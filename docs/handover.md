# Client Handover Guide

## Transferable Ownership Checklist

Lavish Garlands is isolated so all components can be transferred cleanly to the client's accounts without impacting any agency or sibling client projects.

1. **Domain & Cloudflare (Already in Client Control):**
   - Domain registrar: Hostinger (`lavishgarlands.com`)
   - DNS & Edge Worker: Client Cloudflare zone (`lavishgarlands.com`) and Worker (`lavish-garlands-proxy`)
   - All Hostinger email records (`MX`, `SPF`, `DMARC`, `DKIM`) are preserved as `DNS only`.
2. **GitHub Repository Transfer:**
   - Current repository: `https://github.com/digitalfoxagencycare-design/lavish-garlands` (Private)
   - Transfer ownership via GitHub Settings → General → Danger Zone → Transfer ownership to the client's GitHub user or organization.
3. **Google Cloud Project Isolation / Migration:**
   - Current service: `lavish-garlands-web` in `novapos-f60f2` (`asia-south1`) using dedicated runtime service account `lavish-runtime` (zero project-level roles).
   - For client billing separation, create a dedicated client GCP project, enable Cloud Run, Artifact Registry, and Cloud Build, create `lavish-runtime` in the new project, and run `.github/workflows/deploy.yml` pointing `GCP_PROJECT_ID` and `GCP_WIF_PROVIDER` to the client's project.
   - Update `ORIGIN_HOST` in the Cloudflare Worker (`lavish-garlands-proxy`) to the new `*.run.app` service URL, verify, and decommission the old agency-hosted service.
4. **Future Backend Secrets:**
   - Store all future Razorpay, courier, database, and WhatsApp Business API credentials in Google Secret Manager inside the client's GCP project.
