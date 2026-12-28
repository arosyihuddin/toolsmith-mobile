/**
 * Expo config plugin: android/app/build.gradle reads versionName and
 * versionCode from app.json at build time, instead of the values copied in
 * when `expo prebuild` ran. Bumping app.json is then enough for a release,
 * even with an android/ folder generated long ago.
 */
const { withAppBuildGradle } = require("@expo/config-plugins");

const MARK = "// toolsmith: version from app.json";
const READER = `${MARK}
def toolsmithAppJson = new groovy.json.JsonSlurper().parse(new File(projectRoot, "app.json")).expo
`;

/** Rewrites build.gradle source; safe to run more than once. */
function transform(src) {
  if (!src.includes(MARK)) {
    if (!/def projectRoot = .*\n/.test(src)) throw new Error("with-app-json-version: 'def projectRoot' not found in build.gradle");
    src = src.replace(/(def projectRoot = .*\n)/, `$1\n${READER}`);
  }
  return src
    .replace(/versionCode \d+\b/, "versionCode toolsmithAppJson.android.versionCode as Integer")
    .replace(/versionName "[^"]*"/, "versionName toolsmithAppJson.version");
}

module.exports = function withAppJsonVersion(config) {
  return withAppBuildGradle(config, (mod) => {
    mod.modResults.contents = transform(mod.modResults.contents);
    return mod;
  });
};
module.exports.transform = transform;
