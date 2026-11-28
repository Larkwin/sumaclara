// The privacy page's script: only the language switch. Everything on the page
// reads without it (English is filled in at build time).
import '@fontsource/fraunces/latin-400.css'
import '@fontsource/fraunces/latin-400-italic.css'
import '@fontsource/source-serif-4/latin-400.css'
import '@fontsource/source-serif-4/latin-400-italic.css'
import '@fontsource/source-serif-4/latin-600.css'
import './site.css'
import { startLanguage } from './lang.ts'

startLanguage()
