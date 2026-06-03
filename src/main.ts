import {
  emit,
  loadSettingsAsync,
  on,
  saveSettingsAsync,
  showUI,
} from '@create-figma-plugin/utilities'

import {
  ApplyResultHandler,
  ApplyTextHandler,
  SanityConfig,
  SaveSettingsHandler,
  SelectionChangeHandler,
  SetSettingsHandler,
  UiReadyHandler,
} from './types'

const SETTINGS_KEY = 'sanity-content'

const DEFAULT_SETTINGS: SanityConfig = {
  projectId: '',
  dataset: 'production',
  token: '',
  apiVersion: '2026-05-01',
  useCdn: false,
}

export default function () {
  function reportSelection() {
    const count = figma.currentPage.selection.filter(
      (node) => node.type === 'TEXT'
    ).length
    emit<SelectionChangeHandler>('SELECTION_CHANGE', count)
  }

  // The UI iframe registers its listeners on mount and then pings us — only
  // then do we ship settings, avoiding the emit-before-listening race.
  on<UiReadyHandler>('UI_READY', async function () {
    const settings = await loadSettingsAsync(DEFAULT_SETTINGS, SETTINGS_KEY)
    emit<SetSettingsHandler>('SET_SETTINGS', settings)
    reportSelection()
  })

  on<SaveSettingsHandler>('SAVE_SETTINGS', async function (settings) {
    await saveSettingsAsync(settings, SETTINGS_KEY)
  })

  on<ApplyTextHandler>('APPLY_TEXT', async function (text) {
    const textNodes = figma.currentPage.selection.filter(
      (node): node is TextNode => node.type === 'TEXT'
    )
    if (textNodes.length === 0) {
      emit<ApplyResultHandler>('APPLY_RESULT', {
        ok: false,
        message: 'Select at least one text layer first.',
      })
      return
    }
    try {
      for (const node of textNodes) {
        await loadNodeFonts(node)
        node.characters = text
      }
      emit<ApplyResultHandler>('APPLY_RESULT', {
        ok: true,
        message:
          textNodes.length === 1
            ? 'Applied to 1 text layer.'
            : `Applied to ${textNodes.length} text layers.`,
      })
    } catch (error) {
      emit<ApplyResultHandler>('APPLY_RESULT', {
        ok: false,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  })

  figma.on('selectionchange', reportSelection)

  showUI({ width: 380, height: 600 })
}

/**
 * Every font a text node uses must be loaded before its `.characters` can be
 * set. An empty node carries a single `fontName`; a populated node may mix
 * fonts across ranges, so we ask for the full set. (Setting `.characters` on a
 * previously-mixed node collapses it to the first range's font — expected.)
 */
async function loadNodeFonts(node: TextNode): Promise<void> {
  if (node.characters.length === 0) {
    await figma.loadFontAsync(node.fontName as FontName)
    return
  }
  const fonts = node.getRangeAllFontNames(0, node.characters.length)
  await Promise.all(fonts.map((font) => figma.loadFontAsync(font)))
}
