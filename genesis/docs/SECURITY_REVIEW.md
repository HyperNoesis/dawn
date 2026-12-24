# Genesis Security Review

## Scope

Repository source, migrations, Edge/server boundaries, browser storage, DOM injection points, service workers, workflows, and integration configuration were reviewed to the extent available from the checkout.

## Confirmed strengths

- Repository workflow permissions are least-privilege read-only for existing editor workflows.
- Unit security checks cover unsafe DOM sinks and injected names where present.
- Several provider/configuration paths use text-only or escaped rendering for user-authored names.
- The service-worker and secret-handling lint areas are covered by static and unit checks.

## Confirmed or unresolved findings

No real credential values were copied or printed. External secret rotation and account changes were not performed.

| Severity | Finding | Evidence / status |
|---|---|---|
| High (unverified) | Supabase RLS, security-definer grants, and Edge authorization require live-policy verification. | Schema/migrations exist; live environment and credentials unavailable. |
| High (unverified) | Payment entitlement enforcement is external-server-dependent. | No live payment account or signed verification evidence used. |
| Medium (unverified) | Production CORS, CSP, cache, and upload limits vary by deployed configuration. | Static headers/configuration reviewed; live deployment not changed. |
| Medium (unverified) | Service-worker caching of user media/project data needs independent browser lifecycle verification. | Unit cache tests exist; real offline/device verification pending. |
| Medium | Browser fixture could expose only deterministic mock media in tests. | No production secrets or credentials in test fixtures. |

## Secrets and history

No secret values were reproduced in reports or commits. Any actual exposure requires dedicated history/secret-scanning verification and credential-owner remediation without automatic rotation.

## Recommended evidence for closure

- Live Supabase policy tests for owner-only project/media access.
- Signed Edge Function requests and negative authorization tests.
- Live payment webhook and entitlement replay tests.
- Browser CSP/CORS/header verification against the deployed non-production environment.
- Malware/type/size validation tests for every upload boundary.
