import { SanityConfig } from './types'

/**
 * Minimal GROQ-over-HTTP client for the plugin's UI context (which, unlike the
 * sandbox, can `fetch`). Mirrors the app's client config (apiVersion
 * `2026-05-01`, token-authenticated when the dataset is private) but
 * stays dependency-free: `@sanity/client` pulls in Node-isms that don't belong
 * in a Figma iframe bundle.
 *
 * We POST the query (rather than GET with a `?query=` string) so long GROQ
 * isn't capped by URL length. Either way the `Authorization` header makes this
 * a non-simple CORS request, so the target project must allow this origin —
 * see the README's CORS note.
 */
export async function runGroq(
  config: SanityConfig,
  query: string
): Promise<unknown> {
  const { projectId, dataset, token, useCdn } = config

  if (!projectId) throw new Error('Set a Project ID in Settings first.')
  if (!dataset) throw new Error('Set a Dataset in Settings first.')

  const apiVersion = normalizeApiVersion(config.apiVersion)
  const host = useCdn ? 'apicdn.sanity.io' : 'api.sanity.io'
  const url = `https://${projectId}.${host}/${apiVersion}/data/query/${encodeURIComponent(
    dataset
  )}`

  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ query }),
    })
  } catch (error) {
    // A network-layer failure here is almost always CORS: the project hasn't
    // allowed this origin. Surface that hint rather than a bare "Failed to fetch".
    throw new Error(
      `Network request failed — if this persists, add a CORS origin to the Sanity project (see README). (${
        error instanceof Error ? error.message : String(error)
      })`
    )
  }

  if (!response.ok) {
    throw new Error(`Sanity ${response.status} ${response.statusText}${await describeError(response)}`)
  }

  const json = (await response.json()) as { result?: unknown }
  return json.result
}

/** Accept `2026-05-01`, `v2026-05-01`, or `vX` — the API wants a `v`-prefix. */
function normalizeApiVersion(raw: string): string {
  const trimmed = (raw || '').trim()
  if (!trimmed) return 'v2026-05-01'
  return trimmed.startsWith('v') ? trimmed : `v${trimmed}`
}

async function describeError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: { description?: string }
      message?: string
    }
    const detail = body?.error?.description ?? body?.message
    return detail ? `: ${detail}` : ''
  } catch {
    return ''
  }
}
