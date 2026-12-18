// Windows build fix: some C++ object paths (react-native-gesture-handler codegen, reanimated) go past the
// 260-character Windows limit, and ninja cannot create them. CMake shortens any object path longer than
// CMAKE_OBJECT_PATH_MAX by replacing its folder part with a hash, but for Android that limit is set very high.
// Setting it to 240 for every native library keeps the build under the limit, whatever Windows' long-path setting.
const { withProjectBuildGradle } = require('expo/config-plugins')

const MARK = 'CMAKE_OBJECT_PATH_MAX'
const BLOCK = `
// Windows: keep C++ object paths under 260 characters (added by plugins/withShortObjectPaths.js)
subprojects { sub ->
  ['com.android.library', 'com.android.application'].each { id ->
    sub.plugins.withId(id) {
      sub.android.defaultConfig.externalNativeBuild.cmake.arguments('-D${MARK}=240')
    }
  }
}
`

module.exports = function withShortObjectPaths(config) {
  return withProjectBuildGradle(config, (gradle) => {
    const text = gradle.modResults.contents
    if (text.includes(MARK)) return gradle
    // before the React Native root plugin: it sets up :app straight away, after which the setting comes too late
    const anchor = 'apply plugin: "expo-root-project"'
    gradle.modResults.contents = text.includes(anchor) ? text.replace(anchor, BLOCK.trim() + '\n\n' + anchor) : text + BLOCK
    return gradle
  })
}
