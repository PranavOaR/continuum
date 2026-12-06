/**
 * The projection without SQLite: everything a server needs to rebuild a synced
 * history into the same graph the client has. Importing this entry never loads
 * `node:sqlite` (a test bundles it to prove so), so it runs on serverless hosts.
 */
export { EXPORT_FORMAT, EXPORT_VERSION, type Checkpoint, type GraphState, type HistoryExport } from './checkpoint'
export { assertValidExport } from './exportFormat'
export { EDGE_TYPES, GraphIndex, type Direction, type Edge, type EdgeType, type GraphNode } from './graphIndex'
export { snapshotOf, type StoreSnapshot } from './graphState'
export { canonicalJson, hashContent, hashRecord } from './hash'
export { anchoredPath, keys, kindOf, NODE_KINDS, normalizePath, REPOSITORY_NODE, type NodeKind } from './keys'
export { MemoryProjection, type SequencedEvent } from './memoryProjection'
export { project, type Mutations } from './projector'
