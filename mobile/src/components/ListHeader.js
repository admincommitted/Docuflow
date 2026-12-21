import { useEffect, useRef } from 'react'
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native'
import { ChevronLeft, FileSpreadsheet, Search, SlidersHorizontal, X } from 'lucide-react-native'
import Text from './Text'
import { useTheme } from '../theme/ThemeProvider'

/**
 * One-line header of a list tab: title + `middle` (e.g. Import / Export) + `extra` + search icon + filter icon (`onFilter`,
 * a dot when `filtered`) + Excel icon (`onDownload`) + `menu`. The search icon opens a box over the same line; X closes it
 * and clears the text. While searching the filter is hidden: a search finds the exact row whatever the filters.
 */
export default function ListHeader({
  title,
  onBack,
  middle,
  extra,
  menu,
  searchOpen,
  onSearchOpen,
  text,
  onText,
  onSubmit,
  placeholder,
  onFilter,
  filtered,
  onDownload,
  downloading,
}) {
  const { colors } = useTheme()
  const input = useRef(null)
  useEffect(() => {
    if (searchOpen) setTimeout(() => input.current?.focus(), 50)
  }, [searchOpen])

  return (
    <View className="h-11 flex-row items-center gap-2 px-3">
      {searchOpen ? (
        <View className="h-9 flex-1 flex-row items-center gap-2 rounded-full border border-primary bg-card px-3">
          <Search size={15} color={colors.muted} />
          <TextInput
            ref={input}
            value={text}
            onChangeText={onText}
            onSubmitEditing={onSubmit}
            returnKeyType="search"
            placeholder={placeholder}
            placeholderTextColor={colors.muted}
            autoCapitalize="characters"
            className="h-full flex-1 text-sm text-ink"
            style={{ outlineStyle: 'none' }}
          />
          <Pressable
            onPress={() => {
              onText('')
              onSearchOpen(false)
            }}
            hitSlop={8}
            accessibilityLabel="Close search"
          >
            <X size={17} color={colors.ink} />
          </Pressable>
        </View>
      ) : (
        <>
          {onBack ? (
            <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} className="-ml-1 active:opacity-60">
              <ChevronLeft size={22} color={colors.ink} />
            </Pressable>
          ) : null}
          <Text className="shrink text-lg font-bold" numberOfLines={1}>
            {title}
          </Text>
          <View className="flex-1 items-start">{middle}</View>
          {extra}
          <Pressable
            onPress={() => onSearchOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Search"
            hitSlop={6}
            className="h-9 w-9 items-center justify-center rounded-full border border-line bg-card active:opacity-70"
          >
            <Search size={17} color={colors.ink} />
          </Pressable>
          {onFilter ? (
            <Pressable
              onPress={onFilter}
              accessibilityRole="button"
              accessibilityLabel="Filters"
              hitSlop={6}
              className="h-9 w-9 items-center justify-center rounded-full border border-line bg-card active:opacity-70"
            >
              <SlidersHorizontal size={16} color={colors.ink} />
              {filtered ? <View className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary" /> : null}
            </Pressable>
          ) : null}
          {onDownload ? (
            <Pressable
              onPress={onDownload}
              disabled={downloading}
              accessibilityRole="button"
              accessibilityLabel="Download Excel"
              hitSlop={6}
              className="h-9 w-9 items-center justify-center rounded-full border border-line bg-card active:opacity-70"
            >
              {downloading ? <ActivityIndicator size="small" color={colors.primary} /> : <FileSpreadsheet size={16} color="#16a34a" />}
            </Pressable>
          ) : null}
        </>
      )}
      {menu}
    </View>
  )
}
