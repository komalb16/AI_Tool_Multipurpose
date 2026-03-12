import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { INodeHandler } from '../interfaces/node.interface';

// Node implementations — imported here so the registry self-populates
import { InputNode } from '../nodes/input.node';
import { LLMPromptNode } from '../nodes/llm-prompt.node';
import { OutputNode } from '../nodes/output.node';

/**
 * NodeRegistry
 *
 * A simple map of nodeType → INodeHandler.
 * Adding a new node type only requires:
 *   1. Create a class that implements INodeHandler
 *   2. Call registry.register(new YourNode()) here (or in a module)
 *
 * Nodes are singletons — one instance shared across all executions.
 */
@Injectable()
export class NodeRegistry implements OnModuleInit {
  private readonly logger = new Logger(NodeRegistry.name);
  private readonly handlers = new Map<string, INodeHandler>();

  onModuleInit() {
    // Register all built-in node types at startup
    this.register(new InputNode());
    this.register(new LLMPromptNode());
    this.register(new OutputNode());

    this.logger.log(
      `NodeRegistry ready — ${this.handlers.size} node types: [${[...this.handlers.keys()].join(', ')}]`,
    );
  }

  /**
   * Register a node handler. Throws if the type is already registered
   * (prevents silent overwrites in production).
   */
  register(handler: INodeHandler): void {
    if (this.handlers.has(handler.nodeType)) {
      throw new Error(
        `NodeRegistry: duplicate registration for nodeType "${handler.nodeType}"`,
      );
    }
    this.handlers.set(handler.nodeType, handler);
    this.logger.debug(`Registered node type: "${handler.nodeType}"`);
  }

  /**
   * Retrieve a handler by type. Returns undefined if not found — the
   * DAGRunner is responsible for throwing a useful error.
   */
  get(nodeType: string): INodeHandler | undefined {
    return this.handlers.get(nodeType);
  }

  /** All registered node types — useful for the /node-types discovery endpoint */
  listTypes(): string[] {
    return [...this.handlers.keys()];
  }
}
