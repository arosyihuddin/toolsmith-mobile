import { Check, ChevronDown } from "lucide-react-native";
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { font, radius, space, useTheme } from "../theme";
import { Text } from "./index";

/**
 * Dropdown-like picker that opens a bottom sheet of options. `inline` shows
 * just the current value and a chevron, for the trailing side of a list row;
 * `sheetTitle` names the sheet when there is no label above the field.
 */
export function Picker<T extends string>({ label, value, options, onChange, compact, inline, sheetTitle }: { label?: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; compact?: boolean; inline?: boolean; sheetTitle?: string }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <View style={{ gap: space(1.5), flex: compact ? 1 : undefined }}>
      {label && !inline ? <Text size="sm" tone="muted" weight="500">{label}</Text> : null}
      {inline ? (
        <Pressable onPress={() => setOpen(true)} hitSlop={10} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space(1), opacity: pressed ? 0.5 : 1 })}>
          <Text tone="subtle" numberOfLines={1}>{current?.label ?? value}</Text>
          <ChevronDown size={16} color={t.fgFaint} strokeWidth={2.4} />
        </Pressable>
      ) : (
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({ height: 44, borderRadius: radius.md, backgroundColor: pressed ? t.surfaceHover : t.field, paddingHorizontal: space(4), flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space(2) })}
      >
        <Text numberOfLines={1} style={{ flex: 1 }}>{current?.label ?? value}</Text>
        <ChevronDown size={16} color={t.fgSubtle} strokeWidth={2.4} />
      </Pressable>
      )}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }} onPress={() => setOpen(false)}>
          <Pressable style={{ backgroundColor: t.surfaceRaised, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingBottom: insets.bottom + space(2), maxHeight: "70%" }}>
            <View style={{ alignSelf: "center", width: 36, height: 5, borderRadius: 3, backgroundColor: t.surfaceActive, marginTop: space(1.5) }} />
            {label || sheetTitle ? <Text weight="600" style={{ textAlign: "center", paddingHorizontal: space(4), paddingTop: space(3), paddingBottom: space(2) }}>{sheetTitle ?? label}</Text> : <View style={{ height: space(2) }} />}
            <ScrollView>
              {options.map((o) => (
                <Pressable key={o.value} onPress={() => { onChange(o.value); setOpen(false); }} style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: space(5), paddingVertical: space(3), flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: pressed ? t.surfaceHover : "transparent", borderTopColor: t.line, borderTopWidth: StyleSheet.hairlineWidth })}>
                  <Text>{o.label}</Text>
                  {o.value === value ? <Check size={18} color={t.accent} /> : null}
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
