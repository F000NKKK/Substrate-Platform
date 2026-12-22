# crates-publish

A shared GitHub composite action for Cargo workspaces. The calling workflow
must validate the requested commit and explicit package selection. Grant
`contents: read` and `id-token: write` to the publishing job; configure the
calling workflow filename and environment in crates.io Trusted Publishing.

Run in dry-run mode first: Cargo verifies the selected package artifacts
without an upload or OIDC token. For the live step the action requests
a fresh GitHub OIDC assertion, exchanges it for a temporary crates.io token
and revokes the token when the attempt finishes. No permanent registry secret
is required. Published versions are checked in the sparse index before each
attempt; a partially successful run can be resumed with the identical selection.
After Cargo reports success, the action polls only the still-missing index
entries with bounded backoff (up to five minutes, within the job budget).
It never uploads or obtains another token during this confirmation phase.
A version that remains unconfirmed stops the run safely for a later resume.

On HTTP 429 the action respects Retry-After (seconds or HTTP date) and the
retry timestamp reported by Cargo. Without an explicit hint, it waits with
bounded exponential backoff. It never shortens a server delay, retries
unrelated compilation/authentication errors, or changes version numbers.
Token-expiration recovery requests a fresh identity only after a long attempt.
The retry/time budgets stop safely if the registry requires more time; resume
the same committed versions later.

Test locally without authenticating or publishing:

```sh
python3 -m unittest -v test_publish.py
```
