# Rang website

Static pages served by Cloudflare Pages from the `web/` directory at getrang.com.

- `/` — landing page with the App Store link
- `/join/<code>` — invite landing page (`_redirects` rewrites it to `join.html`, which reads the code from the path)
- `/privacy`, `/support`, `/contact` (the address with a copy button), and `404.html` for anything else
- `/.well-known/apple-app-site-association` — universal links; `_headers` serves it as JSON

Placeholder to replace before launch: `APPSTOREID` in the App Store links. Contact is hello@getrang.com, forwarded by Cloudflare Email Routing.
