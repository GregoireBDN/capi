# Capi en app Expo (essai)

Two flows of Capi rebuilt with Expo, the home screen and adding an expense, to
compare their feel with the web app on a real iPhone. A trial: never merged as
is, outside the pnpm workspace, the CI and the images.

```bash
cd trials/expo
pnpm install
pnpm start          # then open the QR code in Expo Go (SDK 58, App Store)
```

- It talks to the unchanged API through the web origin, with the web app's
  session cookies: staging by default (demo data, Tailscale on), another one
  with `EXPO_PUBLIC_API_URL`.
- « Compte démo » signs in `usertest@finances.test`. Another account goes
  through its second step (email code or authenticator app).
- Left out: receipt, sharing, income and transfers, « Quelqu'un d'autre », the
  shared budgets, and the dashboard elements other than Budgets suivis, Le
  mois, Soldes and Patrimoine.
- Fonts: static cuts of Instrument Sans (OFL, `packages/ui/src/fonts/OFL.txt`).
