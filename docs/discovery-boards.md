# Register additional public job boards

The three existing sources remain enabled. The optional deployment directory accepts up to 24 more public boards. It contains **public display data** shared by all users of the build. Never use it for personal watchlists, candidate data, private employer choices, secrets, or credentials.

For an approved deployment, the build-time variable `NEXT_PUBLIC_CAREEROS_JOB_BOARDS` takes an array with the following shape. The names here are fictional test fixtures. Do not send requests for them.

```json
[
  {"company":"Copper Kite Observatory","provider":"Greenhouse","board":"copperkite"},
  {"company":"Paper Comet Transit","provider":"Lever","board":"papercomet"}
]
```

1. Before enabling a source, confirm the board belongs to the employer, permits the intended public listing use and uses the supported URL shape. Check [Greenhouse Job Board GET endpoints](https://docs.greenhouse.io/job-board.html) or [Lever's global public postings API](https://github.com/lever/postings-api). Custom domains, redirects, EU Lever endpoints and application endpoints are outside this adapter.
2. Use the provider's lower-case board token. Only ASCII letters, digits, underscores and hyphens are accepted. A malformed object, duplicate, URL, unsupported provider or excessive count drops the entire optional list. The defaults remain available. A web request cannot add a board.
3. The database separately checks each exact key through the HELD `20261225000000` migration. Existing keys remain valid. Additional keys follow the pattern `greenhouse:boardtoken` or `lever:boardtoken`. Only the database operator can register keys. No registration runs during a build, at login or on save. Hosted migration history reconciliation, approval and registration remain with the owner. No hosted changes were made.
4. For removal, remove the public entry and rebuild. Preserve any keys referenced by historical records. The database prevents deleting referenced keys. Only a current registered board may be refetched for new citations.
5. Check a read-only fixture using `npx vitest run tests/sql/board-registry.test.ts tests/job-discovery`. The SQL test uses two synthetic provider responses, actual PostgreSQL constraints and a separate signed-in test role. The network boundary is mocked. The disposable app's live board deny rule remains active.

No additional live board was enabled or tested. The separate database and build configuration must agree for a new job to save. A missing key fails the write and does not manufacture a saved status.
