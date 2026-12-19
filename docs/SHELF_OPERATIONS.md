# Recipe Shelf operations

The public service stays at `/api/editions` on the Silvergrain site. The prelaunch Worker forwards that endpoint to the site. The existing `EDITIONS` binding and `shelf-v1` SQLite object keep the same identity. The object creates additional tables and indexes on first use. Legacy reports still enter the review queue. No migration of published recipes is required.

## Access

Use the repository's pinned Node version. Store two separate, independently generated 32-byte keys as lowercase hex in the operator's password manager. A generator such as `openssl rand -hex 32` can generate each value in a private terminal. Load them into a private shell as `SHELF_OPERATOR_KEY` and `SHELF_BACKUP_KEY`. Keep values out of command arguments, shell history, repository files and logs.

Provision **only SHELF_OPERATOR_KEY** on the main site Worker. Use the intended production account and the root Wrangler config. This changes deployed configuration. Coordinate with the release owner.

```sh
printf '%s' "$SHELF_OPERATOR_KEY" | pnpm exec wrangler secret put SHELF_OPERATOR_KEY --config wrangler.jsonc
```

Never add these keys to public environment variables, the prelaunch Worker or a Mac build. The backup key stays offline. A missing or malformed operator key closes the operator API while public browsing and publication continue. On suspected exposure rotate the Worker key and update the private CLI environment. Keep historical backup keys only for archives still in retention.

## Review reports

```sh
node scripts/shelf-operator.mjs review
```

Open the private loopback address printed to the terminal. Treat that one-time session URL as private. Stop the process with Control-C after review. The dashboard binds to 127.0.0.1 on a random port. Only the CLI holds the Worker credential. Its browser bridge accepts queue, dismiss and remove commands. Backup and restore are terminal-only.

1. Read the category, date, byline and title. Inspect the recipe before acting. Reports leave the public edition visible. A byline is supplied by the publisher and does not establish identity.
2. Open the linked edition to examine the Firebird proof. During prelaunch, copy the link to the Mac app under **File → After Hours → Recipe Shelf → Open a shared recipe**.
3. **Dismiss report** keeps the edition public. **Remove edition** asks for confirmation and permanently takes down the edition. Independent remixes and downloads survive. Use **Refresh queue** if a review was superseded. The server refuses stale decisions.
4. Review remaining reports and close the process. The queue contains pending reports only. There is no notification system.

The API accepts four reason codes. A report without a reason from an older client becomes `other`. No free-text complaint, contact information or screenshot is collected. The first active report determines the category. Repeated reports do not increase priority. Quotas use short-lived hashes of the address and hour. An address has 20 combined publishing and report attempts per hour, one effective report per edition per hour, and a separate limit of 60 removal attempts per hour. The quota table is pruned on writes. An edition is never automatically taken down by a report count.

## Encrypted snapshot

Use a private directory outside the checkout. Take a fresh snapshot before a storage change or recovery. Give each file a new path. The CLI refuses to replace a file. Keep only the backups required for recovery and expire older copies, since they can contain previously public bylines and recipes.

```sh
umask 077
archive="$HOME/Private/Silvergrain/shelf-$(date -u +%Y%m%dT%H%M%SZ).enc"
mkdir -p "$HOME/Private/Silvergrain"
node scripts/shelf-operator.mjs backup "$archive"
node scripts/shelf-operator.mjs check "$archive"
```

The CLI reads pages of eight editions under one revision. A change while paging aborts the operation. Retry with a fresh path. The authenticated AES-256-GCM archive contains publication order, edition IDs, public recipe data, parent links, removal-key hashes and open reports. It excludes private removal keys, addresses and quotas. The CLI reads the file back and authenticates it. A check compares every archived row to the target without writing. A fresh backup should show all rows present unless the shelf changed.

## Rehearse locally

Use a disposable local Worker in an isolated checkout with no valuable local shelf data. Put a **different test-only key** under `SHELF_OPERATOR_KEY` in the ignored `workers/.dev.vars` for the local Worker. Supply that same value as `SHELF_LOCAL_KEY` to the CLI, and use a separate backup key. The local CLI never falls back to the production operator credential. Start `pnpm dev:editions` and the test editor described in [After Hours](AFTER_HOURS.md). Publish two test boxes with a parent link and flag one. Keep the publisher's removal key.

```sh
node scripts/shelf-operator.mjs --local review
node scripts/shelf-operator.mjs --local backup "$archive"
node scripts/shelf-operator.mjs --local check "$archive"
```

Stop the test Worker, then start a second disposable Worker with empty storage on the same port. Keep the same local credentials. Use the archive from the first Worker.

```sh
node scripts/shelf-operator.mjs --local check "$archive"
node scripts/shelf-operator.mjs --local restore "$archive" --recover-missing
node scripts/shelf-operator.mjs --local check "$archive"
```

Verify both IDs and the remix credit, resolve the report and withdraw a box with the original key. Repeating recovery should skip the withdrawn ID. The automated in-memory equivalent runs with `pnpm exec vitest run tests/unit/editionStore.test.ts`.

## Production recovery

Recovery only adds missing editions. It never overwrites a live row, changes an existing review, or restores an ID known to have been withdrawn on the target. It refuses conflicting sequence numbers and local snapshots. The full archive is authenticated and checked before writes. Each insert checks again. An interrupted run can leave a partial recovery. Repeat the check and rerun if appropriate.

**Before recovering** verify that the target's withdrawal records are intact. The target keeps only each removed random ID, starting with rc.15. The archive does not contain that separate register. An older snapshot cannot tell you about later withdrawals. After full storage loss, rollbacks or an uncertain deletion history, restore to an isolated test Worker first and reconcile withdrawals before exposing any data. Do not apply a stale archive to a blank public shelf.

For an authorized recovery of verified missing rows, preserve a new backup of the current target, verify the source archive and compare the counts. Set `archive` to the recovery source. Run the following without `--local` only on the intended production target.

```sh
node scripts/shelf-operator.mjs check "$archive"
node scripts/shelf-operator.mjs restore "$archive" --recover-missing
node scripts/shelf-operator.mjs check "$archive"
```

Check for zero missing records and review the skipped withdrawal count. Verify representative public IDs, parent links and the operator queue. Close the private shell.
