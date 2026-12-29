// Fixed import allowlist for both in-memory evaluation and owner-initiated
// replay. Do not get these paths from a request, a saved pick or report JSON.
export const baselineFiles=Object.freeze([
 'src/runtime/work.js','src/runtime/engine.js','src/runtime/store.js',
 'src/shared/catalog.js','src/runtime/roster.js'
])
export const files=Object.freeze([
 ...baselineFiles,'src/runtime/island-turn.js','src/runtime/atlas.js','src/shared/atlas.js',
 'Qworld/schema.js','Qworld/regions.js','src/shared/continuity.js','src/projects/continuity.js'
])
