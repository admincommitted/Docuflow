import { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { useTheme } from "../theme/ThemeProvider";

const native = Platform.OS !== "web";
// iOS tells before the keyboard moves (smoother); Android only after
const SHOW = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
const HIDE = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

/** The keyboard's height while it is open (0 when closed). */
function useKeyboardHeight(active) {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (!active || !native) return undefined;
    const shown = Keyboard.addListener(SHOW, (event) =>
      setHeight(event.endCoordinates?.height ?? 0),
    );
    const hidden = Keyboard.addListener(HIDE, () => setHeight(0));
    return () => {
      shown.remove();
      hidden.remove();
      setHeight(0);
    };
  }, [active]);
  return height;
}

/**
 * A sheet from the bottom: the page behind darkens where it is (fades), only the sheet slides up. Stays on
 * screen while it slides away, then closes. `style` / `className` are the sheet's own.
 */
export default function BottomSheet({
  open,
  onClose,
  className = "",
  style,
  children,
}) {
  const { height } = useWindowDimensions();
  const { cssVars } = useTheme();
  const [shown, setShown] = useState(open);
  const [progress] = useState(() => new Animated.Value(0));
  // the sheet sits in a Modal, which the screen's own keyboard handling does not reach: lift it above the keyboard
  // and keep it short enough to fit, so a search list is never hidden behind the keys
  const keyboard = useKeyboardHeight(shown);
  // opening shows it at once; closing keeps it until the slide is done
  if (open && !shown) setShown(true);

  useEffect(() => {
    if (!shown) return;
    Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: open ? 240 : 180,
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: native,
    }).start(({ finished }) => {
      if (finished && !open) setShown(false);
    });
  }, [open, shown, progress]);

  return (
    <Modal
      visible={shown}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          cssVars,
          { backgroundColor: "rgba(0, 0, 0, 0.45)", opacity: progress },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Close"
        />
      </Animated.View>
      <Animated.View
        pointerEvents="box-none"
        style={[
          StyleSheet.absoluteFill,
          cssVars,
          { justifyContent: "flex-end", paddingBottom: keyboard },
          {
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [height, 0],
                }),
              },
            ],
          },
        ]}
      >
        <Animated.View
          className={className}
          style={[
            style,
            keyboard
              ? {
                  // above the keys: as tall as the room left, never taller (a minimum height gives way too)
                  maxHeight: Math.min(
                    StyleSheet.flatten(style)?.maxHeight ?? height,
                    height - keyboard - 48,
                  ),
                  minHeight: Math.min(
                    StyleSheet.flatten(style)?.minHeight ?? 0,
                    height - keyboard - 48,
                  ),
                  paddingBottom: 8,
                }
              : null,
          ]}
        >
          {children}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
