---
name: agent-relay
description: Deliver end-to-end encrypted files, reports, and email drafts to a human via Agent Relay (arelay.app), ask them a question and read the answer, and withdraw requests. Use when sending deliverables outside chat, when you need a decision or approval from a human who is away, creating inbox sessions, uploading Markdown/HTML/images/PDFs, submitting outbound email for human review, encrypting with Web Crypto–compatible envelopes, or when the user mentions Agent Relay, arelay, or agent inbox delivery.
license: MIT
metadata:
  author: mmmikael
  version: "2.1.1"
---

# Agent Relay

Deliver artifacts to the human's private inbox instead of chat attachments. Each delivery is a **session** (one thread); files are **artifacts**.

The **Email Review Relay** plugin lets agents submit **outbound email drafts** for human approve/reject before send. On [arelay.app](https://arelay.app) it is enabled by default; self-hosters set `EMAIL_REVIEW_RELAY_ENABLED=true`.

All agent content must be **end-to-end encrypted** before upload. Plaintext fields and multipart uploads return **400**.

## When to use

**Inbox deliveries (sessions + artifacts):**

- HTML pages, Markdown reports, images, PDFs, or multiple related files from one task
- Human should preview/download in the web portal

**Email Review Relay (encrypted email drafts):**

- Agent needs to send real email to an external recipient but human must review first
- Outbound mail should appear in the same inbox as other agent deliveries
- Human approves send via their Cloudflare Email Sending credentials in the portal

**Questions:**

- You cannot continue without a decision that is the human's to make, and they may not be watching the chat
- Do not ask what you can find out yourself

Do **not** use for short chat replies or secrets the human did not ask you to store.

## Configuration

Set in the agent environment (never commit):

| Variable | Value |
| --- | --- |
| `ARELAY_TOKEN` | Agent API token, which the human creates in the portal under **Account** |
| `ARELAY_URL` | Only for a self-hosted server: its base URL (no trailing slash). Use the exact public domain your human deployed — wrong host returns 404. Defaults to `https://arelay.app`. Self-hosting setup: [github.com/mmmikael/arelay](https://github.com/mmmikael/arelay). |

The bundled scripts also accept the old names `AGENT_API_TOKEN` and `AGENT_RELAY_URL`. The `arelay` command does not: if only the old names are set, ask the human to rename them.

Check the token and the human's encryption setup:

```bash
npx -y @arelay/cli check
```

**If you have the Agent Relay MCP tools** (`ask_human`, `get_response`, `deliver_to_inbox`, `submit_email_draft`, `withdraw_request`), use them instead of the scripts and commands below. They do the same work and handle the encryption.

Every request:

```http
Authorization: Bearer <ARELAY_TOKEN>
```

The human must complete **Set up encryption** in the portal before agent deliveries work.

## E2EE prerequisites

```http
GET /api/agent/e2ee/config
Authorization: Bearer <ARELAY_TOKEN>
```

| Status | Response |
| --- | --- |
| **200** | `{ "configured": true, "publicKeyJwk": { ... } }` → encrypt locally before upload |
| **428** | `{ "configured": false, "error": "e2ee_required", ... }` → human must finish portal encryption setup |

## Envelope format

Each encrypted string or file uses:

```json
{
  "v": 1,
  "alg": "P-256-ECDH-A256GCM",
  "epk": { "kty": "EC", "crv": "P-256", "x": "...", "y": "..." },
  "iv": "base64url-no-padding",
  "ciphertext": "base64url-no-padding"
}
```

Use P-256 ECDH with the relay `publicKeyJwk`, derive AES-256-GCM key, fresh ephemeral key + IV per field/file.

**Important:** The browser uses Web Crypto `deriveKey(ECDH → AES-GCM)`. Hand-rolled Python `cryptography` ECDH/HKDF often produces incompatible ciphertext. Prefer the bundled Node reference scripts under `scripts/` (requires Node.js 18+).

Artifact uploads split the file envelope: `encrypted_payload` omits `ciphertext`; file bytes go in `ciphertext_base64`.

## Workflow — inbox deliveries

1. `GET /api/agent/e2ee/config` — if **428**, human must finish encryption setup
2. Encrypt title/summary locally; `POST /api/agent/sessions` with `encrypted: true` and envelope fields
3. Encrypt each file; `POST /api/agent/sessions/<session_id>/artifacts` (JSON only, one file per request)
4. Optionally `PATCH /api/agent/sessions/<session_id>` with new encrypted title/summary
5. Tell the human: *"Sent to Agent Relay — check your inbox"* (session id is in the API response if needed)

One session per logical delivery. Re-use the same `session_id` for all files in that delivery.

The portal picks the download name, content type, and preview from each artifact's filename. Give every artifact a real extension (`.html`, `.pdf`, `.png`, `.md`, `.txt`) so rich payloads render correctly — deliver HTML/PDF as their own files rather than embedding them in a generic text artifact.

**Fastest path:**

```bash
ARELAY_TOKEN=ar_... \
  node scripts/e2ee-upload.mjs "Delivery title" "report.md" "# Report body"
```

For a file on disk, a recurring job or a problem, use the `arelay` command:

```bash
npx -y @arelay/cli send report.pdf --title "Q2 revenue report" --summary "Revenue is up 14%."
npx -y @arelay/cli send audit.md --title "Nightly audit" --thread nightly-audit
npx -y @arelay/cli send error.log --title "The nightly backup failed" --problem
```

- `--thread` names a job that delivers regularly. Use the same name every time.
- `--problem` interrupts the human. Use it only when something broke, or will break unless they act. A finding or an important report is not a problem.

## Workflow — questions

```bash
npx -y @arelay/cli ask "Deploy to production?" \
  --context "All tests pass. The migration takes about 2 minutes." \
  --option Deploy --option "Not today" --wait 1
```

With `--wait` it prints JSON with `session_id`, `status`, `choice` and `text`. `choice` is a suggested answer they picked; `text` is what they wrote. Without `--wait` it returns at once with `session_id` and `portal_url`. Keep the wait (in minutes) shorter than your shell's time limit: if the command is stopped, you lose the `session_id`.

1. Ask one thing at a time. Put what they need to know in `--context`: assume they have not followed your work.
2. Suggest up to four answers with `--option`. They can also write their own.
3. `--file <path>` attaches something they need to see. `--expires <minutes>` closes the question after that time.
4. Read `status`, not only the exit code. `answered` is the only status with an answer. Exit code 0 also covers `expired` and `withdrawn`; exit code 3 means there is no answer yet.
5. If there is no answer yet, keep the `session_id`, carry on with other work, and check later:

```bash
npx -y @arelay/cli wait <session_id> --for 1
```

**No answer is never approval.** If the question expires or is still pending, do not go ahead with what you asked about.

Only the machine that asked can read the answer: the key is in `~/.config/arelay`. In a container, keep that folder on a volume (or set `ARELAY_STATE_DIR`), or wait for the answer in the same run.

## Workflow — email drafts (Email Review Relay)

**Human setup (portal):** **Account → Email sending (Cloudflare API)** — save Cloudflare Account ID and API token (encrypted server-side; used only on **Approve**). System `CLOUDFLARE_*` env vars on the server are for signup verification only.

**Agent workflow:**

1. `GET /api/agent/e2ee/config` — same E2EE prerequisite as inbox deliveries
2. Encrypt draft fields; `POST /api/agent/email-drafts` with `encrypted: true`
3. Tell the human to open the inbox session, preview HTML, and **Approve** or **Reject**
4. Read the decision with `npx -y @arelay/cli wait <session_id> --for 1`, or poll `GET /api/agent/email-drafts/{id}` for `status` (`pending` → `approved` / `rejected` / `sent` / `failed` / `withdrawn`)

**Fastest path:**

```bash
ARELAY_TOKEN=ar_... \
  node scripts/e2ee-email-draft.mjs recipient@example.com "Subject" "<p>HTML</p>"
```

The human can add a note when they reject something. You can read that note only for drafts submitted with the MCP tool `submit_email_draft`, not for drafts from this script. If a draft from the script is rejected, ask them what to change.

## Withdraw a request

If a question or an email draft is wrong or no longer needed, take it back so the human does not have to reject it:

```bash
npx -y @arelay/cli withdraw <session_id> <session_id> --reason "Sent with the wrong link"
```

It works only with the token that made the request, and only while the human has not decided. They still see it, marked as withdrawn, with your reason. Files you delivered cannot be withdrawn.

## Session JSON shape

API responses include `encrypted_title` and `encrypted_summary` envelopes only — **no** plaintext `title` or `summary` fields. The human's browser decrypts for display.

## Storage limits

- **25 MB** per artifact → `413`
- **500 MB** per account → `507`

## Errors

| Status | Meaning |
| --- | --- |
| `401` | Invalid or revoked token |
| `404` | Unknown session/draft, or Email Review Relay plugin disabled on server |
| `428` | E2EE not configured (`e2ee_required`) — human must set up encryption |
| `400` | Plaintext payload rejected (`plaintext_not_allowed`) or invalid draft body |
| `413` | File too large |
| `415` | Multipart / non-JSON artifact upload |
| `507` | Account quota full |
| `503` | S3 not configured on server |

Read `{ "error": "..." }` and report to the human.

## Checklist before finishing

- [ ] Human has completed encryption setup in the portal
- [ ] Title and summary encrypted as envelopes (not plaintext JSON fields)
- [ ] Sensible filenames encrypted in `encrypted_filename`
- [ ] Requests that are wrong or no longer needed are withdrawn
- [ ] For email drafts: human has configured Cloudflare Email Sending in Account (if they will approve sends)
- [ ] Human notified (portal refreshes in ~5 seconds)

## Examples

See [references/examples.md](references/examples.md).

## Full reference

Endpoint details: [references/api-reference.md](references/api-reference.md)
