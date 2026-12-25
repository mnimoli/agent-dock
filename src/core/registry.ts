import type { AgentAdapter } from "./types.js";

export class AdapterRegistry {
  private readonly adapters = new Map<string, AgentAdapter>();

  constructor(initial: Iterable<AgentAdapter> = []) {
    for (const adapter of initial) {
      this.register(adapter);
    }
  }

  register(adapter: AgentAdapter): void {
    this.adapters.set(adapter.id, adapter);
  }

  get(id: string): AgentAdapter | undefined {
    return this.adapters.get(id);
  }

  require(id: string): AgentAdapter {
    const adapter = this.get(id);
    if (!adapter) {
      const available = this.ids().join(", ");
      throw new Error(`Unknown agent "${id}". Available: ${available}`);
    }
    return adapter;
  }

  all(): AgentAdapter[] {
    return [...this.adapters.values()];
  }

  ids(): string[] {
    return this.all().map((adapter) => adapter.id);
  }
}
