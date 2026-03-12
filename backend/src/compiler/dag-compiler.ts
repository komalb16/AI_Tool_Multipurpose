import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { WorkflowGraph, WorkflowNode, WorkflowEdge } from '../interfaces/node.interface';

// ─────────────────────────────────────────────────────────────────────────────
// Output types
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A compiled DAG ready for execution.
 *
 * `executionOrder` is a flat array of node IDs in topological order —
 * nodes earlier in the list have no dependencies on nodes later in the list.
 *
 * `layers` groups nodes that can run in *parallel* (all nodes in a layer
 * depend only on nodes in earlier layers).  The DAGRunner currently runs
 * sequentially for simplicity; layers are provided for future parallel
 * execution without changing the public API.
 */
export interface CompiledDAG {
  /** Original node map, keyed by ID */
  nodes: Map<string, WorkflowNode>;
  /** Original edge list */
  edges: WorkflowEdge[];
  /** Topologically sorted node IDs — sequential execution order */
  executionOrder: string[];
  /** Parallelism layers: each sub-array can run concurrently */
  layers: string[][];
  /** upstream dependencies: nodeId → Set of nodeIds it depends on */
  dependencies: Map<string, Set<string>>;
  /** downstream dependents: nodeId → Set of nodeIds that depend on it */
  dependents: Map<string, Set<string>>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Compiler
// ─────────────────────────────────────────────────────────────────────────────

@Injectable()
export class DAGCompiler {
  private readonly logger = new Logger(DAGCompiler.name);

  /**
   * Compile a workflow graph into a CompiledDAG.
   *
   * Steps:
   *  1. Build adjacency maps (dependencies + dependents)
   *  2. Topological sort via Kahn's algorithm
   *  3. Detect cycles (Kahn's naturally surfaces them)
   *  4. Build parallel execution layers
   */
  compile(graph: WorkflowGraph): CompiledDAG {
    this.validate(graph);

    const { nodes, edges } = graph;

    // Index nodes for O(1) lookup
    const nodeMap = new Map<string, WorkflowNode>(
      nodes.map(n => [n.id, n]),
    );

    // Build adjacency maps
    const dependencies = new Map<string, Set<string>>();   // node → nodes it needs
    const dependents = new Map<string, Set<string>>();     // node → nodes that need it
    const inDegree = new Map<string, number>();            // for Kahn's

    for (const node of nodes) {
      dependencies.set(node.id, new Set());
      dependents.set(node.id, new Set());
      inDegree.set(node.id, 0);
    }

    for (const edge of edges) {
      if (!nodeMap.has(edge.source)) {
        throw new BadRequestException(
          `Edge "${edge.id}" references unknown source node "${edge.source}"`,
        );
      }
      if (!nodeMap.has(edge.target)) {
        throw new BadRequestException(
          `Edge "${edge.id}" references unknown target node "${edge.target}"`,
        );
      }

      dependencies.get(edge.target)!.add(edge.source);
      dependents.get(edge.source)!.add(edge.target);
      inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
    }

    // ── Kahn's topological sort ──────────────────────────────────────────────
    const queue: string[] = nodes
      .filter(n => inDegree.get(n.id) === 0)
      .map(n => n.id);

    const executionOrder: string[] = [];

    while (queue.length > 0) {
      const nodeId = queue.shift()!;
      executionOrder.push(nodeId);

      for (const downstream of dependents.get(nodeId) ?? []) {
        const newDegree = (inDegree.get(downstream) ?? 0) - 1;
        inDegree.set(downstream, newDegree);
        if (newDegree === 0) queue.push(downstream);
      }
    }

    // If we didn't visit every node, there's a cycle
    if (executionOrder.length !== nodes.length) {
      const cycleNodes = nodes
        .map(n => n.id)
        .filter(id => !executionOrder.includes(id));
      throw new BadRequestException(
        `Cycle detected in workflow graph. Nodes involved: [${cycleNodes.join(', ')}]`,
      );
    }

    // ── Build parallel layers ────────────────────────────────────────────────
    const nodeLayer = new Map<string, number>();
    const layers: string[][] = [];

    for (const nodeId of executionOrder) {
      const depIds = dependencies.get(nodeId) ?? new Set();
      const layer =
        depIds.size === 0
          ? 0
          : Math.max(...[...depIds].map(d => nodeLayer.get(d) ?? 0)) + 1;

      nodeLayer.set(nodeId, layer);
      if (!layers[layer]) layers[layer] = [];
      layers[layer].push(nodeId);
    }

    this.logger.log(
      `Compiled DAG: ${nodes.length} nodes, ${edges.length} edges, ` +
      `${layers.length} parallel layers`,
    );

    return { nodes: nodeMap, edges, executionOrder, layers, dependencies, dependents };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Basic structural validation before compilation
  // ─────────────────────────────────────────────────────────────────────────

  private validate(graph: WorkflowGraph): void {
    if (!graph.nodes || graph.nodes.length === 0) {
      throw new BadRequestException('Workflow must contain at least one node');
    }

    // Duplicate node IDs
    const ids = graph.nodes.map(n => n.id);
    const uniqueIds = new Set(ids);
    if (uniqueIds.size !== ids.length) {
      throw new BadRequestException('Workflow contains duplicate node IDs');
    }

    // Every node must have a type
    for (const node of graph.nodes) {
      if (!node.type) {
        throw new BadRequestException(`Node "${node.id}" is missing a type`);
      }
    }
  }
}
