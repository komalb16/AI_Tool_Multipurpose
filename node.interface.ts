// ─────────────────────────────────────────────────────────────────────────────
// Core types shared across the entire engine
// ─────────────────────────────────────────────────────────────────────────────

/** Raw input to a node: keyed by the source node ID that produced each value */
export type NodeInputs = Record<string, unknown>;

/** What a node produces */
export type NodeOutput = Record<string, unknown>;

/** A single node definition as stored/sent from the frontend */
export interface WorkflowNode {
  id: string;
  type: string;             // e.g. "input", "llm-prompt", "output"
  label?: string;
  config: Record<string, unknown>;
  position?: { x: number; y: number };
}

/** An edge connecting two nodes */
export interface WorkflowEdge {
  id: string;
  source: string;           // source node ID
  target: string;           // target node ID
  sourceHandle?: string;
  targetHandle?: string;
}

/** The full workflow graph as POSTed by the client */
export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

// ─────────────────────────────────────────────────────────────────────────────
// The one interface every node must implement
// ─────────────────────────────────────────────────────────────────────────────

export interface INodeHandler {
  /**
   * The unique type string that identifies this handler in the registry.
   * Must match the `type` field on WorkflowNode.
   */
  readonly nodeType: string;

  /**
   * Execute the node.
   *
   * @param inputs  - Map of { [sourceNodeId]: outputFromThatNode }.
   *                  Use this to read values produced by upstream nodes.
   * @param config  - The node's own configuration object from the workflow
   *                  definition (e.g. { prompt: "Summarise {{text}}" }).
   * @returns       A plain object whose keys become available to downstream
   *                nodes via the `inputs` map.
   */
  execute(inputs: NodeInputs, config: Record<string, unknown>): Promise<NodeOutput>;
}
