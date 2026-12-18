# Docuflow Mobile

The phone app of Docuflow (Expo SDK 58, Expo Router, NativeWind). It uses the same backend as the web app.
The plan and the steps are in `../mobile-PLAN.md`.

## Run it on your phone (Expo Go)

1. Install **Expo Go** from the Play Store / App Store.
2. In `mobile/.env`, put the address of a Docuflow backend that the phone can reach (the phone and that PC on the
   same Wi-Fi). `localhost` does not work on a phone, so use the PC's IP:
   - office PC: `EXPO_PUBLIC_API_URL=http://192.168.1.211:5002`
   - this laptop (backend `npm run dev`): `EXPO_PUBLIC_API_URL=http://<laptop IP>:5100` (find the IP with `ipconfig`)
3. Start it and scan the QR code with Expo Go (Android) or the camera (iPhone):
   ```
   cd mobile
   npm start
   ```
   After changing `.env`, stop it and start again with `npx expo start --clear`.

`npm run web` opens the same app in the browser (only for a quick look; the phone is the real target).

## Layout

```
src/app/            screens (Expo Router: one file = one screen)
  _layout.js        providers, sign-in guard, session refresh
  login.js
  (tabs)/           floating tab bar: Home, Jobs, DSR, Work queue, Profile
src/components/     Text (font + colour), ui (Screen, Card, Button, Field, Segmented, ConfirmDialog), FloatingTabBar
src/theme/          the web app's colour themes, fonts and text sizes
src/store/          session (secure store) and appearance (saved on the server too)
src/api/client.js   axios: token, plain error messages
```
