import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { radius, space, useTheme } from "../theme";
import { Text } from "./index";

/**
 * iOS form sheet: a card that slides up with Cancel on the left, the title in
 * the middle and the confirm action on the right. Native page sheet on iOS,
 * a bottom sheet over a dimmed page on Android.
 */
export function FormSheet({ visible, title, onClose, confirmLabel, onConfirm, confirmDisabled, busy, children }: {
  visible: boolean;
  title: string;
  onClose: () => void;
  confirmLabel: string;
  onConfirm: () => void;
  confirmDisabled?: boolean;
  busy?: boolean;
  children: ReactNode;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const ios = Platform.OS === "ios";
  const disabled = confirmDisabled || busy;
  // iOS raises sheets in dark mode so they stand out from the page behind.
  const sheetBg = t.dark ? t.surfaceRaised : t.surface;

  const bar = (
    <View style={{ height: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: space(2), borderBottomColor: t.line, borderBottomWidth: StyleSheet.hairlineWidth }}>
      <Pressable onPress={onClose} hitSlop={8} style={({ pressed }) => ({ minWidth: 72, paddingHorizontal: space(2), height: 44, justifyContent: "center", opacity: pressed ? 0.5 : 1 })}>
        <Text style={{ color: t.accent }}>Batal</Text>
      </Pressable>
      <Text weight="600" numberOfLines={1} style={{ flex: 1, textAlign: "center" }}>{title}</Text>
      <Pressable onPress={onConfirm} disabled={disabled} hitSlop={8} style={({ pressed }) => ({ minWidth: 72, paddingHorizontal: space(2), height: 44, alignItems: "flex-end", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}>
        <Text weight="600" style={{ color: disabled ? t.fgFaint : t.accent }}>{confirmLabel}</Text>
      </Pressable>
    </View>
  );

  const body = (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: insets.bottom + space(4) }}>
      {children}
    </ScrollView>
  );

  if (ios) {
    return (
      <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: sheetBg }}>
          {bar}
          {body}
        </KeyboardAvoidingView>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }} onPress={onClose}>
          <Pressable style={{ backgroundColor: sheetBg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: "90%", width: "100%", maxWidth: 640, alignSelf: "center", overflow: "hidden" }}>
            <View style={{ alignSelf: "center", width: 36, height: 5, borderRadius: 3, backgroundColor: t.surfaceActive, marginTop: space(1.5) }} />
            {bar}
            {body}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
