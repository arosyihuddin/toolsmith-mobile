/**
 * Drop-in for react-native's Text that translates its string children and,
 * on Android, sets the Inter family matching the requested weight (custom
 * fonts on Android need one family per weight; see src/theme fontFamilyFor).
 * Text with its own fontFamily (monospace, icons) is left alone.
 */
import { forwardRef, type ComponentRef } from "react";
import { Platform, StyleSheet, Text, type TextProps, type TextStyle } from "react-native";
import { fontFamilyFor } from "../theme";
import { trChildren } from "./index";

export const RNText = forwardRef<ComponentRef<typeof Text>, TextProps>(function RNText({ children, style, ...rest }, ref) {
  let resolved = style;
  if (Platform.OS === "android") {
    const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
    if (!flat.fontFamily) resolved = [style, { fontFamily: fontFamilyFor(flat.fontWeight), fontWeight: undefined }];
  }
  return <Text ref={ref} {...rest} style={resolved}>{trChildren(children)}</Text>;
});
