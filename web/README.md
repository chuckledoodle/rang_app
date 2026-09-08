# Rang website

Static pages served by Vercel with the project's root directory set to `web/`.

- `/` — landing page with the App Store link
- `/join/<code>` — invite landing page (rewritten to `join/index.html`, which reads the code from the path)
- `/privacy`, `/support`
- `/.well-known/apple-app-site-association` — universal links; served as JSON with no redirect

Placeholders to replace before launch: `TEAMID` in the AASA file, `APPSTOREID` in the App Store links, `SUPPORT_EMAIL` in privacy and support.
