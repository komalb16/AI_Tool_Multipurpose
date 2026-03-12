# Workflow Engine — Backend

A minimal, production-architected AI workflow execution engine.
**100% free to run** — uses Ollama for local LLM inference.

## Stack
- **NestJS** — HTTP server + dependency injection
- **TypeScript** — strict types throughout
- **Ollama** — free, local LLM (no API keys, no cost)

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Install Ollama (one-time, free)
```bash
# macOS / Linux
curl -fsSL https://ollama.com/install.sh | sh

# Windows: download from https://ollama.com/download
```

### 3. Pull a model (one-time)
```bash
ollama pull llama3.2        # ~2GB, fast, great for most tasks
# or
ollama pull mistral         # great alternative
ollama pull phi3:mini       # very small, runs on any machine
```

### 4. Start the engine
```bash
npm run start:dev           # dev mode with hot reload
# or
npm run start               # production mode
```
Server starts on **http://localhost:4000**

---

## API

### POST /run-workflow
Execute a workflow graph.

**Request body:**
```json
{
  "nodes": [
    { "id": "n1", "type": "input",      "config": { "text": "Your question here" } },
    { "id": "n2", "type": "llm-prompt", "config": { "prompt": "Answer: {{text}}", "model": "llama3.2" } },
    { "id": "n3", "type": "output",     "config": { "label": "answer" } }
  ],
  "edges": [
    { "id": "e1", "source": "n1", "target": "n2" },
    { "id": "e2", "source": "n2", "target": "n3" }
  ]
}
```

**Response:**
```json
{
  "status": "success",
  "output": {
    "answer": { "text": "Paris is the capital of France." },
    "text": "Paris is the capital of France."
  },
  "nodes": [
    { "nodeId": "n1", "nodeType": "input",      "status": "success", "output": { "text": "Your question here" }, "durationMs": 1 },
    { "nodeId": "n2", "nodeType": "llm-prompt", "status": "success", "output": { "text": "Paris...", "model": "llama3.2", "prompt": "Answer: Your question here" }, "durationMs": 842 },
    { "nodeId": "n3", "nodeType": "output",     "status": "success", "output": { "answer": {...}, "text": "Paris..." }, "durationMs": 0 }
  ],
  "totalDurationMs": 844
}
```

### GET /node-types
Returns all registered node types.

### GET /health
Liveness check.

---

## Test with curl
```bash
curl -X POST http://localhost:4000/run-workflow \
  -H "Content-Type: application/json" \
  -d @test-payload.json
```

---

## Adding a new node type

It's three steps:

**1. Create the handler** (`src/nodes/my-node.node.ts`):
```typescript
import { INodeHandler, NodeInputs, NodeOutput } from '../interfaces/node.interface';

export class MyNode implements INodeHandler {
  readonly nodeType = 'my-node';  // unique type string

  async execute(inputs: NodeInputs, config: Record<string, unknown>): Promise<NodeOutput> {
    // inputs: outputs from upstream nodes { [nodeId]: { ...output } }
    // config: this node's configuration from the workflow definition
    const text = (inputs['upstream-id'] as any)?.text ?? '';
    return { result: text.toUpperCase() };
  }
}
```

**2. Register it** in `src/registry/node-registry.ts`:
```typescript
import { MyNode } from '../nodes/my-node.node';

// Inside onModuleInit():
this.register(new MyNode());
```

**3. Use it in a workflow:**
```json
{ "id": "n2", "type": "my-node", "config": {} }
```

That's it. No changes to the compiler, runner, or controller.

---

## Prompt interpolation

In `llm-prompt` config, use `{{variable}}` to inject upstream values:

```json
{ "prompt": "Translate to French: {{text}}" }
```

Or reference a specific node + field:
```json
{ "prompt": "Compare: {{node-a.text}} vs {{node-b.text}}" }
```

---

## Project structure
```
src/
├── interfaces/
│   └── node.interface.ts      ← INodeHandler + all shared types
├── registry/
│   └── node-registry.ts       ← register + lookup handlers
├── compiler/
│   └── dag-compiler.ts        ← graph → topological sort + cycle detection
├── runner/
│   └── dag-runner.ts          ← executes compiled DAG node by node
├── nodes/
│   ├── input.node.ts          ← passes config as output
│   ├── llm-prompt.node.ts     ← calls Ollama
│   └── output.node.ts         ← collects + formats final output
├── workflow/
│   ├── workflow.service.ts    ← orchestrates compile + run
│   └── workflow.controller.ts ← HTTP endpoints
├── app/
│   └── app.module.ts          ← NestJS module wiring
└── main.ts                    ← bootstrap
```
