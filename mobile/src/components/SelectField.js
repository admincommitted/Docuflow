import { useState } from "react";
import {
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, ChevronDown, Search } from "lucide-react-native";
import Text from "./Text";
import { useTheme } from "../theme/ThemeProvider";
import BottomSheet from "./BottomSheet";

const SEARCH_FROM = 12;
const SHOW_AT_MOST = 100; // long lists (714 parties) draw only this many; the search finds the rest

/** A dropdown: the field shows the chosen option; tapping it opens the options in a sheet from the bottom. Long lists get a search box. */
export default function SelectField({
  title,
  value,
  options,
  onChange,
  placeholder = "Pick one",
}) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchable = options.length > SEARCH_FROM;
  const words = query.trim().toLowerCase();
  const shown = words
    ? options.filter((option) => option.label.toLowerCase().includes(words))
    : options;
  const visible = shown.slice(0, SHOW_AT_MOST);
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const chosen = options.find((option) => option.value === value);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${chosen?.label ?? ""}`}
        className="h-10 flex-row items-center gap-2 rounded-lg border border-line px-3 active:opacity-70"
      >
        <Text
          className={`flex-1 text-sm font-medium ${chosen ? "" : "text-muted"}`}
          numberOfLines={1}
        >
          {chosen?.label ?? placeholder}
        </Text>
        <ChevronDown size={17} color={colors.muted} />
      </Pressable>
      <BottomSheet
        open={open}
        onClose={close}
        className="rounded-t-2xl border border-line bg-card"
        // a search list keeps its height (a few matches would leave a short sheet the keyboard covers)
        style={{
          maxHeight: height * 0.7,
          ...(searchable && { minHeight: height * 0.6 }),
          paddingBottom: insets.bottom + 8,
        }}
      >
        <View className="items-center pt-2">
          <View className="h-1 w-10 rounded-full bg-line" />
        </View>
        <Text className="px-4 pb-2 pt-2 text-base font-bold">{title}</Text>
        {searchable ? (
          <View className="mx-4 mb-2 h-10 flex-row items-center gap-2 rounded-lg border border-line px-3">
            <Search size={16} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={`Search ${options.length}`}
              placeholderTextColor={colors.muted}
              autoFocus
              className="h-full flex-1 text-sm text-ink"
              style={{ outlineStyle: "none" }}
            />
          </View>
        ) : null}
        <ScrollView keyboardShouldPersistTaps="handled">
          {!shown.length ? (
            <Text className="px-4 py-4 text-sm text-muted">
              Nothing matches {`"${query}"`}
            </Text>
          ) : null}
          {visible.map((option) => {
            const active = option.value === value;
            return (
              <Pressable
                key={option.value}
                onPress={() => {
                  onChange(option.value);
                  close();
                }}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: active }}
                className={`flex-row items-center gap-3 px-4 py-3 active:bg-soft ${active ? "bg-soft" : ""}`}
              >
                <Text
                  className={`flex-1 text-sm ${active ? "font-semibold text-primary" : ""}`}
                >
                  {option.label}
                </Text>
                {option.hint ? (
                  <Text className="text-[11px] text-muted">{option.hint}</Text>
                ) : null}
                {active ? <Check size={16} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
          {shown.length > SHOW_AT_MOST ? (
            <Text className="px-4 py-3 text-xs text-muted">
              Showing {SHOW_AT_MOST} of {shown.length.toLocaleString("en-IN")}.
              Type in the search to find the rest.
            </Text>
          ) : null}
        </ScrollView>
      </BottomSheet>
    </>
  );
}
