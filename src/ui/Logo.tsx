/** Toolsmith brand mark. */
import Svg, { Path, Rect } from "react-native-svg";

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Rect width="32" height="32" rx="9" fill="#2861f4" />
      <Path d="M6 11h20c0 4-3 6-7 6v4l4 4H9l4-4v-4c-4 0-7-2-7-6z" fill="#fff" />
    </Svg>
  );
}
