# WebAgent

## [中文](readme_zh.md)
A browser-based local and cloud AI chat and virtual Agent workspace featuring multi-chat management, a virtual Linux filesystem, a plain-text tag Agent mode, multi-provider API adaptation (`api.js`), and a sandboxed canvas runner (`gui.js`).

## Attribution & Modification Notice

This project began as a modified version of an existing single-file chat prototype downloaded from the web (retaining the original purple theme and basic chat interaction layout). Because source metadata was not preserved during earlier edits, the **original author, repository URL, and original license can no longer be verified**.

- If you are the original author or a rights holder and would like credit added, notices updated, or concerns addressed, please reach out so it can be handled promptly.
- This notice is for provenance transparency only and does not claim original copyright over the upstream code.

### Key Modifications & Extensions

- Frontend & state management (`本地ai平台.html`): removed mandatory external CDN dependencies in favor of built-in Markdown rendering, chat persistence, context trimming, and per-chat virtual filesystems
- API adaptation (`api.js`): added cloud provider presets, per-origin API key storage, and endpoint/parameter compatibility handling
- Commands & canvas GUI (`gui.js`): expanded virtual shell commands and added a `render` canvas runner backed by a sandboxed `<iframe>` and `OffscreenCanvas` Worker[cite: 1, 2, 3, 4]

## Project Structure

- `本地ai平台.html`: main UI, chat streaming, virtual filesystem, and Agent loop
- `api.js`: cloud provider list, API key handling, and `fetch` adapter
- `gui.js`: extra shell commands and canvas window sandbox
- `index.html`: earlier reference prototype (omit from public deployment if kept only for comparison)[cite: 1, 2, 3, 4]

## Security & Usage Notice

- **No API encryption currently**: this project currently does not encrypt API traffic or API keys; if persistence is enabled, keys may remain in browser storage in plaintext.
- **Verify no screen monitoring is active**: before using it, make sure no browser extensions, screen recorders, remote monitors, or capture tools are watching your screen.
- **Delete API keys before closing**: manually clear or delete your API key before closing the tab/browser or ending the session to reduce exposure.
- **Connection & sandbox boundaries**: verify CORS settings for local servers; the virtual filesystem and canvas runner are browser-side simulations, not full OS isolation.[cite: 1, 2, 3]

## License

The original upstream license is unknown. Clearly scope any license terms you attach to your own additions, and avoid commercial closed-source distribution until upstream rights are clarified.[cite: 1, 2, 3, 4]
