import type { ContentHash, ContinuumEvent, IdentityKey } from '@continuum/core'
import type { GraphState, HistoryExport } from './checkpoint'
import { assertValidExport } from './exportFormat'
import { GraphIndex, type EdgeType, type GraphNode, type UpsertInput } from './graphIndex'
import { externalizeRuns, snapshotOf, withStoredCoverage, type StoreSnapshot } from './graphState'
import { canonicalJson, hashRecord } from './hash'
import { NODE_KINDS } from './keys'
import { project, type Mutations } from './projector'

export interface SequencedEvent {
  seq: number
  event: ContinuumEvent
}

interface StoredObject {
  kind: string
  body: string
}

/**
 * The context graph projected in memory, with no database: the same projector
 * as ContextStore, so a server rebuilding a synced history gets the same graph
 * the client has. Batches apply atomically: all of them, or none.
 */
export class MemoryProjection implements Mutations {
  private graphIndex: GraphIndex
  private objects: Map<ContentHash, StoredObject>
  private seq: number

  private constructor(graph: GraphIndex, objects: Map<ContentHash, StoredObject>, seq: number) {
    this.graphIndex = graph
    this.objects = objects
    this.seq = seq
  }

  static empty(): MemoryProjection {
    return new MemoryProjection(new GraphIndex(), new Map(), 0)
  }

  /** Rebuilds the graph from an export (`continuum export`, or a full sync upload). */
  static fromHistory(history: HistoryExport): MemoryProjection {
    assertValidExport(history)
    const projection = MemoryProjection.empty()
    const { checkpoint } = history
    if (checkpoint) {
      projection.restoreState(externalizeRuns(projection, checkpoint.state))
      projection.seq = checkpoint.seq
    }
    projection.apply(history.events)
    return projection
  }

  get graph(): GraphIndex {
    return this.graphIndex
  }

  /** Sequence number of the last event folded in; a sync cursor. */
  get lastSeq(): number {
    return this.seq
  }

  /** Folds events in order. Sequence numbers must increase past `lastSeq`; on any error nothing changes. */
  apply(events: readonly SequencedEvent[]): void {
    assertIncreasing(events, this.seq)
    const saved = { graph: cloneGraph(this.graphIndex), objects: new Map(this.objects), seq: this.seq }
    try {
      for (const { seq, event } of events) {
        project(this, withStoredCoverage(this, event))
        this.seq = seq
      }
    } catch (error) {
      this.graphIndex = saved.graph
      this.objects = saved.objects
      this.seq = saved.seq
      throw error
    }
  }

  snapshot(): StoreSnapshot {
    return snapshotOf(this.graphIndex)
  }

  // ── Mutations used by the projector ────────────────────────────

  putObject(kind: string, value: unknown): ContentHash {
    const hash = hashRecord(kind, value)
    if (!this.objects.has(hash)) this.objects.set(hash, { kind, body: canonicalJson(value) })
    return hash
  }

  getObject(hash: ContentHash): { kind: string; value: unknown } | undefined {
    const object = this.objects.get(hash)
    return object ? { kind: object.kind, value: JSON.parse(object.body) } : undefined
  }

  hasNode(key: IdentityKey): boolean {
    return this.graphIndex.has(key)
  }

  getNode(key: IdentityKey): GraphNode | undefined {
    return this.graphIndex.get(key)
  }

  upsertNode(key: IdentityKey, input: UpsertInput): void {
    this.graphIndex.upsert(key, input)
  }

  link(from: IdentityKey, type: EdgeType, to: IdentityKey): void {
    this.graphIndex.link(from, type, to)
  }

  unlink(from: IdentityKey, type: EdgeType, to: IdentityKey): void {
    this.graphIndex.unlink(from, type, to)
  }

  private restoreState(state: GraphState): void {
    const graph = new GraphIndex()
    for (const node of state.nodes) graph.restore(node)
    for (const edge of state.edges) graph.link(edge.from, edge.type, edge.to)
    this.graphIndex = graph
  }
}

function assertIncreasing(events: readonly SequencedEvent[], after: number): void {
  let previous = after
  for (const { seq } of events) {
    if (!Number.isSafeInteger(seq) || seq <= previous) throw new Error(`Cannot apply events: sequence numbers must increase past ${after} (got ${seq} after ${previous}).`)
    previous = seq
  }
}

function cloneGraph(graph: GraphIndex): GraphIndex {
  const copy = new GraphIndex()
  for (const node of snapshotNodes(graph)) copy.restore(node)
  for (const edge of graph.allEdges()) copy.link(edge.from, edge.type, edge.to)
  return copy
}

function snapshotNodes(graph: GraphIndex): GraphNode[] {
  return NODE_KINDS.flatMap((kind) => graph.keysOfKind(kind).map((key) => graph.get(key) as GraphNode))
}
