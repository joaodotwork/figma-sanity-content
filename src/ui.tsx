import {
  Banner,
  Bold,
  Button,
  Checkbox,
  Container,
  Divider,
  IconCheck16,
  IconWarning16,
  Muted,
  render,
  Tabs,
  TabsOption,
  Text,
  Textbox,
  TextboxMultiline,
  VerticalSpace,
} from '@create-figma-plugin/ui'
import { emit, on } from '@create-figma-plugin/utilities'
import { Fragment, h, JSX } from 'preact'
import { useCallback, useEffect, useState } from 'preact/hooks'

import { runGroq } from './sanity'
import {
  ApplyResultHandler,
  ApplyTextHandler,
  SanityConfig,
  SaveSettingsHandler,
  SelectionChangeHandler,
  SetSettingsHandler,
  UiReadyHandler,
} from './types'

const DEFAULT_QUERY = `// Discovery query — lists 20 published docs. Refine from here.
*[!(_id in path("drafts.**"))][0...20]{ _id, _type }`

const EMPTY_SETTINGS: SanityConfig = {
  projectId: '',
  dataset: 'production',
  token: '',
  apiVersion: '2026-05-01',
  useCdn: false,
}

type Toast = { ok: boolean; message: string } | null

// Styles for the result tree. Injected once (inline :hover/animation can't be
// expressed as inline style objects). `--figma-color-*` vars are provided by
// Figma's theme; fallbacks keep it sane outside Figma.
const TREE_CSS = `
.scn-row{display:flex;align-items:center;gap:6px;padding:3px 0;border-radius:3px;font-size:11px;line-height:16px}
.scn-row--click{cursor:pointer}
.scn-row--click:hover{background:var(--figma-color-bg-hover,rgba(0,0,0,0.06))}
.scn-leaf{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.scn-key{font-weight:600}
.scn-val{opacity:0.85}
.scn-muted{color:var(--figma-color-text-secondary,#8c8c8c)}
.scn-actions{flex:0 0 auto;display:none;align-items:center;gap:4px;padding-right:4px}
.scn-row--click:hover .scn-actions{display:flex}
.scn-hint{font-size:10px;color:var(--figma-color-text-secondary,#8c8c8c)}
.scn-btn{font-size:10px;line-height:1;border:none;background:transparent;cursor:pointer;color:var(--figma-color-text-secondary,#8c8c8c);padding:3px 5px;border-radius:3px}
.scn-btn:hover{background:var(--figma-color-bg-hover,rgba(0,0,0,0.12));color:var(--figma-color-text,inherit)}
.scn-flash{animation:scn-flash 0.6s ease-out}
@keyframes scn-flash{from{background:var(--figma-color-bg-success-tertiary,rgba(27,196,125,0.5))}to{background:transparent}}
.scn-card{border:1px solid var(--figma-color-border,rgba(0,0,0,0.1));border-radius:4px;padding:2px 4px;margin:4px 0}
`

function Plugin() {
  const [settings, setSettings] = useState<SanityConfig>(EMPTY_SETTINGS)
  const [activeTab, setActiveTab] = useState<string>('Query')
  const [selectionCount, setSelectionCount] = useState<number>(0)
  const [toast, setToast] = useState<Toast>(null)

  // Wire the sandbox listeners, then announce readiness so it ships settings.
  useEffect(function () {
    const unsubscribers = [
      on<SetSettingsHandler>('SET_SETTINGS', function (incoming) {
        setSettings(incoming)
      }),
      on<SelectionChangeHandler>('SELECTION_CHANGE', function (count) {
        setSelectionCount(count)
      }),
      on<ApplyResultHandler>('APPLY_RESULT', function (result) {
        setToast(result)
      }),
    ]
    emit<UiReadyHandler>('UI_READY')
    return function () {
      for (const unsubscribe of unsubscribers) unsubscribe()
    }
  }, [])

  const persist = useCallback(function (next: SanityConfig) {
    setSettings(next)
    emit<SaveSettingsHandler>('SAVE_SETTINGS', next)
  }, [])

  const options: Array<TabsOption> = [
    {
      value: 'Query',
      children: (
        <QueryPane
          settings={settings}
          selectionCount={selectionCount}
          onConfigure={() => setActiveTab('Settings')}
        />
      ),
    },
    {
      value: 'Settings',
      children: <SettingsPane settings={settings} onChange={persist} />,
    },
  ]

  return (
    <Fragment>
      <style>{TREE_CSS}</style>
      <Tabs onValueChange={setActiveTab} options={options} value={activeTab} />
      {toast === null ? null : (
        <Banner
          icon={toast.ok ? <IconCheck16 /> : <IconWarning16 />}
          variant={toast.ok ? 'success' : 'warning'}
        >
          {toast.message}
        </Banner>
      )}
    </Fragment>
  )
}

// ── Query ──────────────────────────────────────────────────────────────────

function QueryPane(props: {
  settings: SanityConfig
  selectionCount: number
  onConfigure: () => void
}): JSX.Element {
  const { settings, selectionCount, onConfigure } = props
  const [query, setQuery] = useState<string>(DEFAULT_QUERY)
  const [result, setResult] = useState<unknown>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState<boolean>(false)
  const [filter, setFilter] = useState<string>('')
  const [hideSystem, setHideSystem] = useState<boolean>(true)

  const configured = settings.projectId.length > 0

  const run = useCallback(
    async function () {
      setLoading(true)
      setError(null)
      try {
        setResult(await runGroq(settings, query))
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught))
        setResult(undefined)
      } finally {
        setLoading(false)
      }
    },
    [settings, query]
  )

  const applyText = useCallback(function (text: string) {
    emit<ApplyTextHandler>('APPLY_TEXT', text)
  }, [])

  const treeOptions: TreeOptions = {
    onApply: applyText,
    filter: filter.trim().toLowerCase(),
    hideSystem,
  }
  const rootMatches =
    !treeOptions.filter || subtreeMatches('result', result, treeOptions.filter)

  return (
    <Container space="medium">
      <VerticalSpace space="medium" />
      {configured ? null : (
        <Fragment>
          <Banner icon={<IconWarning16 />} variant="warning">
            No project configured.{' '}
            <a
              href="#"
              onClick={(event) => {
                event.preventDefault()
                onConfigure()
              }}
            >
              Open Settings
            </a>
          </Banner>
          <VerticalSpace space="small" />
        </Fragment>
      )}

      <Text>
        <Bold>GROQ query</Bold>
      </Text>
      <VerticalSpace space="small" />
      <TextboxMultiline grow onValueInput={setQuery} rows={5} value={query} />
      <VerticalSpace space="small" />
      <Button fullWidth loading={loading} onClick={run}>
        Run query
      </Button>

      <VerticalSpace space="small" />
      <Text>
        <Muted>
          {selectionCount === 0
            ? 'No text layer selected — select one, then click a value below.'
            : selectionCount === 1
            ? 'Click any string value below to apply it to the selected layer.'
            : `Click any string value to apply it to ${selectionCount} selected layers.`}
        </Muted>
      </Text>

      {error === null ? null : (
        <Fragment>
          <VerticalSpace space="small" />
          <Banner icon={<IconWarning16 />} variant="warning">
            {error}
          </Banner>
        </Fragment>
      )}

      {result === undefined ? null : (
        <Fragment>
          <VerticalSpace space="medium" />
          <Divider />
          <VerticalSpace space="small" />
          <Textbox
            onValueInput={setFilter}
            placeholder="Filter results…"
            value={filter}
          />
          <VerticalSpace space="extraSmall" />
          <Checkbox onValueChange={setHideSystem} value={hideSystem}>
            <Text>Hide system fields (_type, _rev, …)</Text>
          </Checkbox>
          <VerticalSpace space="small" />
          {rootMatches ? (
            <Node label="result" value={result} depth={0} options={treeOptions} />
          ) : (
            <Text>
              <Muted>No matches for “{filter.trim()}”.</Muted>
            </Text>
          )}
        </Fragment>
      )}
      <VerticalSpace space="medium" />
    </Container>
  )
}

// ── JSON tree ────────────────────────────────────────────────────────────────

type TreeOptions = {
  onApply: (text: string) => void
  filter: string // already trimmed + lowercased
  hideSystem: boolean
}

const INDENT = 12

/** Keys hidden when "Hide system fields" is on. `_id`/`_ref` stay — they're useful. */
const SYSTEM_KEYS = new Set([
  '_type',
  '_key',
  '_rev',
  '_createdAt',
  '_updatedAt',
  '_weak',
  '_originalId',
])

function indent(depth: number): JSX.CSSProperties {
  return { paddingLeft: `${depth * INDENT + 4}px` }
}

function Node(props: {
  label: string
  value: unknown
  depth: number
  options: TreeOptions
  card?: boolean
}): JSX.Element {
  const { label, value, depth, options, card } = props
  if (typeof value === 'string') {
    return <StringLeaf label={label} value={value} depth={depth} onApply={options.onApply} />
  }
  if (value === null || typeof value !== 'object') {
    return <ScalarLeaf label={label} value={value} depth={depth} />
  }
  return <Branch label={label} value={value} depth={depth} options={options} card={card} />
}

function StringLeaf(props: {
  label: string
  value: string
  depth: number
  onApply: (text: string) => void
}): JSX.Element {
  const { label, value, depth, onApply } = props
  const [flash, setFlash] = useState<boolean>(false)

  // Empty string — surfaced so you don't apply a blank without noticing. Not
  // clickable: there's nothing to apply.
  if (value === '') {
    return (
      <div class="scn-row" style={indent(depth)}>
        <span class="scn-leaf">
          <span class="scn-key">{label}</span> <span class="scn-muted">(empty)</span>
        </span>
      </div>
    )
  }

  function apply() {
    onApply(value)
    setFlash(true)
    setTimeout(() => setFlash(false), 600)
  }
  function copy(event: Event) {
    event.stopPropagation()
    copyText(value)
  }

  return (
    <div
      class={`scn-row scn-row--click${flash ? ' scn-flash' : ''}`}
      style={indent(depth)}
      onClick={apply}
      title="Apply to selected text layer(s)"
    >
      <span class="scn-leaf">
        <span class="scn-key">{label}</span>{' '}
        <span class="scn-val">{truncate(value)}</span>
      </span>
      <span class="scn-actions">
        <button class="scn-btn" onClick={copy} title="Copy to clipboard">
          Copy
        </button>
        <span class="scn-hint">→ apply</span>
      </span>
    </div>
  )
}

function ScalarLeaf(props: {
  label: string
  value: unknown
  depth: number
}): JSX.Element {
  return (
    <div class="scn-row" style={indent(props.depth)}>
      <span class="scn-leaf">
        <span class="scn-key">{props.label}</span>{' '}
        <span class="scn-muted">{props.value === null ? 'null' : String(props.value)}</span>
      </span>
    </div>
  )
}

function Branch(props: {
  label: string
  value: object
  depth: number
  options: TreeOptions
  card?: boolean
}): JSX.Element {
  const { label, value, depth, options, card } = props
  const isArray = Array.isArray(value)

  let entries: Array<[string, unknown]> = isArray
    ? (value as Array<unknown>).map((item, index) => [String(index), item])
    : Object.entries(value as Record<string, unknown>)

  if (!isArray && options.hideSystem) {
    entries = entries.filter(([key]) => !SYSTEM_KEYS.has(key))
  }
  if (options.filter) {
    entries = entries.filter(([key, child]) => subtreeMatches(key, child, options.filter))
  }

  const [open, setOpen] = useState<boolean>(depth < 2)
  const isOpen = options.filter.length > 0 ? true : open // a filter force-opens matches
  const summary = isArray ? `[${entries.length}]` : `{${entries.length}}`

  const body = (
    <Fragment>
      <div class="scn-row scn-row--click" style={indent(depth)} onClick={() => setOpen(!open)}>
        <span class="scn-muted">
          {isOpen ? '▾' : '▸'} <span class="scn-key">{label}</span> {summary}
        </span>
      </div>
      {isOpen
        ? entries.map(([childKey, childValue]) => {
            // Array of objects → render each as a titled card (doc-friendly).
            if (isArray && childValue !== null && typeof childValue === 'object') {
              return (
                <Node
                  key={childKey}
                  label={docLabel(childValue as Record<string, unknown>, childKey)}
                  value={childValue}
                  depth={depth + 1}
                  options={options}
                  card
                />
              )
            }
            return (
              <Node
                key={childKey}
                label={childKey}
                value={childValue}
                depth={depth + 1}
                options={options}
              />
            )
          })
        : null}
    </Fragment>
  )

  return card ? <div class="scn-card">{body}</div> : body
}

/** Header for an object inside an array: `0 · scholarship — Vanguard`. */
function docLabel(obj: Record<string, unknown>, index: string): string {
  const type = typeof obj._type === 'string' ? obj._type : undefined
  const title = guessTitle(obj)
  return `${index}${type ? ` · ${type}` : ''}${title ? ` — ${title}` : ''}`
}

/** Best-effort human title from common fields, resolving {no,en} locale objects. */
function guessTitle(obj: Record<string, unknown>): string | undefined {
  const KEYS = ['title', 'name', 'headline', 'label', 'heading', 'question']
  for (const key of KEYS) {
    const value = obj[key]
    if (typeof value === 'string' && value.trim()) return truncate(value)
    if (value !== null && typeof value === 'object') {
      const locale = value as Record<string, unknown>
      if (typeof locale.no === 'string' && locale.no.trim()) return truncate(locale.no)
      if (typeof locale.en === 'string' && locale.en.trim()) return truncate(locale.en)
    }
  }
  return undefined
}

/** True if `key`, `value`, or any descendant contains `term` (lowercased). */
function subtreeMatches(key: string, value: unknown, term: string): boolean {
  if (!term) return true
  if (key.toLowerCase().includes(term)) return true
  if (typeof value === 'string') return value.toLowerCase().includes(term)
  if (Array.isArray(value)) {
    return value.some((child, index) => subtreeMatches(String(index), child, term))
  }
  if (value !== null && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).some(([k, v]) =>
      subtreeMatches(k, v, term)
    )
  }
  return String(value).toLowerCase().includes(term)
}

function truncate(value: string): string {
  const oneLine = value.replace(/\s+/g, ' ').trim()
  return oneLine.length > 64 ? `${oneLine.slice(0, 63)}…` : oneLine
}

function copyText(text: string): void {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => fallbackCopy(text))
    return
  }
  fallbackCopy(text)
}

function fallbackCopy(text: string): void {
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  try {
    document.execCommand('copy')
  } catch {
    /* best effort */
  }
  document.body.removeChild(textarea)
}

// ── Settings ─────────────────────────────────────────────────────────────────

function SettingsPane(props: {
  settings: SanityConfig
  onChange: (next: SanityConfig) => void
}): JSX.Element {
  const { settings, onChange } = props

  function update<K extends keyof SanityConfig>(key: K, value: SanityConfig[K]) {
    onChange({ ...settings, [key]: value })
  }

  const [test, setTest] = useState<Toast>(null)
  const [testing, setTesting] = useState<boolean>(false)

  const testConnection = useCallback(
    async function () {
      setTesting(true)
      setTest(null)
      try {
        await runGroq(settings, '*[0...1]{ _id }')
        setTest({ ok: true, message: 'Connected — query succeeded.' })
      } catch (caught) {
        setTest({
          ok: false,
          message: caught instanceof Error ? caught.message : String(caught),
        })
      } finally {
        setTesting(false)
      }
    },
    [settings]
  )

  return (
    <Container space="medium">
      <VerticalSpace space="medium" />

      <Text>
        <Bold>Project ID</Bold>
      </Text>
      <VerticalSpace space="small" />
      <Textbox
        onValueInput={(value) => update('projectId', value)}
        placeholder="e.g. abc12xyz"
        value={settings.projectId}
      />
      <VerticalSpace space="small" />

      <Text>
        <Bold>Dataset</Bold>
      </Text>
      <VerticalSpace space="small" />
      <Textbox
        onValueInput={(value) => update('dataset', value)}
        placeholder="production"
        value={settings.dataset}
      />
      <VerticalSpace space="small" />

      <Text>
        <Bold>Read token</Bold>
      </Text>
      <VerticalSpace space="small" />
      <Textbox
        onValueInput={(value) => update('token', value)}
        password
        placeholder="sk..."
        value={settings.token}
      />
      <VerticalSpace space="extraSmall" />
      <Text>
        <Muted>Stored locally in Figma clientStorage. Never leaves this machine.</Muted>
      </Text>
      <VerticalSpace space="small" />

      <Text>
        <Bold>API version</Bold>
      </Text>
      <VerticalSpace space="small" />
      <Textbox
        onValueInput={(value) => update('apiVersion', value)}
        placeholder="2026-05-01"
        value={settings.apiVersion}
      />
      <VerticalSpace space="small" />

      <Checkbox
        onValueChange={(value) => update('useCdn', value)}
        value={settings.useCdn}
      >
        <Text>Use CDN (apicdn.sanity.io) — faster, may be slightly stale</Text>
      </Checkbox>

      <VerticalSpace space="medium" />
      <Button fullWidth loading={testing} onClick={testConnection} secondary>
        Test connection
      </Button>
      {test === null ? null : (
        <Fragment>
          <VerticalSpace space="small" />
          <Banner
            icon={test.ok ? <IconCheck16 /> : <IconWarning16 />}
            variant={test.ok ? 'success' : 'warning'}
          >
            {test.message}
          </Banner>
        </Fragment>
      )}
      <VerticalSpace space="medium" />
    </Container>
  )
}

export default render(Plugin)
