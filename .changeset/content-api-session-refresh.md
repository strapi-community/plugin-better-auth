---
"@strapi-community/plugin-better-auth": patch
---

Fix session renewals triggered by Content API requests being lost. The session resolver now sends the renewed session cookie (and `set-auth-token` for bearer clients) back on the Content API response, instead of extending the session in the database while the client keeps the old cookie. Add the `contentApi.refreshSession` option (default `true`) to read the session without renewing it, for setups where the Content API is called from a server that does not forward `Set-Cookie` to the browser.
