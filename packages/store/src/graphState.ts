import type { ContentHash, ContinuumEvent, IdentityKey } from '@continuum/core'
import type { GraphState } from './checkpoint'
import type { GraphIndex, GraphNode } from './graphIndex'
import { canonicalJson } from './hash'
import { NODE_KINDS } from './keys'
import { COVERAGE_KIND, type Mutations } from './projector'

/** A deterministic dump of a projected graph, for comparing stores. */
export interface StoreSnapshot {
  nodes: GraphNode[]
  edges: string[]
}

type ObjectWriter = Pick<Mutations, 'putObject'>

/** Every node, sorted by key, with props in canonical form. */
export function sortedNodes(graph: GraphIndex): GraphNode[] {
  const all = NODE_KINDS.flatMap((kind) => graph.keysOfKind(kind).map((key) => graph.get(key) as GraphNode))
  return all.sort((a, b) => a.key.localeCompare(b.key)).map((node) => ({ ...node, props: JSON.parse(canonicalJson(node.props)) }))
}

export function snapshotOf(graph: GraphIndex): StoreSnapshot {
  const edges = graph
    .allEdges()
    .map((edge) => `${edge.from} -${edge.type}-> ${edge.to}`)
    .sort()
  return { nodes: sortedNodes(graph), edges }
}

/** A check.recorded event with inline coverage, as stored: the manifest becomes an object named by hash. */
export function withStoredCoverage(store: ObjectWriter, event: ContinuumEvent): ContinuumEvent {
  if (event.type !== 'check.recorded' || !event.payload.ranAgainst) return event
  const { ranAgainst, ...payload } = event.payload
  return { ...event, payload: { ...payload, coverage: store.putObject(COVERAGE_KIND, ranAgainst) } }
}

/** Stores a checkpoint's inline runs and memory records as objects again, under their hashes. */
export function externalizeRuns(store: ObjectWriter, state: GraphState): GraphState {
  const informs = new Map(state.edges.filter((edge) => edge.type === 'informs').map((edge) => [edge.from, edge.to.slice('task:'.length)]))
  return {
    ...state,
    nodes: state.nodes.map((node) => {
      if (node.kind === 'check' && node.props.lastRun) {
        const { lastRun, ...props } = node.props
        const { ranAgainst, ...run } = lastRun as { ranAgainst: Record<IdentityKey, ContentHash> }
        const runHash = store.putObject('check-run', { ...run, coverage: store.putObject(COVERAGE_KIND, ranAgainst) })
        return { ...node, hash: runHash, history: node.history.includes(runHash) ? node.history : [...node.history, runHash], props: { ...props, lastRunHash: runHash } }
      }
      if (node.kind === 'memory') {
        const { anchors, kind, title, body } = node.props
        const id = node.key.slice('memory:'.length)
        const recordHash = store.putObject('memory', { id, kind, title, body, taskId: informs.get(node.key), anchors })
        return { ...node, hash: recordHash, props: { ...node.props, recordHash } }
      }
      return node
    }),
  }
}
