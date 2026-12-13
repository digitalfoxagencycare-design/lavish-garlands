# Android handoff

The two Capacitor 8 projects share the existing storefront and admin modules. The customer project opens / and the admin project starts at /admin. Each bundles only its own commerce entry point. Both target https://lavishgarlands.com/api/v1 via HTTPS. Deploy the updated API with the exact https://localhost Capacitor origin allowlisted before testing signed-in flows. Keep all private keys on the server.

## Windows build

Use Node 22.14+ and JDK 21. Install the Android SDK matching android/variables.gradle and set ANDROID_HOME. From a fresh checkout on main run the following in PowerShell.

```powershell
npm.cmd ci
npm.cmd ci --prefix backend
npm.cmd run build
foreach ($role in 'customer','admin') {
  Push-Location "apps/$role-android"
  npm.cmd ci
  npm.cmd run build
  npx.cmd cap sync android
  Pop-Location
}
node apps/verify.mjs
```

The mobile build uses Sharp from backend dependencies to resize the existing flower mark. A per-app .env.production file may override VITE_API_URL with a public HTTPS Cloud Run origin ending in /api/v1. Do not use secrets in the app environment. If the API is unreachable the customer sees the bundled enquiry catalog only. Admin sign-in needs a working API.

Open each android directory separately in Android Studio or run `gradlew.bat assembleDebug` from that directory. The debug APK is in app/build/outputs/apk/debug/. Keep release signing keys outside the repository. Never ship a debug APK.

## Device acceptance

Check phone and tablet rotation, gesture and three-button navigation, safe areas, system Back from dialogs and admin editing, and external WhatsApp handoff. Check camera capture and file selection, JPEG compression, catalog refresh and role separation on a device. Use an isolated test API for Razorpay checkout, refunds and courier rides. The Chromium suite simulates the native back listener and camera file selection. It does not compile the native app or place real transactions.
