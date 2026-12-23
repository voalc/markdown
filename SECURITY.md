# Security Policy

Markdown Studio runs entirely in the browser and sends nothing you type anywhere. (Pictures and other media in a
document load from the sites it names.) The most likely
security issues are cross-site scripting (for example pasted HTML or Markdown that makes the preview
run a script) and unsafe URLs.

## HTML in documents

Unsafe tags and attributes are filtered out of every output (`src/js/utils/html-policy.js`). The preview
also prefixes ids and names, contains positioned elements and asks before a form is submitted. The
library's output and copied or exported HTML do not have those three protections.

## Extensions

The website can download extensions, and only those listed in `src/js/extensions/approved.js`.

- Each is pinned to a full commit and a SHA-256 checksum, checked on download and on every load.
- A new version reaches the website only when a maintainer pins it and deploys; you are then
  asked again.
- Nothing is downloaded until you agree. The repository host then sees your IP address; your
  drafts are not sent. The file is kept in this browser.
- A downloaded extension is JSON data, not code. It cannot read drafts, run scripts, or show HTML
  that the safety policy filters out.

The library never uses the network. Extensions you pass to it in JavaScript are your own code and
are **not sandboxed**; `rawHtml()` and `allow` switch off parts of the safety policy.

## Third-party code

The Mermaid library is the one script loaded from another site (jsDelivr). Its version is fixed and
the browser checks it against an integrity hash.

**Reporting:** please use GitHub's private
[security advisory form](https://github.com/voalc/markdown/security/advisories/new)
instead of a public issue. Include the input text that triggers the problem and your browser.
You will get a reply as soon as the maintainer can, usually within a week.

**Supported version:** the latest release / `main`.
