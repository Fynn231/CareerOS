# Capture one job in the disposable sandbox

Use a separate Chrome test profile and fictional data only. Do not use private, account or application pages. No hosted destination is configured.

1. Start the local sandbox as described in [sandbox setup](sandbox.md). Sign in to the loopback workspace on port 3102 first.
2. In Chrome's extension manager, load the repository's `extension` folder unpacked in the test profile. Its only permissions are activeTab and scripting. There is no background worker, browsing history, storage, persistent site permission or outbound API.
3. On a controlled HTTPS test posting with a fictional JobPosting record, click the extension. Check company, title and path. Verify a query containing tracking values and a fragment is removed. Only recognized job identifiers can survive the query filter. A page with multiple structured postings is refused. With incomplete metadata, enter any missing details manually.
4. Select **Review in CareerOS**. The draft travels to the fixed local review page in the URL fragment and is cleared from the current history entry on mount. This reduces server logging. It does not guarantee privacy from browser history sync or other extensions. Never include private data.
5. Discard the first draft. Verify the tracker did not change. Repeat, edit the title and select **Save job**. Check the saved status in Prepare, no receipt and no XP. Repeat with the same link and verify the original job opens. A different link for the same employer and title requires review. The local capture function serializes repeated captures of the same clean link per owner. Other manual entry paths do not use this lock. Use a fresh sandbox reset to install the local-only function.
6. Check a signed-out session and a changed account. Reopen the popup after signing in. Remove the unpacked extension from the test profile after the pass.

The sandbox browser runner exercises the handoff after the popup. It does not install or validate Chrome's extension permissions. Offline tests exercise the metadata reader, popup form, fragment parser, review component and server action through synthetic browser and Auth boundaries and a local in-process PostgreSQL database.
