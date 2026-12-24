# Vasool360 Mobile

Flutter Android app that signs in to the existing Vasool360 Express API. The signed-in CRM role controls which server operations are allowed.

## Current mobile flows

- CRM username/password login and branch selection.
- Secure JWT storage on the device.
- CRM bootstrap data with a last-synced read-only snapshot when the API is unavailable.
- Active loan and customer view; Collection Staff are limited to their assigned line.
- Collection route ordering from the CRM route setup and Google Maps navigation for customers with GPS coordinates.
- FIFO cash collection posted to the CRM collection endpoint with a unique client transaction ID and current GPS when permission is granted.
- Pending collection queue saved on-device and manually synced when the CRM connection returns.

The mobile app uses the CRM API at `/api`; it does not connect to MySQL directly. The API remains responsible for authentication, role permissions, login windows, accounting entries, schedule allocation, and persistence.

## Run locally

Start the unified CRM server on the PC first with `npm run dev`. The CRM UI and API listen together on port `3000`.

```powershell
flutter pub get
flutter run
```

The default API URL is `http://10.0.2.2:3000/api` for the Android emulator. On a physical phone, set the API URL in the sign-in screen to the PC's LAN IP, for example `http://192.168.1.20:3000/api`. The phone and PC need to reach each other on the same network, and the PC firewall must allow the API port.

Use HTTPS for hosted/production deployments. Cleartext HTTP is enabled for local development only.

## Build Android release

```powershell
flutter build apk --release
```

Output: `build/app/outputs/flutter-apk/app-release.apk`.

This project currently ships one role-aware APK. Sign in with the existing CRM Admin or Collection Staff account; permissions come from the CRM server.
