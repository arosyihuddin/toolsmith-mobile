/** Toolsmith mark, same artwork as toolsmith-console/public/favicon.svg. */
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Defs>
        <LinearGradient id="ts-mark" x1="3" y1="2" x2="29" y2="30" gradientUnits="userSpaceOnUse">
          <Stop stopColor="#8A93EE" />
          <Stop offset="1" stopColor="#4F5BC4" />
        </LinearGradient>
      </Defs>
      <Rect width="32" height="32" rx="8.5" fill="url(#ts-mark)" />
      <Path d="M7 11.2c0-1.2 1-2.2 2.2-2.2h13.2c.7 0 1.3.6 1.3 1.3 0 2.6-2.1 4.7-4.7 4.7H18v4.5h3.2c.8 0 1.4.6 1.4 1.4v.4c0 .9-.7 1.6-1.6 1.6H11c-.9 0-1.6-.7-1.6-1.6v-.4c0-.8.6-1.4 1.4-1.4H14V15h-4.8C8 15 7 14 7 12.8Z" fill="#fff" />
      <Path d="M24.8 4.6 25.5 6.5 27.4 7.2 25.5 7.9 24.8 9.8 24.1 7.9 22.2 7.2 24.1 6.5Z" fill="#fff" />
    </Svg>
  );
}
