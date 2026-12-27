/** Drop-in for react-native's Text that translates its string children. */
import { forwardRef, type ComponentRef } from "react";
import { Text, type TextProps } from "react-native";
import { trChildren } from "./index";

export const RNText = forwardRef<ComponentRef<typeof Text>, TextProps>(function RNText({ children, ...rest }, ref) {
  return <Text ref={ref} {...rest}>{trChildren(children)}</Text>;
});
