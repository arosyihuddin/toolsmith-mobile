/** Toolsmith clay brand mark. */
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id="toolsmithBlue" x1="12" y1="3" x2="50" y2="62" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#4b7cff" />
          <Stop offset="0.48" stopColor="#2861f4" />
          <Stop offset="1" stopColor="#1e4ed0" />
        </LinearGradient>
        <LinearGradient id="toolsmithGloss" x1="8" y1="5" x2="54" y2="48" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#fff" stopOpacity={0.34} />
          <Stop offset="0.55" stopColor="#fff" stopOpacity={0.04} />
          <Stop offset="1" stopColor="#fff" stopOpacity={0} />
        </LinearGradient>
        <LinearGradient id="toolsmithEnamel" x1="18" y1="15" x2="43" y2="51" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#fff" />
          <Stop offset="1" stopColor="#e7edff" />
        </LinearGradient>
      </Defs>
      <Rect x="3" y="4" width="58" height="58" rx="17" fill="#071f72" opacity={0.18} />
      <Rect x="3" y="2" width="58" height="58" rx="17" fill="url(#toolsmithBlue)" />
      <Rect
        x="3.8"
        y="2.8"
        width="56.4"
        height="56.4"
        rx="16.2"
        fill="url(#toolsmithGloss)"
        stroke="#fff"
        strokeOpacity={0.22}
        strokeWidth="1.2"
      />
      <Path
        d="M12 22h40c0 8-6 12-14 12v8l8 8H18l8-8v-8c-8 0-14-4-14-12z"
        fill="#071f72"
        opacity={0.24}
        transform="translate(0 2)"
      />
      <Path
        d="M12 22h40c0 8-6 12-14 12v8l8 8H18l8-8v-8c-8 0-14-4-14-12z"
        fill="url(#toolsmithEnamel)"
        stroke="#fff"
        strokeOpacity={0.72}
        strokeWidth={0.7}
        strokeLinejoin="round"
      />
      <Path
        d="M14 22.8h36"
        stroke="#fff"
        strokeOpacity={0.82}
        strokeWidth={1.4}
        strokeLinecap="round"
      />
    </Svg>
  );
}
