# NOC AI Agent Platform

A full-stack Network Operations Center (NOC) AI Agent Platform where NOC engineers can log in, manage network security devices (on-premises and cloud), interact with an AI agent, and run automated playbooks for configuration, troubleshooting, and monitoring.

## Architecture

### Monorepo Structure (pnpm workspaces)

```
artifacts/
  api-server/       # Express API backend (port 8080)
  noc-dashboard/    # React + Vite frontend (dynamic port via PORT env)
  mockup-sandbox/   # Vite component preview server (port 8081)
lib/
  api-spec/         # OpenAPI YAML specification
  api-zod/          # Generated Zod schemas (from OpenAPI spec)
  api-client-react/ # Generated React Query hooks (from OpenAPI spec)
  db/               # Drizzle ORM + PostgreSQL schema
  replit-auth-web/  # Replit OIDC auth hooks (useAuth, login, logout)
  integrations-openai-ai-server/ # OpenAI integration wrapper
```

### Frontend (noc-dashboard)
- **React + Vite** with TypeScript
- **Tailwind CSS v4** with dark NOC theme (deep slate + cyan accents)
- **Wouter** for routing
- **@tanstack/react-query** for server state
- **framer-motion** for animations
- **Recharts** for dashboard charts
- **react-markdown** for AI message rendering
- **Replit Auth (OIDC)** via `@workspace/replit-auth-web`
- Custom `useAiStream` hook for SSE streaming from AI chat

### Backend (api-server)
- **Express.js** with TypeScript, bundled via esbuild
- **Drizzle ORM** with PostgreSQL
- **Replit Auth** with session management (cookie-based)
- **OpenAI** streaming chat via Replit's AI integration (`gpt-4o`)
- Device command simulation (realistic CLI responses)

### Database Schema
- `users` - Replit OIDC user records
- `sessions` - Session storage for auth
- `devices` - Network devices inventory (type/protocol/status enums)
- `device_commands` - Command execution history per device
- `conversations` - AI chat conversation sessions
- `messages` - Individual AI chat messages

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/auth/user | Current authenticated user |
| GET | /api/login | Initiate OIDC login |
| GET | /api/callback | OIDC callback handler |
| GET | /api/logout | Logout |
| GET | /api/devices | List all devices |
| POST | /api/devices | Create device |
| GET | /api/devices/:id | Get device details |
| PUT | /api/devices/:id | Update device |
| DELETE | /api/devices/:id | Delete device |
| GET | /api/devices/:id/status | Get simulated device status |
| GET | /api/devices/:id/commands | List command history |
| POST | /api/devices/:id/commands | Run a CLI command (simulated) |
| GET | /api/openai/conversations | List AI conversations |
| POST | /api/openai/conversations | Create conversation |
| GET | /api/openai/conversations/:id | Get conversation + messages |
| DELETE | /api/openai/conversations/:id | Delete conversation |
| GET | /api/openai/conversations/:id/messages | List messages |
| POST | /api/openai/conversations/:id/messages | Send message (SSE streaming) |

## Features

### Authentication
- Replit OIDC single-sign-on
- Session management with database-backed sessions
- Protected routes redirect to login

### Device Inventory
- Device types: firewall, router, switch, access_point, load_balancer, ids_ips, other
- Protocols: ssh, telnet, api, snmp
- Status: online, offline, unknown
- Full CRUD with search/filter
- 8 pre-seeded devices for demonstration

### Device Details & CLI Terminal
- Simulated CLI command execution
- Realistic responses for: show version, show interfaces, show ip route, show cpu, show memory, ping, traceroute
- Command history per device

### AI NOC Operator
- Streaming chat powered by OpenAI gpt-4o
- NOC-specialized system prompt with network engineering expertise
- Device context injection (select a device to give AI context)
- Multiple conversation sessions
- Markdown rendering for AI responses

### Dashboard
- Real-time device status overview
- Device distribution chart
- Attention required panel (offline/unknown devices)

## Design

- **Theme**: Dark NOC aesthetic — deep slate background, cyan (#00CCCC) accents
- **Fonts**: Inter (sans), Rajdhani (display/headings), JetBrains Mono (mono/terminal)
- **Custom utilities**: `glass-panel`, `glow-border`, `terminal-text`, `terminal-panel`
- **Animations**: Framer Motion page transitions, pulsing status indicators

## Development

```bash
# Install dependencies
pnpm install

# Push database schema
pnpm --filter @workspace/db run push

# Start all workflows (in Replit, run button starts all)
# API server: artifacts/api-server/
# Frontend: artifacts/noc-dashboard/
```

## Environment Variables

- `DATABASE_URL` - PostgreSQL connection string (auto-provisioned)
- `AI_INTEGRATIONS_OPENAI_BASE_URL` - OpenAI proxy base URL (auto via Replit AI integration)
- `AI_INTEGRATIONS_OPENAI_API_KEY` - OpenAI proxy API key (auto via Replit AI integration)
- `REPL_ID` - Replit ID (auto)
- `ISSUER_URL` - OIDC issuer (defaults to https://replit.com/oidc)
- `PORT` - Port for each artifact (auto-assigned)
- `BASE_PATH` - Base path for Vite (auto-assigned)
