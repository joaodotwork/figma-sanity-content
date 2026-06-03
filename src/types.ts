import { EventHandler } from '@create-figma-plugin/utilities'

/**
 * Sandbox (main) ↔ UI (iframe) message contract.
 *
 * Why the split: only the UI iframe has network access (`fetch` the Sanity
 * API), and only the sandbox has the `figma` API + `clientStorage`. So settings
 * persistence and text application live in the sandbox; the GROQ fetch lives in
 * the UI. These typed handlers are the seam between them (create-figma-plugin's
 * `emit`/`on` are typed off these interfaces).
 */

export interface SanityConfig {
  projectId: string
  dataset: string
  token: string
  apiVersion: string
  useCdn: boolean
}

/** UI → main, once the iframe has mounted and registered its listeners. */
export interface UiReadyHandler extends EventHandler {
  name: 'UI_READY'
  handler: () => void
}

/** main → UI: hand the persisted settings to the freshly-mounted iframe. */
export interface SetSettingsHandler extends EventHandler {
  name: 'SET_SETTINGS'
  handler: (settings: SanityConfig) => void
}

/** UI → main: persist edited settings to clientStorage. */
export interface SaveSettingsHandler extends EventHandler {
  name: 'SAVE_SETTINGS'
  handler: (settings: SanityConfig) => void
}

/** UI → main: apply this string to the currently-selected text layer(s). */
export interface ApplyTextHandler extends EventHandler {
  name: 'APPLY_TEXT'
  handler: (text: string) => void
}

/** main → UI: result of the last apply (or a "select a layer first" nudge). */
export interface ApplyResultHandler extends EventHandler {
  name: 'APPLY_RESULT'
  handler: (result: { ok: boolean; message: string }) => void
}

/** main → UI: how many text layers are currently selected (live). */
export interface SelectionChangeHandler extends EventHandler {
  name: 'SELECTION_CHANGE'
  handler: (textNodeCount: number) => void
}
