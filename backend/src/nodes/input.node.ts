import { INodeHandler, NodeInputs, NodeOutput } from '../interfaces/node.interface';

/**
 * InputNode
 *
 * The entry point of a workflow. It has no upstream dependencies.
 * It simply exposes whatever is in `config` (or an explicit `value`)
 * as its output, making that data available to downstream nodes.
 *
 * Config shape:
 * {
 *   text?: string;        // A plain text value to pass downstream
 *   [key: string]: any;  // Any additional key/value pairs are also forwarded
 * }
 *
 * Example workflow node:
 * {
 *   id: "node-1",
 *   type: "input",
 *   config: { text: "Explain quantum entanglement in simple terms" }
 * }
 */
export class InputNode implements INodeHandler {
  readonly nodeType = 'input';

  async execute(inputs: NodeInputs, config: Record<string, unknown>): Promise<NodeOutput> {
    // Forward all config keys as output so downstream nodes can reference them
    return {
      ...config,
      // Ensure `text` always exists — default to empty string if not provided
      text: config.text ?? '',
    };
  }
}
