import instrumentSans from './fonts/InstrumentSans-Medium.ttf?url'
import jetBrainsMono from './fonts/JetBrainsMono-Medium.ttf?url'
import manrope from './fonts/Manrope-SemiBold.ttf?url'

// The fonts a session's page can use, by the names it uses them under. The player's own page has
// them too (practice.css); a page in a frame has to be given them again.
export const FONTS: Readonly<Record<string, string>> = {
  'Instrument Sans': instrumentSans,
  Manrope: manrope,
  'JetBrains Mono': jetBrainsMono,
}
