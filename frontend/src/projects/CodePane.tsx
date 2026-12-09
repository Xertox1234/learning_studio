import { useMemo } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { javascript } from '@codemirror/lang-javascript'
import { EditorView } from '@codemirror/view'
import { useTheme } from '../contexts/ThemeContext'
import { tokenEditorTheme } from '../components/code-editor/tokenTheme'
import type { ProjectFile } from './types'

const EDITOR_HELP_ID = 'editor-help'

export type Language = 'html' | 'css' | 'javascript' | 'plain'

/** The editor language for a file name, from its extension. */
// eslint-disable-next-line react-refresh/only-export-components -- a pure helper, tested on its own
export function languageFor(name: string): Language {
  const dot = name.lastIndexOf('.')
  const extension = dot < 0 ? '' : name.slice(dot).toLowerCase()
  if (extension === '.html') return 'html'
  if (extension === '.css') return 'css'
  if (extension === '.js') return 'javascript'
  return 'plain'
}

const fill = EditorView.theme({
  '&': { height: '100%' },
  '.cm-scroller': { overflow: 'auto' },
})

function FileEditor({
  file,
  isDark,
  onEdit,
}: {
  file: ProjectFile
  isDark: boolean
  onEdit: (fileId: number, text: string) => void
}) {
  const extensions = useMemo(() => {
    const language = languageFor(file.name)
    return [
      language === 'html' ? html() : language === 'css' ? css() : language === 'javascript' ? javascript() : [],
      tokenEditorTheme(isDark),
      fill,
      EditorView.contentAttributes.of({
        'aria-label': `Code of ${file.name}`,
        'aria-describedby': EDITOR_HELP_ID,
      }),
    ]
  }, [file.name, isDark])

  return (
    <CodeMirror
      value={file.content}
      onChange={(text) => onEdit(file.id, text)}
      extensions={extensions}
      theme="none"
      height="100%"
      className="h-full"
      basicSetup={{ foldGutter: false, highlightSelectionMatches: false }}
    />
  )
}

type Props = {
  /** The open files, in tab order. */
  files: ProjectFile[]
  activeId: number | null
  onEdit: (fileId: number, text: string) => void
}

/** One editor per open file, so undo history and scroll position survive a tab change. */
export default function CodePane({ files, activeId, onEdit }: Props) {
  const { theme } = useTheme()
  const isDark = theme !== 'frost'
  return (
    <div className="flex h-full flex-col bg-code">
      {files.map((file) => (
        <div key={file.id} hidden={file.id !== activeId} className="min-h-0 flex-1">
          <FileEditor file={file} isDark={isDark} onEdit={onEdit} />
        </div>
      ))}
      <p id={EDITOR_HELP_ID} className="shrink-0 border-t border-edge bg-panel px-3 py-1 text-xs text-muted">
        Press Escape, then Tab, to leave the editor
      </p>
    </div>
  )
}
