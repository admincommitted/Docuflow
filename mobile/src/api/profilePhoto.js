import { Platform } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { api } from './client'

const SIZE_PX = 512

/** Pick a square photo (camera or gallery), made small (512 px JPEG); null when cancelled. */
export async function pickProfilePhoto(source) {
  const options = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 }
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) throw new Error('Allow the camera for Ubiq 360 in the phone settings.')
  }
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options)
  if (result.canceled || !result.assets?.[0]) return null
  const asset = result.assets[0]
  const context = ImageManipulator.manipulate(asset.uri)
  // the web picker does not crop: take the middle square
  if (Platform.OS === 'web' && asset.width && asset.height && asset.width !== asset.height) {
    const side = Math.min(asset.width, asset.height)
    context.crop({ originX: (asset.width - side) / 2, originY: (asset.height - side) / 2, width: side, height: side })
  }
  context.resize({ width: SIZE_PX, height: SIZE_PX })
  const image = await (await context.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.75 })
  return image.uri
}

export const profilePhotoApi = {
  save: async (uri) => {
    const form = new FormData()
    if (Platform.OS === 'web') form.append('photo', await (await fetch(uri)).blob(), 'photo.jpg')
    else form.append('photo', { uri, name: 'photo.jpg', type: 'image/jpeg' })
    return api.put('/profile/photo', form, { headers: { 'Content-Type': 'multipart/form-data' } }).then((answer) => answer.data)
  },
  remove: () => api.delete('/profile/photo').then((answer) => answer.data),
}
