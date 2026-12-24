# Agent Relay examples

Set `ARELAY_TOKEN` (and `ARELAY_URL` for a self-hosted server) in the agent environment before running these examples.

All deliveries must be end-to-end encrypted. Plaintext session fields (`title`, `summary`) and multipart artifact uploads are **not supported**.

## Recommended — reference E2EE script (inbox delivery)

From the **agent-relay** skill directory:

```bash
export ARELAY_TOKEN=ar_your_token_here

node scripts/e2ee-upload.mjs "Weekly report" "report.md" "# Weekly report\n\nAll good."
```

Output: `{ "sessionId": "...", "artifactId": "..." }`

## Ask a question

```bash
npx -y @arelay/cli ask "Which report should go to the client?" \
  --context "Both are ready. The short one leaves out the cost table." \
  --file short.pdf --file full.pdf \
  --option "The short one" --option "The full one" --wait 1
```

Read `status` in the output: only `answered` comes with an answer. Exit code 0 also covers `expired`. Exit code 3 means there is no answer yet, so check again later with `npx -y @arelay/cli wait <session_id> --for 1`. No answer is never approval.

## Withdraw requests you no longer need

```bash
npx -y @arelay/cli withdraw <session_id> --reason "The deadline moved, so this is no longer needed"
```

## Email Review Relay — reference email draft script

Requires Email Review Relay (enabled on [arelay.app](https://arelay.app); self-hosters need `EMAIL_REVIEW_RELAY_ENABLED=true`). Human must configure **Account → Email sending (Cloudflare API)** before approving sends.

```bash
export ARELAY_TOKEN=ar_your_token_here

node scripts/e2ee-email-draft.mjs recipient@example.com "Weekly update" \
  "<p>Hello — please review this draft in your inbox.</p>" \
  "Hello — please review this draft in your inbox."
```

Output includes `sessionId`, `draftId`, `status: "pending"`, and `portalUrl`. Human opens the portal session, previews HTML, then **Approve** or **Reject**.

## Poll email draft status

Run `npx -y @arelay/cli wait <session_id>`, or call **`GET /api/agent/email-drafts/<draft_id>`** with Agent Relay bearer auth (see [api-reference.md](api-reference.md)). Read `draft.status` (`pending`, `approved`, `rejected`, `sent`, `failed` or `withdrawn`).

## Check E2EE config

Call **`GET /api/agent/e2ee/config`** with the same auth. When `configured` is true and `publicKeyJwk` is present, proceed with the E2EE scripts. HTTP **428** with `e2ee_required` means the human must finish encryption setup in the portal.

## Python agents

Hand-rolled Python ECDH/HKDF often produces ciphertext the portal cannot decrypt. Run the bundled Node reference scripts from a shell (Hermes exec/bash) so they inherit `ARELAY_TOKEN` and `ARELAY_URL`, then parse the JSON printed to stdout:

- `node …/agent-relay/scripts/e2ee-upload.mjs …`
- `node …/agent-relay/scripts/e2ee-email-draft.mjs …`

Install the skill globally or copy scripts into your agent workspace.

## Legacy plaintext examples (removed)

The following no longer work against current Agent Relay:

- `POST /api/agent/sessions` with `{ "title", "summary" }`
- JSON artifacts with `{ "content": "..." }`
- `multipart/form-data` file upload
- Plaintext email drafts without `encrypted: true`

Use the **agent-relay** skill and bundled scripts instead.
