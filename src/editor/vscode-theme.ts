/** VS Code Dark+ / Light+ workbench colours for the editor tab. */
import { useTheme } from "../theme";

export function useVsTheme() {
  const t = useTheme();
  return t.dark
    ? {
        dark: true,
        titleBar: "#3C3C3C", titleFg: "#CCCCCC", commandCenter: "#2B2B2B", commandBorder: "#454545",
        activityBar: "#333333", activityFg: "#FFFFFF", activityInactive: "#858585", activityBadge: "#007ACC",
        sideBar: "#252526", sideBarFg: "#CCCCCC", sideBarTitle: "#BBBBBB", sectionHeader: "#2D2D30",
        listHover: "#2A2D2E", listActive: "#37373D", listFocus: "#094771", indentGuide: "#404040",
        tabsBg: "#252526", tabInactive: "#2D2D2D", tabActive: "#1E1E1E", tabActiveFg: "#FFFFFF", tabInactiveFg: "#969696", tabBorder: "#252526", tabActiveTop: "#007ACC",
        editorBg: "#1E1E1E", breadcrumbFg: "#A9A9A9", panelBg: "#1E1E1E", panelBorder: "#3C3C3C", panelTitleActive: "#E7E7E7",
        statusBg: "#007ACC", statusFg: "#FFFFFF", inputBg: "#3C3C3C", inputFg: "#CCCCCC", border: "#3C3C3C", placeholder: "#8B8B8B",
        folder: "#DCB67A", gitM: "#E2C08D", gitA: "#81B88B", gitD: "#C74E39", gitU: "#73C991", match: "#EA5C00",
      }
    : {
        dark: false,
        titleBar: "#DDDDDD", titleFg: "#333333", commandCenter: "#EEEEEE", commandBorder: "#C8C8C8",
        activityBar: "#2C2C2C", activityFg: "#FFFFFF", activityInactive: "#FFFFFF80", activityBadge: "#007ACC",
        sideBar: "#F3F3F3", sideBarFg: "#424242", sideBarTitle: "#6F6F6F", sectionHeader: "#E9E9E9",
        listHover: "#E8E8E8", listActive: "#E4E6F1", listFocus: "#CCE6FF", indentGuide: "#D3D3D3",
        tabsBg: "#F3F3F3", tabInactive: "#ECECEC", tabActive: "#FFFFFF", tabActiveFg: "#333333", tabInactiveFg: "#8E8E8E", tabBorder: "#F3F3F3", tabActiveTop: "#007ACC",
        editorBg: "#FFFFFF", breadcrumbFg: "#616161", panelBg: "#FFFFFF", panelBorder: "#E5E5E5", panelTitleActive: "#424242",
        statusBg: "#007ACC", statusFg: "#FFFFFF", inputBg: "#FFFFFF", inputFg: "#616161", border: "#CECECE", placeholder: "#767676",
        folder: "#C09553", gitM: "#895503", gitA: "#587C0C", gitD: "#AD0707", gitU: "#007100", match: "#C55A11",
      };
}

export type VsTheme = ReturnType<typeof useVsTheme>;
