import {
  Controller,
  Post,
  Get,
  Body,
  HttpCode,
  HttpStatus,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { WorkflowService } from './workflow.service';
import { NodeRegistry } from '../registry/node-registry';
import { WorkflowGraph } from '../interfaces/node.interface';

// ── Request / Response DTOs ──────────────────────────────────────────────────

export class RunWorkflowDto {
  nodes: WorkflowGraph['nodes'];
  edges: WorkflowGraph['edges'];
}

// ── Controller ───────────────────────────────────────────────────────────────

@Controller()
export class WorkflowController {
  private readonly logger = new Logger(WorkflowController.name);

  constructor(
    private readonly workflowService: WorkflowService,
    private readonly registry: NodeRegistry,
  ) {}

  /**
   * POST /run-workflow
   *
   * Execute a workflow graph end-to-end.
   *
   * Body:
   * {
   *   "nodes": [
   *     { "id": "n1", "type": "input",      "config": { "text": "Hello!" } },
   *     { "id": "n2", "type": "llm-prompt", "config": { "prompt": "Repeat: {{text}}" } },
   *     { "id": "n3", "type": "output",     "config": { "label": "answer" } }
   *   ],
   *   "edges": [
   *     { "id": "e1", "source": "n1", "target": "n2" },
   *     { "id": "e2", "source": "n2", "target": "n3" }
   *   ]
   * }
   */
  @Post('run-workflow')
  @HttpCode(HttpStatus.OK)
  async runWorkflow(@Body() body: RunWorkflowDto) {
    if (!body?.nodes || !Array.isArray(body.nodes)) {
      throw new BadRequestException('Request body must contain a "nodes" array');
    }

    const graph: WorkflowGraph = {
      nodes: body.nodes,
      edges: body.edges ?? [],
    };

    return this.workflowService.runWorkflow(graph);
  }

  /**
   * GET /node-types
   *
   * Returns all registered node types — useful for populating the
   * frontend node palette.
   */
  @Get('node-types')
  getNodeTypes() {
    return {
      types: this.registry.listTypes(),
    };
  }

  /**
   * GET /health
   * Simple liveness probe.
   */
  @Get('health')
  health() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
