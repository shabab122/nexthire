# SSLCOMMERZ billing and local Ollama feedback

## Local payment demo

`BILLING_MODE=demo` is the development default. Company owners/managers can create an order, then choose a simulated success/failure/cancellation. No money is charged, no payment contact information is required and no provider request is made. Production explicitly refuses demo mode. `BILLING_MODE=off` disables purchases and leaves all earlier job/application tools available.

Demo benefits are kept in the development database; do not use a production database for simulations. The release contains no merchant credentials.

## SSLCOMMERZ BDT integration

Use your own SSLCOMMERZ sandbox store first. In private `server/.env`, configure:

```dotenv
BILLING_MODE=sslcommerz_sandbox
PUBLIC_API_URL=https://api.your-domain.example
APP_URL=https://your-domain.example
CLIENT_URL=https://your-domain.example
SSLCOMMERZ_STORE_ID=your-sandbox-store-id
SSLCOMMERZ_STORE_PASSWORD=your-sandbox-store-password
PROMOTION_PRICE_BDT=499
SUBSCRIPTION_PRICE_BDT=999
```

Replace example origins and credentials. If the API serves the frontend, all three origins may be the same. Use exact origins without a trailing slash. SSLCOMMERZ must be able to reach the public HTTPS API. The sandbox/live credentials are separate; live mode is `sslcommerz_live` after merchant approval and your own end-to-end validation. The example prices are local development values, not provider prices or a business recommendation. Set your own explicit whole-BDT amount between 10 and 500000 for each product.

Company owners/managers must verify their account email before provider checkout. The app sends their genuine billing name/email/address/city/postcode/country/phone as required by the provider. It does not collect card details. Checkout is hosted on a validated HTTPS `sslcommerz.com` URL. TLS verification stays enabled, redirects during server API calls are refused, and provider responses are bounded.

The server creates the transaction reference, amount in integer paisa, currency BDT, immutable product snapshot and merchant mode. Digital-product initiation uses `product_profile=non-physical-goods`, `shipping_method=NO` and `emi_option=0`. The server registers:

- POST `/api/billing/provider/ipn`
- POST `/api/billing/provider/success`
- POST `/api/billing/provider/fail`
- POST `/api/billing/provider/cancel`

These provider routes accept form bodies, validate the provider signature and make an authoritative server validation/query request. They are narrowly excluded from browser Origin checks because IPN is server-to-server; they have their own limits. A GET return only redirects the browser and cannot activate anything.

Authoritative validation requires VALID/VALIDATED, the exact transaction, BDT currency/amount and consistent currency fields. Store net proceeds after fees are not used as the purchase amount. Risk level 0 activates; risk level 1 remains on hold for Admin → Payment review. Unrecognised or mismatched results do not grant benefits. A transaction query can discover a validation reference, but that reference must still pass the validation API. Duplicate callbacks do not duplicate entitlements; a later failure never downgrades a confirmed paid order. Pending orders are rechecked by the activity worker in bounded batches while the configured provider mode is active.

Test with your merchant sandbox: successful payment, cancellation, failure, delayed/duplicate IPN, browser closed after checkout, wrong amount, changed credentials, risk hold and a process interruption during activation. The included automated tests use a contract double, not the actual provider network, merchant credentials or a real charge. Live merchant/payment acceptance is not established by those tests.

## Paid benefit rules

| Product | Benefit | Limits |
| --- | --- | --- |
| Job promotion | Seven additional days of Sponsored placement in newest-first job results | Approved/open company job, deadline must fit the full period; repeated purchases extend from the current promotion end |
| Recruiter Pro | Manually renewed 30-day company pass with three promotion credits | Owner/manager redeems during that pass; next purchase queues after current pass; no automatic debit, unused-credit carryover or proration |

Promotions are labelled separately from administrator Featured curation. Relevance/deadline/salary sorting follows the selected ordering; payment does not alter candidate qualification or job recommendation scoring. Existing posting, application, team, interview and messaging permissions remain available without a purchase.

Activation uses a company lease, unique per-order entitlement and idempotent credit reference. A crash after saving a credit/order but before its job projection can be repaired by the worker. Paid but temporarily ineligible promotion orders show activation pending and retry once eligible. Monitor these orders and contact the payer if the service cannot be fulfilled.

Refunds, chargebacks, rejected risk cases, tax invoices and disputes require merchant/operator support. This release does not initiate refunds or automatically reverse already activated services. Record an admin review note before approving a provider-risk hold. Do not approve a service if the merchant requires a refund; handle that through your SSLCOMMERZ merchant account and support process.

## Local Ollama setup

Install Ollama from its official site on the same computer/server as the API. Follow your OS instructions and start its local service. Pull the default model once:

```bash
ollama pull qwen2.5:1.5b
```

If the service is not already running under the installer/service manager:

```bash
ollama serve
```

Run it in its own terminal/service. Do not run a second instance on an already used port. The default app settings are:

```dotenv
OLLAMA_ENABLED=true
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen2.5:1.5b
OLLAMA_TIMEOUT_MS=45000
```

`OLLAMA_MODEL` can point to a model you have installed that supports the chat/JSON-schema request. Review its licence, memory needs and Bangla quality yourself. The selected model's actual quality or speed is not guaranteed by this release. There is no cloud AI API key or per-call cloud charge from this integration; hardware, hosting and electricity still cost money. Model download requires network access.

With Docker, `127.0.0.1` refers to the API container. Use a private, reachable Ollama service hostname/address for that deployment. Do not expose an unauthenticated Ollama port to the public internet. An administrator-controlled remote base URL can transmit CV writing text to that server; candidates are told the configured AI server receives it. Keep this service trusted and local/private.

In Candidate → CV builder & feedback, save the draft, optionally paste a target job description, select English/Bangla, and opt into Use local Ollama AI for that request. The API posts to `/api/chat` with `stream=false`, a strict JSON schema and a 45-second default timeout. The structured writing payload omits top-level name/contact email/phone/location/website. Narrative sections, job descriptions and career entries may themselves contain personal details; the user should review what they include. Input is treated as untrusted content and output is schema/size bounded. Opt-in is per request, not a background scan.

Basic checklist works without AI. Disabled/offline/timeout/malformed/oversized AI output returns a clearly labelled basic result. Basic checklist wording is English; the English/Bangla selector requests the local model's response language. Review history is private to the candidate, limited to the latest ten on screen, retained for up to 90 days, and can be deleted through the API.

Suggestions do not edit the profile, submit applications or rank people. The candidate can explicitly copy a suggested summary into the draft and save it after checking the facts. Avoid invented skills, dates or metrics. A valid JSON response is not evidence of factual or hiring accuracy.

## Primary integration references

- SSLCOMMERZ developer documentation: https://sandbox-gw.sslcommerz.com/docs/
- SSLCOMMERZ validation: https://sandbox-gw.sslcommerz.com/doc/v4/order-validation.html
- SSLCOMMERZ transaction query: https://sandbox-gw.sslcommerz.com/doc/v4/order-query.html
- Ollama chat API: https://docs.ollama.com/api/chat
- Ollama structured output: https://docs.ollama.com/capabilities/structured-outputs
- Model family/variants: https://ollama.com/library/qwen2.5
- PDFKit text/font documentation: https://pdfkit.org/docs/text.html
