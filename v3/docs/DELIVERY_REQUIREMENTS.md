# Delivery and commerce requirements

Each row adds one unique requirement unless mapped to an earlier ID. IMPLEMENTED describes a source path. Provider certification and device verification are separate.

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| PAY-001 | Payment service abstraction | IMPLEMENTED | — | services/commerce.py Provider |
| PAY-002 | Free plan | IMPLEMENTED | — | Policy |
| PAY-003 | Pro plan | IMPLEMENTED | — | PLANS |
| PAY-004 | Premium plan | IMPLEMENTED | — | PLANS |
| PAY-005 | Lifetime plan | IMPLEMENTED | — | Ledger |
| PAY-006 | Subscription lifecycle | PARTIAL | — | Stripe event processing exists. Store reconciliation outstanding |
| PAY-007 | Feature entitlements | IMPLEMENTED | — | Policy.permits |
| PAY-008 | Feature flags | IMPLEMENTED | — | Policy.environment |
| PAY-009 | License activation | IMPLEMENTED | — | Ledger.redeem |
| PAY-010 | License validation | IMPLEMENTED | — | Account binding, expiry and revocation |
| PAY-011 | Purchase restoration | PARTIAL | — | Subscription refresh. Non-recurring provider reconciliation incomplete |
| PAY-012 | Trial management | IMPLEMENTED | — | Single trial per account, time-limited grant |
| PAY-013 | Billing history | IMPLEMENTED | — | Account ledger |
| PAY-014 | Invoices | PARTIAL | — | Invoice records only |
| PAY-015 | Discount codes | IMPLEMENTED | — | Hosted checkout promotion codes |
| PAY-016 | Promotional grants | IMPLEMENTED | — | Single-use per account and global usage cap |
| PAY-017 | Payment webhooks | PARTIAL | — | Signed Stripe events only |
| PAY-018 | Refunds | PARTIAL | — | Approved direct lifetime refund requests |
| PAY-019 | Cancellation | PARTIAL | — | Stripe period-end cancellation |
| PAY-020 | StoreKit preparation | MISSING | — | — |
| PAY-021 | Play Billing preparation | MISSING | — | — |
| PAY-022 | Stripe preparation | IMPLEMENTED | — | Server-only adapter |
| PAY-023 | Billing routes off by default | IMPLEMENTED | — | Disabled WSGI returns 404 before provider and database access |
| PAY-024 | Free access with no prompts | IMPLEMENTED | — | Default policy permits every capability. No checkout registered in the app |
| PAY-025 | Centralized future activation | PARTIAL | — | Server switch exists. Store backend verification and client entitlement distribution remain |
| UPD-001 | Sparkle 2 integration | PARTIAL | APPLE-017 | Direct-only linking and app delegate. Framework unavailable locally |
| UPD-002 | Manual native update checks | IMPLEMENTED | — | DistributionUpdates |
| UPD-003 | Signed appcast | PARTIAL | — | Feed verification configuration. Publishing pending |
| UPD-004 | Automatic background downloads | IMPLEMENTED | — | Sparkle SUAutomaticallyUpdate |
| UPD-005 | Version compatibility | PARTIAL | — | Appcast minimum system version needs release tooling |
| UPD-006 | Install and restart | PARTIAL | — | Standard updater controller, signed build needed |
| UPD-007 | Play flexible flow | IMPLEMENTED | — | play Updates.java |
| UPD-008 | Play immediate flow | IMPLEMENTED | — | play Updates.java |
| UPD-009 | Android version checks | IMPLEMENTED | — | Both Updates adapters |
| UPD-010 | Android update notifications | IMPLEMENTED | — | Focus.notify |
| UPD-011 | Direct APK updates | IMPLEMENTED | — | HTTPS, hash, version, exact package signer, PackageInstaller confirmation |
| UPD-012 | Mac App Store updates | IMPLEMENTED | — | Store build excludes Sparkle and delegates to App Store |
| ROUTE-001 | Central workspace navigation | EXISTING | INTEG-010 | ApplicationShell |
| ROUTE-002 | Settings route | EXISTING | — | openSettings |
| ROUTE-003 | Account route | PARTIAL | — | Authenticated billing API |
| ROUTE-004 | Billing route | IMPLEMENTED | — | Disabled by default |
| ROUTE-005 | Subscription route | IMPLEMENTED | — | WSGI |
| ROUTE-006 | Licensing route | IMPLEMENTED | — | WSGI |
| ROUTE-007 | Updates route | PARTIAL | — | Native menu and About |
| ROUTE-008 | Release notes route | MISSING | — | — |
| ROUTE-009 | Notification settings route | PARTIAL | — | Reminder preferences |
| ROUTE-010 | Permissions route | PARTIAL | — | Security workspace |
| ROUTE-011 | Backup and restore route | PARTIAL | — | Storage settings |
| ROUTE-012 | Feature flag route | IMPLEMENTED | — | WSGI |
| ROUTE-013 | Platform services route | PARTIAL | — | WorkspacePlatform |
| ROUTE-014 | Tool deep links | PARTIAL | — | Native URL handoff |
| ROUTE-015 | History | EXISTING | — | ApplicationShell history |
| ROUTE-016 | Persistent navigation preferences | EXISTING | — | ApplicationShell store |
| RELEASE-001 | Mac PKG | MISSING | — | — |
| RELEASE-002 | Store submission configuration | PARTIAL | — | Store entitlements. Sandbox adaptation required |
| RELEASE-003 | Android signing | IMPLEMENTED | — | Environment-backed Gradle signingConfigs |
| RELEASE-004 | Play submission configuration | PARTIAL | — | Play flavor, signing and AAB |
| RELEASE-005 | Direct Android release | PARTIAL | — | Direct APK compiles. Distribution pipeline pending |
| RELEASE-006 | Changelog generation | MISSING | — | — |
| RELEASE-007 | Secure credential configuration | PARTIAL | — | Server environment and release keychain |
