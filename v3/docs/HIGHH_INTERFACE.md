# HIGHH desktop interface

The desktop shell opens Home for vault owners. The activity rail opens workspace directories, and the secondary sidebar shows tools for the selected workspace. Knowledge also shows the existing note tree. The previous reader interface remains available for shared vaults.

All Tools searches the same registry that powers the activity rail, quick actions, favorites and workspace tabs. Press Control+Alt+K or Command+Option+K to search tools and notes from anywhere in the main shell. The existing Quick Capture and IDE command palette retain their shortcuts. Use the settings Appearance section to select a palette, display mode, accent, texture and document typography.

The [feature catalog](../highhxapp/frontend/feature_catalog.json) describes static destinations. The [routing module](../highhxapp/frontend/feature_registry.js) maps those destinations to existing entry functions and incorporates the live toolbox catalogue. Reuse an existing workspace entry when adding a tool. Use the required permission and dependency fields to surface availability before launch. Backend authorization remains authoritative.

The [integration inventory](FRONTEND_AUDIT.md) maps existing requirement IDs to registered workflows and source locations. Regenerate it with `python3 scripts/frontend_audit.py` after changing registry references or checklist entries.

Note collections save the search expression and folder in local preferences for the current vault. Each collection uses the existing FTS index to display current results. Graph navigation pages through large filtered collections and draws relationships between the nodes on the current page. Development includes a direct Log viewer that filters project processes and opens their existing live log stream.

The utility category selector searches across workspaces. Selecting a workspace returns to workspace filtering. The Pinned collection and the contextual sidebar share the same saved pins. Drag the resize handle in a utility header or focus it and use the arrow keys. Enter restores the default width. Headings prefer Satoshi when installed and fall back to the normal interface font stack.
