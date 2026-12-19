# Builds the Ubiq 360 Android app on this laptop.
# Usage:  .\build-apk.ps1                       (public API, http://125.63.69.36:5002) -> dist\ubiq360.apk
#         .\build-apk.ps1 -ApiUrl http://192.168.1.211:5002 (office Wi-Fi only)
#         .\build-apk.ps1 -Bundle               Play Store upload -> dist\ubiq360.aab (64 + 32 bit phones)
# The APK is 64-bit phones only (arm64, every phone of the last ~8 years). Play needs the upload key's settings file
# (see plugins/withReleaseSigning.js); without it the build is signed with the debug key and Play refuses it.
#
# Why the copy: Windows stops at 260-character paths, and the C++ parts (reanimated) go past it when built
# from D:\Commited\docuflow\mobile. Gradle always uses the real folder path (a subst drive letter does not help),
# so the app is mirrored to a short folder and built there. Only changed files are copied after the first run.
param([string]$ApiUrl = 'http://125.63.69.36:5002', [string]$BuildDir = 'D:\dfb', [switch]$Bundle)

$env:JAVA_HOME = 'D:\Android\jdk17'
$env:ANDROID_HOME = 'D:\Android\sdk'
$env:ANDROID_USER_HOME = 'D:\Android\.android'
$env:GRADLE_USER_HOME = 'D:\Android\.gradle'
$env:EXPO_PUBLIC_API_URL = $ApiUrl   # baked into the app at build time; .env is not used for this
$env:NODE_ENV = 'production'

$project = $PSScriptRoot
# mirror the app, but keep the build folder's own Gradle / C++ outputs so the next build is quick
robocopy $project $BuildDir /MIR /NFL /NDL /NJH /NJS /NP /R:1 /W:1 `
  /XD "$project\android" "$project\dist" .cxx .expo | Out-Null
if ($LASTEXITCODE -ge 8) { throw "Copy to $BuildDir failed" }
# /MIR: files no longer in the project (an old package folder) go too; build caches are kept
robocopy "$project\android" "$BuildDir\android" /MIR /NFL /NDL /NJH /NJS /NP /R:1 /W:1 /XD .cxx .gradle build | Out-Null

Set-Location $BuildDir
# the android folder is generated; make it again after app.json or a native package changes
if (-not (Test-Path android)) { npx expo prebuild --platform android --no-install }
# CMake 3.31.6 brings ninja 1.12, which can use paths over 260 characters (Windows long paths must be on)
"sdk.dir=D\:/Android/sdk`ncmake.dir=D\:/Android/sdk/cmake/3.31.6" | Out-File -Encoding ascii android\local.properties
# the JS bundle's images and fonts land here and are never cleaned by Gradle: old files (fonts no longer used)
# would be packed into the APK again, so start them fresh every build
Remove-Item -Recurse -Force android\app\build\generated\res\react, android\app\build\generated\assets\react -ErrorAction SilentlyContinue
Set-Location android
if ($Bundle) { .\gradlew.bat bundleRelease '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a' --no-daemon }
else { .\gradlew.bat assembleRelease '-PreactNativeArchitectures=arm64-v8a' --no-daemon }
$ok = $LASTEXITCODE -eq 0
Set-Location $project
if (-not $ok) { exit 1 }

New-Item -ItemType Directory -Force "$project\dist" | Out-Null
if ($Bundle) {
  Copy-Item "$BuildDir\android\app\build\outputs\bundle\release\app-release.aab" "$project\dist\ubiq360.aab" -Force
  Write-Host "AAB for Play: $project\dist\ubiq360.aab"
} else {
  Copy-Item "$BuildDir\android\app\build\outputs\apk\release\app-release.apk" "$project\dist\ubiq360.apk" -Force
  Write-Host "APK: $project\dist\ubiq360.apk"
}
