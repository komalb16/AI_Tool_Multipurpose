import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { DAGCompiler } from '../compiler/dag-compiler';
import { DAGRunner, WorkflowExecutionResult } from '../runner/dag-runner';
import { WorkflowGraph } from '../interfaces/node.interface';

@Injectable()
export class WorkflowService {
  private readonly logger = new Logger(WorkflowService.name);

  constructor(
    private readonly compiler: DAGCompiler,
    private readonly runner: DAGRunner,
  ) {}

  /**
   * Compile the graph and execute it end-to-end.
   * This is the single entry point called by the HTTP controller.
   */
  async runWorkflow(graph: WorkflowGraph): Promise<WorkflowExecutionResult> {
    this.logger.log(
      `Run request: ${graph.nodes?.length ?? 0} nodes, ${graph.edges?.length ?? 0} edges`,
    );

    // Step 1: Compile (validates + topological sort)
    const dag = this.compiler.compile(graph);

    // Step 2: Execute
    const result = await this.runner.run(dag);

    this.logger.log(`Run finished with status: ${result.status}`);
    return result;
  }
}
