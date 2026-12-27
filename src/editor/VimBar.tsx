/** Vim helpers for touch screens: an extra-keys row and a shortcut sheet. */
import { Keyboard, X } from "lucide-react-native";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { RNText } from "../i18n/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { VsTheme } from "./vscode-theme";

const KEYS: { label: string; keys: string[]; wide?: boolean }[] = [
  { label: "Esc", keys: ["<Esc>"], wide: true },
  { label: ":", keys: [":"] },
  { label: "/", keys: ["/"] },
  { label: "i", keys: ["i"] },
  { label: "a", keys: ["a"] },
  { label: "o", keys: ["o"] },
  { label: "v", keys: ["v"] },
  { label: "V", keys: ["V"] },
  { label: "u", keys: ["u"] },
  { label: "⌃R", keys: ["<C-r>"] },
  { label: "dd", keys: ["d", "d"] },
  { label: "yy", keys: ["y", "y"] },
  { label: "p", keys: ["p"] },
  { label: "x", keys: ["x"] },
  { label: "w", keys: ["w"] },
  { label: "b", keys: ["b"] },
  { label: "0", keys: ["0"] },
  { label: "$", keys: ["$"] },
  { label: "gg", keys: ["g", "g"] },
  { label: "G", keys: ["G"] },
  { label: "⌃D", keys: ["<C-d>"] },
  { label: "⌃U", keys: ["<C-u>"] },
  { label: "n", keys: ["n"] },
  { label: "N", keys: ["N"] },
  { label: "%", keys: ["%"] },
  { label: ".", keys: ["."] },
];

export function vimModeLabel(mode: string) {
  if (mode === "off" || !mode) return "";
  const m = mode.toLowerCase();
  if (m.startsWith("insert")) return "-- INSERT --";
  if (m.startsWith("replace")) return "-- REPLACE --";
  if (m.includes("visual") && m.includes("line")) return "-- VISUAL LINE --";
  if (m.includes("visual") && m.includes("block")) return "-- VISUAL BLOCK --";
  if (m.includes("visual")) return "-- VISUAL --";
  return "-- NORMAL --";
}

export function VimKeyBar({ vs, onKeys, onHelp }: { vs: VsTheme; onKeys: (keys: string[]) => void; onHelp: () => void }) {
  return (
    <View style={{ height: 38, flexDirection: "row", alignItems: "center", backgroundColor: vs.sideBar, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: vs.border }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ alignItems: "center", gap: 5, paddingHorizontal: 6 }}>
        {KEYS.map((k) => (
          <Pressable key={k.label} onPress={() => onKeys(k.keys)} style={({ pressed }) => ({ minWidth: k.wide ? 50 : 34, height: 28, paddingHorizontal: 8, borderRadius: 5, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? vs.listFocus : vs.inputBg, borderWidth: StyleSheet.hairlineWidth, borderColor: vs.border })}>
            <RNText style={{ color: vs.sideBarFg, fontSize: 13, fontFamily: "monospace", fontWeight: k.wide ? "700" : "500" }}>{k.label}</RNText>
          </Pressable>
        ))}
      </ScrollView>
      <Pressable accessibilityLabel="Daftar shortcut Vim" onPress={onHelp} style={({ pressed }) => ({ width: 40, height: 38, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? vs.listHover : "transparent", borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: vs.border })}>
        <Keyboard size={18} color={vs.sideBarFg} />
      </Pressable>
    </View>
  );
}

const SECTIONS: { title: string; rows: [string, string][] }[] = [
  { title: "Mode", rows: [["i / a", "Insert sebelum / sesudah kursor"], ["I / A", "Insert di awal / akhir baris"], ["o / O", "Baris baru di bawah / atas"], ["v / V / ⌃V", "Visual karakter / baris / blok"], ["Esc, jk, jj", "Kembali ke Normal"], ["R", "Replace"]] },
  { title: "Gerak", rows: [["h j k l", "Kiri, bawah, atas, kanan"], ["w / b / e", "Kata berikut / sebelum / akhir kata"], ["0 / ^ / $", "Awal baris / karakter pertama / akhir baris"], ["gg / G", "Awal / akhir file"], ["{n}G atau :{n}", "Lompat ke baris n"], ["⌃D / ⌃U", "Setengah layar ke bawah / atas"], ["%", "Pasangan kurung"], ["f{c} / t{c}", "Ke / sebelum karakter c"]] },
  { title: "Edit", rows: [["x", "Hapus karakter"], ["dd / D", "Hapus baris / sampai akhir baris"], ["dw / diw / di\"", "Hapus kata / isi kata / isi kutip"], ["cc / cw / ciw", "Ganti baris / kata / isi kata"], ["yy / Y / yiw", "Salin baris / sampai akhir / kata"], ["p / P", "Tempel sesudah / sebelum"], ["u / ⌃R", "Undo / redo"], [".", "Ulangi perubahan terakhir"], [">> / <<", "Indent / unindent"], ["J", "Gabung baris"], ["~", "Ganti huruf besar/kecil"]] },
  { title: "Cari", rows: [["/teks / ?teks", "Cari maju / mundur"], ["n / N", "Hasil berikut / sebelumnya"], ["* / #", "Cari kata di kursor"], [":%s/a/b/g", "Ganti semua a jadi b"]] },
  { title: "Perintah", rows: [[":w", "Simpan file"], [":q", "Tutup tab"], [":wq / :x", "Simpan lalu tutup tab"], [":wa", "Simpan semua"], [":qa", "Tutup semua tab"], ["q{r} … q, @{r}", "Rekam & jalankan macro"], ["m{a} / '{a}", "Tandai & lompat ke mark"]] },
];

export function VimShortcuts({ vs, visible, onClose }: { vs: VsTheme; visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 20 }}>
        <Pressable onPress={() => undefined} style={{ width: "100%", maxWidth: 760, maxHeight: "90%", backgroundColor: vs.sideBar, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: vs.border, overflow: "hidden", marginBottom: insets.bottom }}>
          <View style={{ height: 44, flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: vs.border }}>
            <RNText style={{ flex: 1, color: vs.tabActiveFg, fontSize: 15, fontWeight: "600" }}>Shortcut Vim</RNText>
            <Pressable accessibilityLabel="Tutup" onPress={onClose} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}><X size={18} color={vs.sideBarFg} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 16, flexDirection: "row", flexWrap: "wrap" }}>
            {SECTIONS.map((sec) => (
              <View key={sec.title} style={{ minWidth: 300, flexGrow: 1, flexBasis: 320, gap: 4 }}>
                <RNText style={{ color: vs.sideBarTitle, fontSize: 11, fontWeight: "700", letterSpacing: 0.6, marginBottom: 2 }}>{sec.title.toUpperCase()}</RNText>
                {sec.rows.map(([k, d]) => (
                  <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 24 }}>
                    <View style={{ minWidth: 112 }}>
                      <RNText style={{ alignSelf: "flex-start", color: vs.sideBarFg, fontFamily: "monospace", fontSize: 12, backgroundColor: vs.inputBg, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, overflow: "hidden" }}>{k}</RNText>
                    </View>
                    <RNText style={{ flex: 1, color: vs.sideBarFg, fontSize: 13 }}>{d}</RNText>
                  </View>
                ))}
              </View>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
