# Rang website

Static pages served by Cloudflare Pages from the `web/` directory at getrang.com.

- `/` — landing page with the App Store link
- `/join/<code>` — invite landing page (`_redirects` rewrites it to `join/index.html`, which reads the code from the path)
- `/privacy`, `/support`
- `/.well-known/apple-app-site-association` — universal links; `_headers` serves it as JSON

Placeholders to replace before launch: `APPSTOREID` in the App Store links, `SUPPORT_EMAIL` in privacy and support.
