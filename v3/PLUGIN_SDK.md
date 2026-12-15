# Existing plugin interface

The desktop Plugin Studio manages local `.js` extensions under `.jot-plugins`. Existing plugins register through `Jot.plugin` and can contribute toolbar and slash commands, code block actions, home cards and settings hooks. The executable example is in the runtime's `PLUG_EXAMPLE`. Source edits can require approval again because trust is tracked by content hash. Plugin data continues under `.jot-plugin-data`.

The Studio is the trusted-local JavaScript extension API. Community packages use the declarative marketplace API below. They execute through the registry's permission-checked command dispatcher.

## Declarative packages

Use the Marketplace validator to load and validate a working starter package. An artifact is UTF-8 JSON with `schema: 1`, a manifest, and a list of commands. The manifest contains an ID, publisher ID, version, name, package kind and a list of permissions. The optional `app` and `dependencies` fields provide inclusive `min` and `max` release versions. Commands can contribute to the editor, menu, sidebar or dashboard. See [package_contract.py](highhxapp/package_contract.py) for operation and permission names. String settings can be interpolated as `{{setting:setting-id}}`.

Import unsigned packages locally and review their permissions at installation. Activate a package to expose its commands. Deactivate to unload them. Older versions remain available for rollback. Publisher pins are local to the vault. Confirm a key fingerprint with the publisher through a separate trusted channel.

## HTTPS registry protocol

Serve a JSON document with `schema: 1` and a `packages` array. Each array entry must include `artifact` (the exact UTF-8 JSON as a string), `sha256` (lowercase SHA-256 hex), and `signature` (base64 of a SHA-256 RSA or ECDSA signature over the raw artifact bytes). Use an RSA public key of at least 2048 bits or an approved NIST elliptic curve key in SubjectPublicKeyInfo PEM format. The client requires a pinned publisher key and HTTPS with validated certificates. Responses are capped at 12 MiB, with up to 150 artifacts per fetch. Package reports stay in the local registry and can be exported.
