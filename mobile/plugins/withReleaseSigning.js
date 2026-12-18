// Play Store signing: the release build is signed with the upload key when its settings file exists
// (UBIQ_SIGNING_PROPS, default D:/Android/ubiq360-signing.properties, kept outside the project and never committed):
//   storeFile=D:/Android/ubiq360-upload.jks
//   storePassword=...
//   keyAlias=upload
//   keyPassword=...
// Without the file the release build stays signed with the debug key (fine for installing by hand, not for Play).
const { withAppBuildGradle } = require('expo/config-plugins')

const MARK = 'ubiqSigningProps'

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (gradle) => {
    let text = gradle.modResults.contents
    if (text.includes(MARK)) return gradle
    text = text.replace(
      /\n\s*signingConfigs \{\n/,
      (found) => `
def ${MARK}File = file(System.getenv("UBIQ_SIGNING_PROPS") ?: "D:/Android/ubiq360-signing.properties")
def ${MARK} = new Properties()
if (${MARK}File.exists()) { ${MARK}File.withInputStream { ${MARK}.load(it) } }
${found}        release {
            if (${MARK}File.exists()) {
                storeFile file(${MARK}['storeFile'])
                storePassword ${MARK}['storePassword']
                keyAlias ${MARK}['keyAlias']
                keyPassword ${MARK}['keyPassword']
            }
        }
`,
    )
    // buildTypes: debug { signingConfig debug } release { signingConfig debug } -> the release one uses the upload key
    const releaseAt = text.indexOf('release {', text.indexOf('buildTypes {'))
    const signAt = text.indexOf('signingConfig signingConfigs.debug', releaseAt)
    if (releaseAt > 0 && signAt > 0) {
      text =
        text.slice(0, signAt) +
        `signingConfig ${MARK}File.exists() ? signingConfigs.release : signingConfigs.debug` +
        text.slice(signAt + 'signingConfig signingConfigs.debug'.length)
    }
    gradle.modResults.contents = text
    return gradle
  })
}
