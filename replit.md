# NOC AI Agent Platform

A production-ready full-stack Network Operations Center (NOC) AI Agent Platform featuring multi-LLM support, visual workflow automation, RBAC, Active Directory integration, and network security operations.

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
  integrations-openai-ai-server/   # OpenAI integration wrapper
  integrations-anthropic-ai/       # Anthropic Claude integration wrapper
  integrations-gemini-ai/          # Google Gemini integration wrapper
```

### Frontend (noc-dashboard)
- **React + Vite** with TypeScript
- **Tailwind CSS v4** with 6-theme system (cyan/blue/green/amber/purple/light)
- **Wouter** for routing
- **@tanstack/react-query** for server state
- **framer-motion** for animations
- **Recharts** for dashboard charts
- **react-markdown** for AI message rendering
- **@xyflow/react** for visual workflow builder (N8N-style)
- **Replit Auth (OIDC)** via `@workspace/replit-auth-web`
- Custom `useAiStream` hook for SSE streaming from AI chat

### Backend (api-server)
- **Express.js** with TypeScript, bundled via esbuild
- **Drizzle ORM** with PostgreSQL
- **Replit Auth** with session management (cookie-based)
- **Multi-LLM streaming**: OpenAI, Anthropic Claude, Google Gemini
- **Workflow execution engine** with topological sort and SSE streaming
- Device command simulation (realistic CLI responses)
- Network security operation simulation (firewall rules, routes, NAT, ACL, VPN)

### Database Schema
- `users` - Replit OIDC user records (with role, authSource, adUserId)
- `sessions` - Session storage for auth
- `devices` - Network devices inventory with cloud provider support
- `device_commands` - Command execution history per device
- `conversations` - AI chat sessions (with model field)
- `messages` - Individual AI chat messages
- `playbooks` - Automation playbook definitions
- `playbook_runs` - Playbook execution history
- `workflows` - Visual workflow definitions (nodes/edges JSON)
- `workflow_runs` - Workflow execution history with node results
- `ad_config` - Active Directory/LDAP configuration (singleton)

## API Endpoints

### Auth
| Method | Path | Description |
|--------|------|-------------|
| GET | /api/auth/user | Current authenticated user (with role) |
| GET | /api/login | Initiate OIDC login |
| GET | /api/callback | OIDC callback handler |
| GET | /api/logout | Logout |

### Devices
| Method | Path | Description |
|--------|------|-------------|
| GET | /api/devices | List all devices |
| POST | /api/devices | Create device |
| GET | /api/devices/:id | Get device details |
| PUT | /api/devices/:id | Update device |
| DELETE | /api/devices/:id | Delete device |
| GET | /api/devices/:id/status | Get simulated device status |
| GET | /api/devices/:id/commands | List command history |
| POST | /api/devices/:id/commands | Run a CLI command (simulated) |

### AI Chat (Multi-LLM)
| Method | Path | Description |
|--------|------|-------------|
| GET | /api/openai/models | List available LLM models |
| GET | /api/openai/conversations | List AI conversations |
| POST | /api/openai/conversations | Create conversation (with model) |
| GET | /api/openai/conversations/:id | Get conversation + messages |
| DELETE | /api/openai/conversations/:id | Delete conversation |
| GET | /api/openai/conversations/:id/messages | List messages |
| POST | /api/openai/conversations/:id/messages | Send message (SSE streaming, model param) |

### Workflows
| Method | Path | Description |
|--------|------|-------------|
| GET | /api/workflows | List user's workflows |
| GET | /api/workflows/templates | Get built-in security templates |
| POST | /api/workflows | Create workflow |
| GET | /api/workflows/:id | Get workflow |
| PUT | /api/workflows/:id | Update workflow |
| DELETE | /api/workflows/:id | Delete workflow |
| POST | /api/workflows/:id/run | Execute workflow (SSE streaming) |
| GET | /api/workflows/:id/runs | List execution history |

### Automation (Playbooks)
| Method | Path | Description |
|--------|------|-------------|
| GET | /api/playbooks | List playbooks |
| POST | /api/playbooks | Create playbook |
| PUT | /api/playbooks/:id | Update playbook |
| DELETE | /api/playbooks/:id | Delete playbook |
| POST | /api/playbooks/:id/run | Run playbook against device |
| GET | /api/playbook-runs | Get execution history |

### Admin (Admin-only)
| Method | Path | Description |
|--------|------|-------------|
| GET | /api/users | List all users |
| PATCH | /api/users/:id/role | Update user role |
| DELETE | /api/users/:id | Delete user |
| GET | /api/admin/ad-config | Get AD/LDAP configuration |
| PUT | /api/admin/ad-config | Update AD/LDAP configuration |
| POST | /api/admin/ad-config/test | Test AD/LDAP connection |

## Features

### Multi-LLM AI Chat
- **10 models** across 3 providers: GPT-4o, GPT-4o Mini, GPT-4 Turbo, Claude Sonnet 4.6, Claude Opus 4.6, Claude Haiku 4.5, Gemini 3.1 Pro, Gemini 3 Flash, Gemini 2.5 Pro, Gemini 2.5 Flash
- Model picker dropdown in AI chat header, grouped by provider
- Per-conversation model stored in DB, shown in sidebar
- Streaming SSE responses from all three providers
- Device context injection + command execution grounding
- NOC-specialized system prompt

### Visual Workflow Builder (N8N-style)
- **React Flow** drag-and-drop canvas with dark theme
- **12 node types**: Trigger, CLI Command, Firewall Rule, ACL Entry, Static Route, NAT Rule, Policy Object, Interface Config, VPN Tunnel, Condition, AI Analysis, HTTP Request, Notify, End
- **6 built-in templates**: Block Malicious IP, Add Static Route, Emergency Lockdown, AI Threat Analysis, NAT Rule, VPN Tunnel
- Right panel: per-node configuration editor
- Execution engine with topological sort, SSE streaming, per-node results
- AI analysis integration in workflow nodes
- Save/load user workflows to database

### Network Security Operations
- Firewall rules (allow/deny, vendor-adaptive: Cisco/Palo Alto/Fortinet)
- Static route management with metric
- NAT rules (Source NAT/Destination NAT)
- ACL entries on named access lists
- Policy objects (address/service/zone/host)
- Interface configuration (IP/mask/VLAN/shutdown)
- Site-to-site VPN tunnels (IKEv1/v2, AES-256, SHA256)

### RBAC (Role-Based Access Control)
- 3 roles: **Admin**, **Operator**, **Viewer**
- First user to login automatically becomes Admin
- Admin-only routes: requireAdmin middleware
- Admin nav section visible only to admins
- Users & Permissions page: manage roles, audit info

### Active Directory Integration
- Full LDAP/LDAPS configuration (server, port, Base DN, Bind DN)
- TLS toggle, enable/disable toggle
- Live connection test via ldapjs
- Admin Settings page with full form

### 6-Theme Color System
- **NOC Cyan** (default), **NOC Blue**, **Matrix Green**, **NOC Amber**, **NOC Purple**, **Light**
- CSS custom properties via `data-theme` on `<html>`
- ThemeContext with localStorage persistence
- Theme picker in sidebar footer

### Cloud Provider Support
- 30+ cloud providers across 6 groups in device form
- Stored in `cloudProvider` column in devices table

### Authentication
- Replit OIDC single-sign-on
- Session management with database-backed sessions
- Protected routes redirect to login
- First user auto-promoted to admin

## Design

- **Theme**: Dark NOC aesthetic — deep slate background, cyan (#00CCCC) accents
- **Fonts**: Inter (sans), Rajdhani (display/headings), JetBrains Mono (mono/terminal)
- **6 Themes**: data-theme attribute on html element drives all CSS variables
- **Animations**: Framer Motion page transitions, pulsing status indicators

## Environment Variables

- `DATABASE_URL` - PostgreSQL connection string (auto-provisioned)
- `AI_INTEGRATIONS_OPENAI_BASE_URL` - OpenAI proxy base URL (auto via Replit AI integration)
- `AI_INTEGRATIONS_OPENAI_API_KEY` - OpenAI proxy API key (auto via Replit AI integration)
- `AI_INTEGRATIONS_ANTHROPIC_BASE_URL` - Anthropic proxy base URL (auto via Replit AI integration)
- `AI_INTEGRATIONS_ANTHROPIC_API_KEY` - Anthropic proxy API key (auto via Replit AI integration)
- `AI_INTEGRATIONS_GEMINI_BASE_URL` - Gemini proxy base URL (auto via Replit AI integration)
- `AI_INTEGRATIONS_GEMINI_API_KEY` - Gemini proxy API key (auto via Replit AI integration)
- `REPL_ID` - Replit ID (auto)
- `ISSUER_URL` - OIDC issuer (defaults to https://replit.com/oidc)
- `PORT` - Port for each artifact (auto-assigned)
- `BASE_PATH` - Base path for Vite (auto-assigned)
