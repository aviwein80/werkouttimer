import { useEffect, useState } from 'react'
import { loadTheme, saveTheme, type ThemeChoice } from '../lib/storage.ts'

const GROUND = { dark: '#0B0D10', light: '#F7F7F5' }

export function useTheme() {
  const [theme, setTheme] = useState(loadTheme)

  useEffect(() => {
    saveTheme(theme)
    const systemLight = matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      const resolved = theme === 'system' ? (systemLight.matches ? 'light' : 'dark') : theme
      document.documentElement.dataset.theme = resolved
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', GROUND[resolved])
    }
    apply()
    systemLight.addEventListener('change', apply)
    return () => systemLight.removeEventListener('change', apply)
  }, [theme])

  return [theme, setTheme] as const satisfies readonly [ThemeChoice, (t: ThemeChoice) => void]
}
