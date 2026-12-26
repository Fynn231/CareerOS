# Public demo release checks

No deploy is authorized by this document. The Pages workflow must remain manual. Before a release the owner must verify a protected github-pages environment with the owner as required reviewer. A command-line flag cannot grant deployment authority.

1. Require a clean tree, recorded commit, successful exact-commit gates and independent review. Record the previous known-good deployment and artifact first.
2. Only an owner-authorized release may run the protected workflow. Retain the exact deployed artifact and deployment ID. A locally rebuilt export may have different asset names.
3. After approval and deployment, extract the corresponding Pages artifact into an empty out directory on the verification host. Run `npm run smoke:pages -- --compare-approved-artifact`. This read-only comparison checks the fixed project address for the three expected pages and their directly referenced assets. It sends no credentials, executes no remote code and follows no redirects. Any missing or changed resource fails the comparison. No raw HTML or responses belong in the run log.
4. Independently open each public route in a clean profile. Test keyboard navigation, CSS, a fictional tracker change and refresh. Verify no private session or real data appears. Record the commit, artifact and outcome separately from CI.
5. On failure stop promotion. Preserve the result, compare the deployed commit with the intended artifact, and obtain a separate owner-approved rollback to the recorded known-good release through the protected workflow. Repeat the checks after rollback. Never force-push main.
