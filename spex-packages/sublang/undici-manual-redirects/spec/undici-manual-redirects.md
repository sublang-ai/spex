<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# undici-manual-redirects: Manual HTTP Redirects in Undici

## Intent

This package describes how a server-side caller can inspect an HTTP redirect without sending a request to its target.

## External Behavior

- The client is Undici's `fetch` with its default dispatcher, as documented for Undici 6.21.2 [[1]] and 7.22.0 [[2]].
- For the built-in `fetch` in Node.js, `process.versions.undici` identifies the bundled implementation [[8]].
- A redirect status is 301, 302, 303, 307 or 308 [[3]].

### undici-manual-redirects-1

When a caller supplies an HTTP or HTTPS URL to `fetch` and omits `redirect`, the client shall use the `follow` mode by default [[4]].

### undici-manual-redirects-2

Where the caller sets `redirect: "manual"`, when the requested server returns a redirect status, the client shall issue no follow-up request to the `Location` as a result of that redirect [[1]] [[2]] [[5]]:

- This holds for targets on the same origin and on another origin.
- The decision occurs after the original request has reached the server. It cannot withhold data already sent to that server.

### undici-manual-redirects-3

Where the caller sets `redirect: "manual"`, when a fetch otherwise succeeds with a redirect status, Undici shall fulfill the promise with the actual redirect response [[1]] [[2]]:

- The caller can read the status and any `Location` header. The Fetch Standard's opaque redirect filter for non-navigation requests would hide them [[5]] [[9]].
- `response.ok` is false because the status lies outside 200–299 [[6]] [[7]].

## Verification

### undici-manual-redirects-4

When a caller fetches a URL with the default options and the server replies with 302 and a valid `Location` for a second server returning 200, the integration test shall observe the GET at the second server and its response at the caller [[undici-manual-redirects-1](#undici-manual-redirects-1)].

### undici-manual-redirects-5

When an integration test sends a GET and a PUT with a sample body in manual mode for each redirect status, with a target path first on the same server and then on a second port, it shall verify each exchange using two HTTP servers that read the full request before replying:

- The initial endpoint receives the request, including the PUT body before it replies, and neither server receives a request for the target path [[undici-manual-redirects-2](#undici-manual-redirects-2)].
- The promise fulfills, the status and `Location` match the initial server's reply and `ok` is false [[undici-manual-redirects-3](#undici-manual-redirects-3)].

## References

[1]: https://github.com/nodejs/undici/blob/v6.21.2/README.md#manual-redirect "Undici 6.21.2, Manual Redirect"
[2]: https://github.com/nodejs/undici/blob/v7.22.0/README.md#manual-redirect "Undici 7.22.0, Manual Redirect"
[3]: https://fetch.spec.whatwg.org/#redirect-status "Fetch Standard, redirect status"
[4]: https://fetch.spec.whatwg.org/#concept-request-redirect-mode "Fetch Standard, request redirect mode"
[5]: https://fetch.spec.whatwg.org/#http-fetch "Fetch Standard, HTTP fetch"
[6]: https://fetch.spec.whatwg.org/#dom-response-ok "Fetch Standard, Response.ok"
[7]: https://fetch.spec.whatwg.org/#ok-status "Fetch Standard, ok status"
[8]: https://nodejs.org/api/globals.html#fetch "Node.js, fetch and the bundled Undici version"
[9]: https://fetch.spec.whatwg.org/#concept-filtered-response-opaque-redirect "Fetch Standard, opaque-redirect filtered response"
