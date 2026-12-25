# MetaVoid

MetaVoid is a small, browser-only utility for removing selected identifying metadata from JPEG and PNG image files. The first version processes files locally in the browser and makes a new download; it does not upload files to a server or overwrite the originals.

## Run locally

Open `index.html` in a modern browser, or serve this folder with any static file server. No package installation or build step is required.

Run the parser tests with Node.js 18 or later:

```sh
npm test
npm run check
```

## Supported cleanup

- JPEG: EXIF, XMP, IPTC, JUMBF/C2PA APP11 segments, and JPEG comments. ICC color profiles and image scan data are preserved.
- PNG: `eXIf`, text metadata (`tEXt`, `zTXt`, `iTXt`), `tIME`, and `caBX` provenance chunks. Image data and ICC color profile chunks are preserved.

The app rejects unsupported formats and files above 25 MB. It does not claim to find every possible metadata location or remove invisible watermarks. Metadata cleanup cannot control AI labels assigned by a social platform. Removing metadata can discard useful provenance or orientation details; inspect the downloaded copy before sharing.

## Privacy and security

- File bytes are read and processed in the active browser tab. No file upload, API, account, analytics, or persistent file storage exists in this project.
- The page uses system fonts and makes no third-party requests.
- The main page includes a restrictive Content Security Policy meta tag. When hosting publicly, configure equivalent or stronger response headers at the host, including Content-Security-Policy, X-Content-Type-Options, Referrer-Policy, and Permissions-Policy.
- Keep dependencies and hosting configuration minimal. Re-review the threat model before adding analytics, remote processing, accounts, or storage.

## Legal documents

`privacy.html` and `terms.html` are clearly labeled starter drafts. They are not legal advice and do not establish compliance for any jurisdiction. Before a public launch, configure a real contact address, confirm hosting behavior, and have counsel review the final documents against the jurisdictions and services involved.

## License

MIT. See [LICENSE](./LICENSE).
