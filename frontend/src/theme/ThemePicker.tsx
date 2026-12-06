import { useId } from 'react'
import { useTheme } from '../contexts/ThemeContext'
import { THEMES } from './themes'

interface ThemePickerProps {
  signedIn: boolean
  /** Swatch-only below 2xl, for the crowded top bar. Labels stay for screen readers. */
  compact?: boolean
}

/** Light / Dark / Ultra Dark as native radios, so arrow keys and focus come free. */
export default function ThemePicker({ signedIn, compact = false }: ThemePickerProps) {
  const { theme, setTheme } = useTheme()
  const name = useId()

  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="sr-only">Theme</legend>
      <div className={compact ? 'flex flex-nowrap items-center gap-1' : 'flex flex-wrap items-center gap-1'}>
        {THEMES.map(({ id, label }) => (
          <label
            key={id}
            title={label}
            className="relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-edge px-3 text-sm font-medium text-default has-[:checked]:border-accent has-[:checked]:bg-wash has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus hover:bg-wash"
          >
            <input
              type="radio"
              name={name}
              value={id}
              checked={theme === id}
              onChange={() => setTheme(id)}
              className="absolute inset-0 m-0 cursor-pointer opacity-0"
            />
            <span data-theme={id} aria-hidden="true" className="flex shrink-0">
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-edge-strong bg-canvas">
                <span className="h-2.5 w-2.5 rounded-full bg-accent" />
              </span>
            </span>
            <span className={compact ? 'sr-only 2xl:not-sr-only' : undefined}>{label}</span>
          </label>
        ))}
      </div>
      {signedIn && (
        <p className={compact ? 'sr-only' : 'mt-1 text-xs text-muted'}>Saved to your profile</p>
      )}
    </fieldset>
  )
}
