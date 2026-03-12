import { Module } from '@nestjs/common';
import { NodeRegistry } from './registry/node-registry';
import { DAGCompiler } from './compiler/dag-compiler';
import { DAGRunner } from './runner/dag-runner';
import { WorkflowService } from './workflow/workflow.service';
import { WorkflowController } from './workflow/workflow.controller';

@Module({
  controllers: [WorkflowController],
  providers: [
    // Core engine
    NodeRegistry,   // registers all built-in nodes on startup
    DAGCompiler,
    DAGRunner,
    // Application service
    WorkflowService,
  ],
})
export class AppModule {}
