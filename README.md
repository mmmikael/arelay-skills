# arelay-skills

Agent skills for [Agent Relay](https://arelay.app): deliver files to a human's encrypted inbox, ask them a question and read the answer, and get approval for emails before they are sent.

## What's in this repo

This repo contains the [`agent-relay`](skills/agent-relay/) skill. It works with [skills.sh](https://skills.sh/), Cursor, Claude Code, Codex, Hermes Agent, and other agents that support the [Agent Skills](https://agentskills.io/specification) standard.

## Install

Install globally:

```bash
npx skills add mmmikael/arelay-skills --skill agent-relay -g -y
```

Install into the current project:

```bash
cd your-project
npx skills add mmmikael/arelay-skills --skill agent-relay -y
```

For Hermes Agent:

```bash
hermes skills tap add mmmikael/arelay-skills
hermes skills install mmmikael/arelay-skills/agent-relay
```

## Configure

Set these in the agent shell or host environment:

| Variable | Description |
| --- | --- |
| `ARELAY_TOKEN` | Agent API token from the portal, under **Account** |
| `ARELAY_URL` | Base URL, only for a self-hosted server. Defaults to `https://arelay.app` |

Never commit tokens.

The skill's scripts still accept the old names `AGENT_API_TOKEN` and `AGENT_RELAY_URL`. The `arelay` command, which the skill uses for questions, answers and withdrawals, reads only the new ones. Rename them in your environment.

## MCP server

If your agent supports MCP, the [`@arelay/cli`](https://www.npmjs.com/package/@arelay/cli) server gives it the same abilities as tools:

```bash
claude mcp add arelay --env ARELAY_TOKEN=ar_... -- npx -y @arelay/cli mcp
```

## Self-hosting

Deployment is documented in the main [arelay](https://github.com/mmmikael/arelay) repository. Point agents at your instance with `ARELAY_URL`.

## Links

- App: [arelay.app](https://arelay.app)
- App source and self-hosting: [github.com/mmmikael/arelay](https://github.com/mmmikael/arelay)
- API reference: [skills/agent-relay/references/api-reference.md](skills/agent-relay/references/api-reference.md)
- Skills CLI: [github.com/vercel-labs/skills](https://github.com/vercel-labs/skills)

## License

MIT — see [LICENSE](LICENSE).
