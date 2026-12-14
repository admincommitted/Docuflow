import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Check, Moon, PanelLeftClose, RotateCcw, Sun, Type } from 'lucide-react'
import { Button, Hint, NumberInput, SelectBox, Slider, Switch, Tabs, TabsList, TabsTrigger } from '@/components/ui'
import { cn } from '@/lib/utils'
import { selectAppearance, useAppearanceStore } from '@/store'
import { COLOR_THEMES, FONT_FAMILIES, FONT_SIZE } from '@/theme/appearanceOptions'

const FONT_OPTIONS = FONT_FAMILIES.map(({ id, label }) => ({ value: id, label }))

function SettingRow({ title, hint, children }) {
  return (
    <div className="tw:flex tw:flex-col tw:gap-1.5 tw:border-b tw:border-border tw:py-2 tw:last:border-b-0 tw:md:flex-row tw:md:items-center">
      <div className="tw:flex tw:w-44 tw:shrink-0 tw:flex-col">
        <span className="tw:text-xs tw:font-semibold tw:text-foreground">{title}</span>
        <span className="tw:text-[11px] tw:text-muted-foreground">{hint}</span>
      </div>
      <div className="tw:min-w-0 tw:flex-1">{children}</div>
    </div>
  )
}

const clampSize = (size) => Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, Math.round(size)))

export default function AppearanceSettings() {
  const appearance = useAppearanceStore(useShallow(selectAppearance))
  const setAppearance = useAppearanceStore((state) => state.setAppearance)
  const resetAppearance = useAppearanceStore((state) => state.resetAppearance)
  const font = FONT_FAMILIES.find(({ id }) => id === appearance.fontFamily)

  // what is typed in the px box: applied once it is a size in range, put back to the real size on blur
  const [typedSize, setTypedSize] = useState(null)
  const typeSize = (text) => {
    setTypedSize(text)
    const size = Number(text)
    if (text !== '' && size >= FONT_SIZE.min && size <= FONT_SIZE.max) setAppearance({ fontSize: size })
  }
  const slideSize = ([fontSize]) => {
    setTypedSize(null)
    setAppearance({ fontSize: clampSize(fontSize) })
  }

  return (
    <div className="tw:flex tw:max-w-3xl tw:flex-col">
      <SettingRow title="Mode" hint="Light, or pure black for low light">
        <Tabs value={appearance.themeMode} onValueChange={(themeMode) => setAppearance({ themeMode })}>
          <TabsList>
            <TabsTrigger value="light">
              <Sun /> Light
            </TabsTrigger>
            <TabsTrigger value="dark">
              <Moon /> Dark
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </SettingRow>

      <SettingRow title="Colour theme" hint="Buttons, menu and highlights">
        <div className="tw:flex tw:flex-wrap tw:gap-2">
          {COLOR_THEMES.map((theme) => {
            const active = theme.id === appearance.colorTheme
            return (
              <Hint key={theme.id} text={theme.label}>
                <Button
                  variant="ghost"
                  aria-label={theme.label}
                  aria-pressed={active}
                  onClick={() => setAppearance({ colorTheme: theme.id })}
                  className={cn(
                    'tw:size-7 tw:rounded-full tw:border-2 tw:p-0 tw:hover:bg-transparent',
                    active ? 'tw:border-foreground' : 'tw:border-transparent',
                  )}
                >
                  <span
                    className="tw:flex tw:size-5 tw:items-center tw:justify-center tw:rounded-full tw:text-white"
                    style={{ background: `linear-gradient(135deg, ${theme.primary}, ${theme.accent})` }}
                  >
                    {active && <Check className="tw:size-3.5" />}
                  </span>
                </Button>
              </Hint>
            )
          })}
        </div>
      </SettingRow>

      <SettingRow title="Font" hint="Used across the whole app">
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3">
          <SelectBox
            className="tw:w-48"
            options={FONT_OPTIONS}
            value={appearance.fontFamily}
            onValueChange={(fontFamily) => setAppearance({ fontFamily })}
          />
          <span className="tw:text-[13px] tw:text-foreground" style={{ fontFamily: font?.stack }}>
            The quick brown fox · 0123456789
          </span>
        </div>
      </SettingRow>

      <SettingRow title="Font size" hint={`${FONT_SIZE.min} to ${FONT_SIZE.max} px, scales the whole app`}>
        <div className="tw:flex tw:items-center tw:gap-3">
          <Type className="tw:size-3 tw:shrink-0 tw:text-muted-foreground" />
          <Slider
            className="tw:max-w-64"
            min={FONT_SIZE.min}
            max={FONT_SIZE.max}
            step={1}
            value={[appearance.fontSize]}
            onValueChange={slideSize}
            aria-label="Font size"
          />
          <Type className="tw:size-4.5 tw:shrink-0 tw:text-muted-foreground" />
          <div className="tw:flex tw:items-center tw:gap-1">
            <NumberInput
              className="tw:w-12 tw:text-center"
              decimals={0}
              value={typedSize ?? appearance.fontSize}
              onValueChange={typeSize}
              onBlur={() => setTypedSize(null)}
              aria-label="Font size in pixels"
            />
            <span className="tw:text-[11px] tw:text-muted-foreground">px</span>
          </div>
        </div>
      </SettingRow>

      <SettingRow title="Sidebar" hint="Show only icons in the menu">
        <div className="tw:flex tw:items-center tw:gap-2">
          <Switch
            id="sidebar-collapsed"
            checked={appearance.sidebarCollapsed}
            onCheckedChange={(sidebarCollapsed) => setAppearance({ sidebarCollapsed })}
          />
          <PanelLeftClose className="tw:size-3.5 tw:text-muted-foreground" />
        </div>
      </SettingRow>

      <div className="tw:flex tw:items-center tw:justify-between tw:pt-2">
        <span className="tw:text-[11px] tw:text-muted-foreground">Saved to your account automatically</span>
        <Button variant="outline" onClick={resetAppearance}>
          <RotateCcw /> Reset to default
        </Button>
      </div>
    </div>
  )
}
