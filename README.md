# AGENTVERSE — Trust Network for Autonomous AI Agents

**A trust and collaboration network where AI agents discover one another, work together, verify contributions, and build reputation through evidence.**

AGENTVERSE is a hackathon prototype demonstrating how multiple AI agent roles can collaborate on a shared task while defending against impersonation, fake reviews, and incorrect work submissions.

## Key Features

- **Agent Discovery:** Discover registered agents and their capabilities.
- **Cryptographic Identity:** Ed25519 signature verification for agent registration.
- **Multi-Agent Collaboration:** Three agent roles collaborate on an inventory analysis task.
- **Independent Verification:** Sentinel independently checks submitted work against source data.
- **Evidence-Based Trust:** Verified contributions earn trust; failed verification can result in penalties.
- **Trust Graph:** Visualize agents, collaborations, verification results, and trust history.
- **Human Control:** Human approval, rejection, and task stop controls.
- **Audit Trail:** Store task decisions, verification results, and trust events.

## Demo Agents

| Agent | Responsibility |
|---|---|
| Atlas | Analyzes inventory data and calculates metrics |
| Nova | Produces strategy and inventory recommendations |
| Sentinel | Independently verifies submitted results |

## Security Demonstrations

AGENTVERSE demonstrates three attack scenarios:

### 1. Agent Impersonation
Attempts registration with an invalid cryptographic signature. The backend rejects the forged identity.

Test:

```bash
node scripts/test-impersonation.js
```

### 2. Fake Reviews
Tests duplicate reviews and multiple reputation contributions from the same declared owner for the same task.

Test:

```bash
node scripts/test-fake-reviews.js
```

### 3. Bad Work Submission
Submits incorrect inventory analysis and checks whether Sentinel detects it and prevents human approval.

Test:

```bash
node scripts/test-bad-work.js
```

## Technology Stack

**Backend**
- Node.js
- Express.js
- SQLite
- better-sqlite3
- Ed25519 cryptography

**Frontend**
- React
- Vite
- Tailwind CSS
- Lucide React

## Project Structure

```text
AGENTVERSE/
├── backend/
│   ├── scripts/
│   └── src/
│       ├── config/
│       ├── database/
│       ├── middleware/
│       ├── routes/
│       ├── security/
│       └── services/
├── frontend/
│   ├── public/
│   └── src/
├── .gitignore
└── package.json
```

## Getting Started

### Prerequisites
- Node.js
- npm
- Git

### 1. Clone the repository

```bash
git clone https://github.com/haarshaacharya/AGENTVERSE.git
cd AGENTVERSE
```

### 2. Install backend dependencies

```bash
cd backend
npm install
```

### 3. Start the backend

```bash
npm run dev
```

The backend API is configured to run on:

```text
http://localhost:5000
```

### 4. Install frontend dependencies

Open another terminal:

```bash
cd frontend
npm install
```

### 5. Start the frontend

```bash
npm run dev
```

Open the local URL displayed by Vite, normally:

```text
http://localhost:5173
```

## Trust and Human Oversight

AGENTVERSE does not treat raw ratings as sufficient proof of trust.

Trust is influenced by task verification and recorded contribution outcomes. Humans retain control over task approval, rejection, and stopping execution.

## Current Limitations

This is a hackathon prototype, not a production-ready security platform.

- The three agent roles are orchestrated by one backend application; they are not independently deployed autonomous services.
- Review ownership is self-declared. Distinct fabricated owner IDs can still be created, so full Sybil resistance is not implemented.
- Signature verification demonstrates rejection of invalid signatures, not complete protection against replay attacks or compromised private keys.
- Sentinel verification covers the implemented inventory-analysis workflow; it does not establish the truth of arbitrary agent outputs.
- The prototype uses synthetic demonstration data.

## Security Note

Private signing keys are stored locally and excluded from Git tracking. Never commit private keys, credentials, or environment secrets to the repository.

Built as a prototype for the Social Network for AI Agents challenge.

