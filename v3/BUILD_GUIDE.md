# Build and verification

- Browser workspace: `python3 app.py --browser`
- Native local installation: `python3 app.py`
- Build without installing: `python3 app.py --build-app /tmp/highhxapp-validation.app`
- Inspect environment: `python3 app.py --doctor`
- Standard library tests: `python3 -m unittest discover -s tests -v`
- Browser workflow: install Playwright and Chromium, then run `HIGHHX_BROWSER_TESTS=1 python3 -m unittest discover -s tests -v`
- Optional development checks: `ruff check .`, `mypy` and `python3 -m pytest`

The native build uses the local Swift and Apple SDK tools, including `swiftc`, `sips` and `iconutil`. A writable Clang module cache can be supplied through `CLANG_MODULE_CACHE_PATH` and `SWIFT_MODULECACHE_PATH`. Ordinary local development requires no Apple Developer account. Distribution signing and notarization require separately provisioned credentials. The app runtime introduces no mandatory third-party Python install.

## Optional macOS distribution

Use `HIGHHX_MAC_SIGNING_IDENTITY` to sign the app with a distribution identity. Use `HIGHHX_MAC_PROVISIONING_PROFILE` if the signed app's entitlements require provisioning. Set `HIGHHX_SHARE_APP_GROUP` to a registered app group shared by the app and its `.share` bundle ID. Supply `HIGHHX_SHARE_PROVISIONING_PROFILE` if needed. The Share extension accepts selected plain text or web links and delivers them to Inbox.

Set `HIGHHX_ASSOCIATED_DOMAIN` to the hostname configured for the signed app. Host `/.well-known/apple-app-site-association` with an `applinks` entry for the signed app identifier and `/notes/open` route. Verify delivery from Safari after installing the signed build. The release script supports notarization when `HIGHHX_NOTARY_KEYCHAIN_PROFILE` names an existing Apple notary profile. The profile and signing identity belong in the local credential store or release runner.

## Network Extension build

See [network filter staging, signing and activation](docs/COMMERCIAL_UTILITIES.md#network-filter-release-workflow). The release script refuses unsigned filter staging. A filter release ZIP also needs `HIGHHX_NOTARY_KEYCHAIN_PROFILE` for submission and stapling.
