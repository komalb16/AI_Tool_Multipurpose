import { INodeHandler, NodeInputs, NodeOutput } from '../interfaces/node.interface';

/**
 * LLMPromptNode
 *
 * Calls a local Ollama instance (completely free, runs on your machine).
 * Falls back to a simple echo if Ollama is not running, so the pipeline
 * still works end-to-end without any AI setup.
 *
 * Config shape:
 * {
 *   prompt:      string;   // Template with {{nodeId.key}} or {{key}} interpolation
 *   model?:      string;   // Ollama model name, default: "llama3.2"
 *   system?:     string;   // Optional system prompt
 *   temperature?: number;  // 0.0–2.0, default 0.7
 *   ollamaUrl?:  string;   // Default: http://localhost:11434
 * }
 *
 * Prompt interpolation examples:
 *   "Summarise this: {{text}}"             ← looks for `text` in any upstream output
 *   "Summarise this: {{node-1.text}}"      ← explicit node ID + key
 *   "Answer in {{language}}: {{question}}" ← multiple substitutions
 *
 * Setting up Ollama (one-time, free):
 *   1. Install: https://ollama.com/download
 *   2. Pull a model: ollama pull llama3.2
 *   3. It runs on http://localhost:11434 automatically
 */
export class LLMPromptNode implements INodeHandler {
  readonly nodeType = 'llm-prompt';

  async execute(inputs: NodeInputs, config: Record<string, unknown>): Promise<NodeOutput> {
    const promptTemplate = (config.prompt as string) ?? '';
    const model = (config.model as string) ?? 'llama3.2';
    const systemPrompt = config.system as string | undefined;
    const temperature = (config.temperature as number) ?? 0.7;
    const ollamaUrl = (config.ollamaUrl as string) ?? 'http://localhost:11434';

    if (!promptTemplate) {
      throw new Error('LLMPromptNode: "prompt" is required in config');
    }

    // ── Interpolate template ────────────────────────────────────────────────
    const resolvedPrompt = this.interpolate(promptTemplate, inputs);

    // ── Call Ollama ─────────────────────────────────────────────────────────
    let responseText: string;
    try {
      responseText = await this.callOllama({
        ollamaUrl,
        model,
        systemPrompt,
        prompt: resolvedPrompt,
        temperature,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[LLMPromptNode] Ollama unavailable (${msg}). ` +
        `Returning echo response. To enable AI: install Ollama + run "ollama pull ${model}"`,
      );
      // Graceful fallback so the pipeline completes even without Ollama
      responseText = `[Ollama not running — echo] Prompt was: "${resolvedPrompt}"`;
    }

    return {
      text: responseText,
      model,
      prompt: resolvedPrompt,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Template interpolation
  //
  // Supports two syntaxes:
  //   {{key}}           → searches all upstream outputs for `key`
  //   {{nodeId.key}}    → looks in a specific upstream node's output
  // ─────────────────────────────────────────────────────────────────────────

  private interpolate(template: string, inputs: NodeInputs): string {
    return template.replace(/\{\{([^}]+)\}\}/g, (match, expression: string) => {
      const parts = expression.trim().split('.');

      if (parts.length === 2) {
        // {{nodeId.key}} — explicit node + field
        const [nodeId, key] = parts;
        const nodeOutput = inputs[nodeId] as Record<string, unknown> | undefined;
        const value = nodeOutput?.[key];
        return value !== undefined ? String(value) : match;
      }

      // {{key}} — search all upstream outputs
      const key = parts[0];
      for (const upstreamOutput of Object.values(inputs)) {
        if (upstreamOutput && typeof upstreamOutput === 'object') {
          const value = (upstreamOutput as Record<string, unknown>)[key];
          if (value !== undefined) return String(value);
        }
      }

      // Not found — leave the placeholder so callers can see what's missing
      return match;
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Ollama HTTP call (uses the /api/generate endpoint, no SDK needed)
  // ─────────────────────────────────────────────────────────────────────────

  private async callOllama(params: {
    ollamaUrl: string;
    model: string;
    systemPrompt?: string;
    prompt: string;
    temperature: number;
  }): Promise<string> {
    const { ollamaUrl, model, systemPrompt, prompt, temperature } = params;

    const body = {
      model,
      prompt,
      system: systemPrompt,
      stream: false,
      options: { temperature },
    };

    const response = await fetch(`${ollamaUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000), // 2-minute timeout for slow models
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => response.statusText);
      throw new Error(`Ollama responded with ${response.status}: ${errorText}`);
    }

    const data = await response.json() as { response?: string; error?: string };

    if (data.error) throw new Error(`Ollama error: ${data.error}`);
    if (!data.response) throw new Error('Ollama returned empty response');

    return data.response.trim();
  }
}
