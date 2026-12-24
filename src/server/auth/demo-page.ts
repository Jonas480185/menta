import { DEMO_LOGIN_PATH } from "./redirects";

/** Plain HTML for visitors without an automatic sign-in: no database, no scripts, no assets. */
export function demoStartPage(next: string, { cookiesMissing = false } = {}): Response {
  const action = `${DEMO_LOGIN_PATH}?next=${encodeURIComponent(next)}`;
  const note = cookiesMissing ? "<p>Die Demo braucht Cookies, damit du angemeldet bleibst.</p>" : "";
  const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="robots" content="noindex">
<meta name="description" content="Demo von Menta, einem Ernährungstagebuch mit Beispieldaten.">
<title>Menta Demo</title>
</head>
<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1.5rem">
<h1>Menta Demo</h1>
<p>Menta ist ein Ernährungstagebuch. Die Demo zeigt ein gemeinsames Konto mit Beispieldaten.</p>
${note}
<form method="post" action="${action}"><button type="submit" style="font:inherit;min-height:44px;padding:0 1.25rem">Demo starten</button></form>
</body>
</html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
    },
  });
}
