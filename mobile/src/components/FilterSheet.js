import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import BottomSheet from "./BottomSheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RotateCcw, X } from "lucide-react-native";
import Text from "./Text";
import { Chip } from "./bits";
import { Button } from "./ui";
import { useTheme } from "../theme/ThemeProvider";

/** One group of the sheet: a small title and its chips / fields. */
export function FilterGroup({ title, children }) {
  return (
    <View className="mb-4">
      <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** A row of chips to pick one of: options [{ value, label, count?, disabled? }] */
export function ChipChoice({ options, value, onChange }) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map((option) => (
        <Chip
          key={String(option.value)}
          label={option.label}
          count={option.count}
          active={value === option.value}
          disabled={option.disabled}
          onPress={() => onChange(option.value)}
        />
      ))}
    </View>
  );
}

/**
 * Filters of a list, from the bottom of the screen. The screen keeps a draft while it is open (so it opens
 * prefilled with what is in use) and takes it on Apply; Reset puts the defaults back in the draft.
 */
export default function FilterSheet({
  open,
  title = "Filters",
  onClose,
  onApply,
  onReset,
  applyHint,
  applyLabel = "Apply",
  applyLoading,
  children,
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { colors } = useTheme();
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      className="rounded-t-3xl bg-page"
      style={{ maxHeight: height * 0.85, paddingBottom: insets.bottom + 12 }}
    >
      <View className="flex-row items-center gap-2 border-b border-line px-4 py-3">
        <Text className="flex-1 text-base font-bold">{title}</Text>
        {onReset ? (
          <Pressable
            onPress={onReset}
            hitSlop={8}
            accessibilityRole="button"
            className="flex-row items-center gap-1 active:opacity-60"
          >
            <RotateCcw size={14} color={colors.primary} />
            <Text className="text-sm font-semibold text-primary">Reset</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={onClose}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Close"
          className="ml-2"
        >
          <X size={20} color={colors.ink} />
        </Pressable>
      </View>
      <ScrollView className="px-4 pt-3" keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      <View className="px-4 pt-2">
        <Button
          title={applyLabel}
          loading={applyLoading}
          onPress={onApply}
          disabled={Boolean(applyHint)}
          disabledHint={applyHint}
        />
      </View>
    </BottomSheet>
  );
}
