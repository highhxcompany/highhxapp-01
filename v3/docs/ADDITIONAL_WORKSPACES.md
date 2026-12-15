# Additional workspaces

Open **Workspaces** in the HIGHHXAPP sidebar. The Developer and Vibe coding sections use an explicit local project folder. Freelancer, Job search and Professional records live in the current vault.

## Developer and Vibe coding

- A project launcher runs commands as argument arrays. Each step has a label, a command and a role. Use the Service role for an application server, Database for a database process, Terminal for an interactive session, and Deployment to record a deployment execution. An optional `health_url` is checked with an HTTP HEAD request. Dependency checks use the tools installed on the machine and can contact the configured package registry.
- Project ports are associated with existing managed jobs. System-wide port inventory and termination use `lsof` and `ps` on supported POSIX systems. Termination rechecks process ownership and identity.
- Environment profiles store designated secrets in the system credential store. The .env editor writes ordinary project files with private filesystem permissions. Keep plaintext environment files outside version control.
- The mock server listens on loopback and requires its generated bearer token. Saved routes configure exact paths, verbs, responses, headers and delays. Running it needs permission to bind a local port.
- Context export creates a Markdown download from explicitly selected project files. Nothing is sent to an assistant or service. Checkpoints include the selected text files, and patch previews require the original revisions before applying. Text patches use unified diff syntax or a JSON map of full replacements.
- Live browser preview loads a local service in a sandboxed frame. The inspector measures inert HTML and inline styles from an eligible project file or local HTTP response. It does not run site scripts or load external assets for inspection. Use the browser's developer tools for script-generated DOM and external stylesheet debugging.

## Freelancer, Job search and Professional

- Client portals publish an explicitly reviewed snapshot of project progress and milestones. They can include up to ten selected vault files, each up to 3 MiB. Viewer invitations and file access use the existing HTTPS collaboration listener. Team knowledge supports the same read-only publishing flow.
- Documents and resumes use editable Markdown. The agreement tools provide editable document outlines for user-supplied terms. Resume printing uses single-column semantic HTML. PDF export uses the browser print dialog.
- Hourly billing uses stored time entries and the invoice ledger. Billable hours are rounded to three decimal places per line. Payment tracking displays pending, partial, overdue and received amounts from the same ledger.
- Coding practice supports manual records and links to LeetCode, Codeforces and GitHub. Professional reports use UTC reporting windows and editable Markdown templates. Record collections can import and export their current records as JSON.

## Required setup

Remote portal and team sharing require an installed pycrdt package and a configured HTTPS collaboration listener. Protected profile secrets require a working platform credential store. Deployment commands and external audit tools may need their own infrastructure or credentials. The browser smoke check covered workspace entry, snippet persistence, quotations, launcher execution, saved mock configuration, and patch restoration. Full verification remains deferred.
