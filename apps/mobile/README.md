# Premium Pharmacy Expo App

Native customer app for the pharmacy store. It reuses the Express API and preserves pharmacist-review safety rules.

Included flows:

- Public catalogue and pack-aware cart
- Guest or signed-in store-pickup checkout
- Secure bearer-token sign-in with optional 2FA
- Private order history
- Private or guest prescription document upload for pharmacist review
- Android FCM token registration after explicit notification opt-in
- Cloudflare Turnstile WebView challenge for production login and prescription submission

## Start

```powershell
npm install
$env:EXPO_PUBLIC_API_URL="http://YOUR-LAN-IP:5001/api"
npm run start --workspace @pharmacy/mobile
```

Use a LAN-accessible API URL on a physical device. Add FCM credentials before enabling native push notifications.

For Android FCM builds, provide the Firebase `google-services.json` file through the secure EAS build configuration. Do not commit it to Git.
