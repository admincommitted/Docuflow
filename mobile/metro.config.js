const { getDefaultConfig } = require('expo/metro-config')
const { withNativeWind } = require('nativewind/metro')

// inlineRem: false keeps text-sm, p-3 … tied to rem on the phone, so Profile > Text size (rem.set) resizes the whole
// app; with the default (14) every size is fixed when the app is built and the setting does nothing on a phone
module.exports = withNativeWind(getDefaultConfig(__dirname), { input: './global.css', inlineRem: false })
