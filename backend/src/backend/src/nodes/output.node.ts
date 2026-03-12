import { INodeHandler, NodeInputs, NodeOutput } from '../interfaces/node.interface';

/**
 * OutputNode
 *
 * The terminal node of a workflow. Collects all upstream outputs and
 * formats them for the API response.
 *
 * Config shape:
 * {
 *   label?:  string;   // Human-readable label for this output, default: "result"
 *   fields?: string[]; // If specified, only forward these field names
 * }
 *
 * The output node merges every upstream node's output into a single flat
 * object tagged with the node's label. This makes the final API response
 * clean and predictable regardless of how many paths feed into it.
 */
export class OutputNode implements INodeHandler {
  readonly nodeType = 'output';

  async execute(inputs: NodeInputs, config: Record<string, unknown>): Promise<NodeOutput> {
    const label = (config.label as string) ?? 'result';
    const fieldsFilter = config.fields as string[] | undefined;

    // Merge all upstream outputs into one flat object
    const merged: Record<string, unknown> = {};
    for (const [nodeId, output] of Object.entries(inputs)) {
      if (output && typeof output === 'object') {
        Object.assign(merged, output);
      }
    }

    // Apply field filter if configured
    const finalData =
      fieldsFilter && fieldsFilter.length > 0
        ? Object.fromEntries(
            Object.entries(merged).filter(([k]) => fieldsFilter.includes(k)),
          )
        : merged;

    return {
      [label]: finalData,
      // Always include the raw `text` field at the top level for convenience
      text: merged.text ?? merged.response ?? '',
    };
  }
}
