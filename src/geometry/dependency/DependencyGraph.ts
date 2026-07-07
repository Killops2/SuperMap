import type { DependencyEntry } from '../types';

/**
 * Lightweight dependency tracking for geometry objects
 * Allows automatic recalculation of derived objects when parents change
 * 
 * Rules:
 * - No circular dependencies allowed
 * - Updates propagate in topological order
 * - Maximum depth limit prevents infinite loops
 */
export class DependencyGraph {
  private deps: Map<string, Set<string>> = new Map(); // parentId -> Set<childIds>
  private reverseDeps: Map<string, Set<string>> = new Map(); // childId -> Set<parentIds>
  private types: Map<string, DependencyEntry['type']> = new Map();
  
  private static MAX_DEPTH = 10;

  /**
   * Register a dependency relationship
   * @param childId - The dependent object
   * @param parentId - The object being depended on
   * @param type - Type of dependency
   */
  register(childId: string, parentId: string, type: DependencyEntry['type'] = 'derived'): void {
    // Check for circular dependency
    if (this.wouldCreateCycle(childId, parentId)) {
      console.warn(`Circular dependency detected: ${childId} -> ${parentId}. Ignoring.`);
      return;
    }

    // Add forward dependency
    if (!this.deps.has(parentId)) {
      this.deps.set(parentId, new Set());
    }
    this.deps.get(parentId)!.add(childId);

    // Add reverse dependency
    if (!this.reverseDeps.has(childId)) {
      this.reverseDeps.set(childId, new Set());
    }
    this.reverseDeps.get(childId)!.add(parentId);

    // Store type
    this.types.set(`${parentId}->${childId}`, type);
  }

  /**
   * Remove a dependency relationship
   */
  unregister(childId: string, parentId: string): void {
    this.deps.get(parentId)?.delete(childId);
    this.reverseDeps.get(childId)?.delete(parentId);
    this.types.delete(`${parentId}->${childId}`);
  }

  /**
   * Remove all dependencies for an object (when deleted)
   */
  removeObject(id: string): void {
    // Remove as parent
    const children = this.deps.get(id);
    if (children) {
      for (const childId of children) {
        this.reverseDeps.get(childId)?.delete(id);
        this.types.delete(`${id}->${childId}`);
      }
      this.deps.delete(id);
    }

    // Remove as child
    const parents = this.reverseDeps.get(id);
    if (parents) {
      for (const parentId of parents) {
        this.deps.get(parentId)?.delete(id);
        this.types.delete(`${parentId}->${id}`);
      }
      this.reverseDeps.delete(id);
    }
  }

  /**
   * Get all objects that depend on the given object
   */
  getDependents(parentId: string): string[] {
    return Array.from(this.deps.get(parentId) || []);
  }

  /**
   * Get all objects that the given object depends on
   */
  getParents(childId: string): string[] {
    return Array.from(this.reverseDeps.get(childId) || []);
  }

  /**
   * Get the type of a dependency relationship
   */
  getDependencyType(parentId: string, childId: string): DependencyEntry['type'] | undefined {
    return this.types.get(`${parentId}->${childId}`);
  }

  /**
   * Check if adding a dependency would create a cycle
   */
  private wouldCreateCycle(childId: string, parentId: string): boolean {
    // If child is already an ancestor of parent, adding this edge creates a cycle
    const visited = new Set<string>();
    const queue = [childId];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current === parentId) {
        return true; // Found cycle
      }
      if (visited.has(current)) continue;
      visited.add(current);

      const dependents = this.deps.get(current);
      if (dependents) {
        queue.push(...dependents);
      }
    }

    return false;
  }

  /**
   * Get all objects that need to be updated when a parent changes
   * Returns in topological order (parents before children)
   */
  getUpdateOrder(parentId: string): string[] {
    const result: string[] = [];
    const visited = new Set<string>();

    const visit = (id: string, depth: number) => {
      if (depth > DependencyGraph.MAX_DEPTH) {
        console.warn(`Max dependency depth reached for ${id}`);
        return;
      }
      if (visited.has(id)) return;
      visited.add(id);

      const dependents = this.deps.get(id);
      if (dependents) {
        for (const childId of dependents) {
          result.push(childId);
          visit(childId, depth + 1);
        }
      }
    };

    visit(parentId, 0);
    return result;
  }

  /**
   * Propagate an update through the dependency graph
   * Calls the recalculate callback for each dependent in order
   */
  propagateUpdate<T>(
    updatedId: string,
    getObject: (id: string) => T | undefined,
    recalculate: (childId: string, parentObject: T) => void
  ): void {
    const updateOrder = this.getUpdateOrder(updatedId);
    const parentObject = getObject(updatedId);

    if (!parentObject) {
      console.warn(`Parent object ${updatedId} not found for update propagation`);
      return;
    }

    for (const childId of updateOrder) {
      try {
        recalculate(childId, parentObject);
      } catch (e) {
        console.error(`Failed to recalculate ${childId}:`, e);
      }
    }
  }

  /**
   * Check if an object has any dependents
   */
  hasDependents(id: string): boolean {
    const deps = this.deps.get(id);
    return deps !== undefined && deps.size > 0;
  }

  /**
   * Check if an object depends on anything
   */
  hasParents(id: string): boolean {
    const parents = this.reverseDeps.get(id);
    return parents !== undefined && parents.size > 0;
  }

  /**
   * Get all dependency entries for serialization/debugging
   */
  getAllEntries(): DependencyEntry[] {
    const entries: DependencyEntry[] = [];

    for (const [parentId, children] of this.deps) {
      for (const childId of children) {
        entries.push({
          parentId,
          childId,
          type: this.types.get(`${parentId}->${childId}`) || 'derived'
        });
      }
    }

    return entries;
  }

  /**
   * Restore from serialized entries
   */
  restore(entries: DependencyEntry[]): void {
    this.clear();
    for (const entry of entries) {
      this.register(entry.childId, entry.parentId, entry.type);
    }
  }

  /**
   * Clear all dependencies
   */
  clear(): void {
    this.deps.clear();
    this.reverseDeps.clear();
    this.types.clear();
  }

  /**
   * Get statistics about the graph
   */
  getStats(): { nodes: number; edges: number; maxDepth: number } {
    const allNodes = new Set<string>();
    let edgeCount = 0;
    let maxDepth = 0;

    for (const [parentId, children] of this.deps) {
      allNodes.add(parentId);
      for (const childId of children) {
        allNodes.add(childId);
        edgeCount++;
      }
    }

    // Calculate max depth
    const calculateDepth = (id: string, visited: Set<string>): number => {
      if (visited.has(id)) return 0;
      visited.add(id);

      const children = this.deps.get(id);
      if (!children || children.size === 0) return 0;

      let max = 0;
      for (const childId of children) {
        max = Math.max(max, 1 + calculateDepth(childId, visited));
      }
      return max;
    };

    for (const [parentId] of this.deps) {
      const depth = calculateDepth(parentId, new Set());
      maxDepth = Math.max(maxDepth, depth);
    }

    return {
      nodes: allNodes.size,
      edges: edgeCount,
      maxDepth
    };
  }
}

// Singleton instance for global use
export const dependencyGraph = new DependencyGraph();
