/**
 * Canonical meta field names.
 *
 * Decision (unifies `apps/api/src/types.ts` and
 * `apps/app/src/lib/adenda-meta.ts`): the SSOT adopts the UNION of both
 * shapes, all required on create:
 * - `ProjectMeta` gains `updatedAt` (the API already required it; the app
 *   store did not track it).
 * - `NodeMeta.description`, `NodeMeta.evidenceURIs` and `NodeMeta.metaHash`
 *   become required (the API already required them; the app store had them
 *   optional).
 * - `AmendmentMeta.metaHash` becomes required (same reason).
 *
 * Updates use the `.partial()` schemas in `./schemas.js`, so callers can
 * still patch a subset of fields.
 */
export const ADENDA_META_VERSION = 1 as const

export const ADENDA_META_HASH_ALGORITHM = "SHA-256" as const
