import { Injectable, Logger } from '@nestjs/common';
import { NodeRegistry } from '../registry/node-registry';
import { CompiledDAG } from '../compiler/dag-compiler';
import { NodeOutput } from '../interfaces/node.interface';

// ─────────────────────────────────────────────────────────────────────────────
// Execution result types
// ─────────────────────────────────────────────────────────────────────────────

export type NodeStatus = 'pending' | 'running' | 'success' | 'error' | 'skipped';

export interface NodeExecutionResult {
  nodeId: string;
  nodeType: string;
  status: NodeStatus;
  output?: NodeOutput;
  error?: string;
  durationMs: number;
}

export interface WorkflowExecutionResult {
  status: 'success' | 'failed';
  nodes: NodeExecutionResult[];
  /** Final output: whatever the last node(s) produced */
  output: Record<string, unknown>;
  totalDurationMs: number;
  error?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Runner
// ─────────────────────────────────────────────────────────────────────────────

@Injectable()
export class DAGRunner {
  private readonly logger = new Logger(DAGRunner.name);

  constructor(private readonly registry: NodeRegistry) {}

  /**
   * Execute a compiled DAG.
   *
   * Iterates through `executionOrder` (topological sort) so all upstream
   * dependencies are always resolved before a node runs.
   *
   * Each node receives:
   *   inputs = { [sourceNodeId]: outputFromThatNode }
   * for every direct upstream dependency.
   */
  async run(dag: CompiledDAG): Promise<WorkflowExecutionResult> {
    const wallStart = Date.now();
    const results: NodeExecutionResult[] = [];

    // Accumulate every node's output here; passed as `inputs` to downstream nodes
    const outputs = new Map<string, NodeOutput>();

    this.logger.log(
      `Starting execution: ${dag.executionOrder.length} nodes in order [${dag.executionOrder.join(' → ')}]`,
    );

    for (const nodeId of dag.executionOrder) {
      const node = dag.nodes.get(nodeId)!;
      const handler = this.registry.get(node.type);

      if (!handler) {
        const msg = `No handler registered for node type "${node.type}" (node: "${nodeId}"). ` +
          `Registered types: [${this.registry.listTypes().join(', ')}]`;
        this.logger.error(msg);
        results.push({
          nodeId,
          nodeType: node.type,
          status: 'error',
          error: msg,
          durationMs: 0,
        });
        return this.buildFailureResult(results, msg, wallStart);
      }

      // Build the inputs map from upstream outputs
      const upstreamIds = dag.dependencies.get(nodeId) ?? new Set<string>();
      const inputs: Record<string, unknown> = {};
      for (const upstreamId of upstreamIds) {
        inputs[upstreamId] = outputs.get(upstreamId);
      }

      this.logger.log(`Executing node "${nodeId}" (type: ${node.type})`);
      const nodeStart = Date.now();

      try {
        const output = await handler.execute(inputs, node.config ?? {});
        const durationMs = Date.now() - nodeStart;

        outputs.set(nodeId, output);
        results.push({ nodeId, nodeType: node.type, status: 'success', output, durationMs });

        this.logger.log(`Node "${nodeId}" completed in ${durationMs}ms`);
      } catch (err: unknown) {
        const durationMs = Date.now() - nodeStart;
        const message = err instanceof Error ? err.message : String(err);

        this.logger.error(`Node "${nodeId}" failed: ${message}`);
        results.push({ nodeId, nodeType: node.type, status: 'error', error: message, durationMs });

        return this.buildFailureResult(results, `Node "${nodeId}" failed: ${message}`, wallStart);
      }
    }

    // Collect the final output: merge all terminal node outputs
    const terminalNodeIds = dag.executionOrder.filter(
      id => (dag.dependents.get(id)?.size ?? 0) === 0,
    );
    const finalOutput: Record<string, unknown> = {};
    for (const id of terminalNodeIds) {
      const out = outputs.get(id);
      if (out) Object.assign(finalOutput, out);
    }

    const totalDurationMs = Date.now() - wallStart;
    this.logger.log(`Workflow completed successfully in ${totalDurationMs}ms`);

    return {
      status: 'success',
      nodes: results,
      output: finalOutput,
      totalDurationMs,
    };
  }

  private buildFailureResult(
    results: NodeExecutionResult[],
    error: string,
    wallStart: number,
  ): WorkflowExecutionResult {
    return {
      status: 'failed',
      nodes: results,
      output: {},
      totalDurationMs: Date.now() - wallStart,
      error,
    };
  }
}
