import { Check, ChevronDown } from "lucide-react-native";
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { font, radius, space, useTheme } from "../theme";
import { Text } from "./index";

/** Dropdown-like picker that opens a bottom sheet of options. */
export function Picker<T extends string>({ label, value, options, onChange, compact }: { label?: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; compact?: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <View style={{ gap: space(1.5), flex: compact ? 1 : undefined }}>
      {label ? <Text size="sm" tone="muted" weight="500">{label}</Text> : null}
      <Pressable
        onPress={() => setOpen(true)}
        style={{ height: 44, borderRadius: radius.md, backgroundColor: t.field, borderColor: t.fieldLine, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space(3), flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space(2) }}
      >
        <Text numberOfLines={1} style={{ flex: 1, fontSize: font.md }}>{current?.label ?? value}</Text>
        <ChevronDown size={16} color={t.fgSubtle} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }} onPress={() => setOpen(false)}>
          <Pressable style={{ backgroundColor: t.surfaceRaised, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingBottom: insets.bottom + space(2), maxHeight: "70%" }}>
            {label ? <Text weight="600" style={{ padding: space(4), paddingBottom: space(2) }}>{label}</Text> : <View style={{ height: space(2) }} />}
            <ScrollView>
              {options.map((o) => (
                <Pressable key={o.value} onPress={() => { onChange(o.value); setOpen(false); }} style={({ pressed }) => ({ paddingHorizontal: space(4), paddingVertical: space(3), flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: pressed ? t.surfaceHover : "transparent" })}>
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
