# Bulk COGS Editor 1.3.3 release QA audit

**Go for 1.3.3.** The existing suite recorded **40 Pass and 4 Fail**. Independent runs exercised each affected workflow through the visible controls or supported endpoint and verified the resulting state. The sampled bulk edits, imports, interrupted jobs and rollbacks reconciled to WooCommerce product data. One low-severity discrepancy remains in how the import report classifies intentionally blank costs. The four failing suite scenarios and their limitations are recorded below.

## Environment and scope

Checkout `ad98282a1cbf8fbdb5df15d7856f5ed8cc1665f1`. The target was `https://wsl.com/wpdev`, resolved to 127.0.0.1, with WordPress at `/var/www/html/wpdev`. Both site URL options and the loaded plugin class path matched. WooCommerce 11.3.1, PHP 8.3.37 web / 8.4.28 CLI, MySQL 8.0.46-0ubuntu0.24.04.5, Chrome 158.0.8127.88, WP-CLI 2.12.0. WordPress reported 7.2-RC4 at preflight and the installed core changed to 7.2-RC6-65955 during the session. HPOS and COGS were enabled.

The installed plugin initially matched the 1.3.2 tag at its bootstrap. Admin code and assets matched this checkout. The directory listed 1.3.2 as the public release. After seeding the old version, the upgrade copied the checkout bootstrap, readme and POT into the disposable plugin directory. The complete admin, assets and languages directories and all packaged root files compared equal. WP-CLI then loaded 1.3.3. [WordPress plugin directory](https://wordpress.org/plugins/bulk-cogs-editor-for-woocommerce/)

A separate fresh installation at `http://127.0.0.1:18739` used WordPress 7.2-RC4, PHP 8.3.37, WooCommerce 11.3.1, Action Scheduler 4.1.0 and private socket-only MySQL 8.0.46. First admin initialization enabled HPOS. The audit subsequently disabled it and confirmed WooCommerce’s effective mode. Both temporary servers were stopped. On December 8, locally extracted PHP packages made the declared minimum stack available.

On December 8, the target ran WordPress 7.2-RC6-65955, WooCommerce 11.3.1, PHP 8.4.28 CLI, Action Scheduler 4.1.0, MySQL 8.0.46-0ubuntu0.24.04.6 and Chrome 158.0.8127.107. The last web PHP measurement was 8.3.37 on December 7. Playwright Test 1.65.2 used Chrome, one worker, no retries and the shop-manager session. The suite config took the base URL from the environment. The explicit WP-CLI path, both WordPress URL options, loopback mapping and packaged-file comparison were checked before fixture writes. This recent WordPress core is a release candidate. The separate stable run below used the official WordPress and WooCommerce latest-stable downloads.

The minimum installation used PHP 7.4.33 for HTTP and CLI, WordPress 6.7, WooCommerce 10.3.0, plugin 1.3.3, Chrome 158.0.8127.107 and private socket-only MySQL 8.0.46-0ubuntu0.24.04.6. The database was `minqa` and the HTTP origin was `http://127.0.0.1:18739`. The fixture probe checked database, URL and plugin version before each operation. The minimum PHP server had cron disabled. Browser requests used the authenticated plugin endpoints, and bounded worker calls completed the jobs. [Activation and versions](qa-evidence/min-activation.log)

## Coverage matrix

| Scenario | Status | Observation |
| --- | --- | --- |
| Fresh activation | Pass | Editor loaded, Find products enabled, five plugin tables present, schema 1.2.1. See [activation log](qa-evidence/fresh-activation.log). |
| Upgrade with existing data | Pass | Seeded preset ID 5 retained its revision and rules. Four costs and synthetic order 22142 survived. Parent selling price settled from empty to 30 between initial fixture creation and the next request. Cause unverified. |
| CSV round-trip and leading-zero SKU | Pass | Exported four IDs. Reimported SKU 0009828201 without ID and variation 22141 with ID/SKU. Two blank controls were excluded. |
| Preview and write scope | Pass | Post-upgrade and post-preview snapshots were identical. Apply succeeded for 2/2. Selected 22138 changed from 10 to 17.25 and variation 22141 from 3 to 7.50. Control 22139 stayed 19, parent 22140 stayed 6, selling prices stayed 30, and the order and line-item hash stayed unchanged. [Before](qa-evidence/02-after-upgrade.json) · [Preview](qa-evidence/03-preview.json) · [Applied](qa-evidence/04-applied.json) |
| Skip-changed rollback | Pass | After changing 22138 to 23, rollback kept 23 and restored variation 22141 to 3. Counters showed one restored and one skipped. [Products](qa-evidence/07-skipped.json) |
| Overwrite retry | Pass | Reviewed the one remaining product. Retried rollback restored 22138 to 10. [Products](qa-evidence/08-restored.json) |
| Multi-batch worker | Pass | Three persisted chunks of 50, 50 and 20 simple products. Direct worker invocation took 14.07 s for 120 successes, each cost 10 to 11, every price 30. Excludes fixture creation, UI, snapshot preparation and scheduler latency. [Run](qa-evidence/worker-benchmark.json) |
| Interrupted percentage adjustment | Pass | Injected an exception after durable outcome 53. Persisted counter showed 50. A fresh worker reconciled all 120 at 12.10, with no double increase. [Interrupted](qa-evidence/worker-interrupted.json) · [Resumed](qa-evidence/worker-resumed.json) |
| Partway cancellation | Pass | 12 products changed to 13.31, 108 stayed 12.10. A further worker invocation left costs and counts unchanged. [Cancelled](qa-evidence/worker-cancelled.json) · [Retry](qa-evidence/worker-cancel-retry.json) |
| Narrow layout and keyboard smoke | Pass | At 390 × 844, all three sampled tabs measured 390 CSS pixels across. Tab moved focus from Search to Category. The separate keyboard test below follows the workflow through the confirmation dialog. [Measurements](qa-evidence/layout.json) · [Screenshot](qa-evidence/mobile.png) |
| Timezone rollover | Pass | 22:30 UTC displayed as 4:15 am next day in Asia/Kathmandu. Checked the plugin formatter. [Runtime](qa-evidence/fresh-runtime.json) |
| Fixed amount across pages and multi-request confirmation | Pass | IDs 17–276 started at 10. Reviewed 100-row pages including 60 on the last page, selected all 260, confirmed +5 and observed a pending preflight followed by job creation. The worker call took 45.276 s including WP-CLI startup and verification of three controls. All 260 WooCommerce costs ended at 15 and all prices at 40. [Catalog totals and timing](qa-evidence/catalog.log) |
| Reuse the completed selection and roll back 260 | Pass | Filtered for costs of 15, selected all 260 and increased to 20. The refreshed editor retained 260 selected after they stopped matching the filter. Rollback restored all 260 to 15 and all selling prices remained 40. [Selection and reconciliation](qa-evidence/catalog-reuse.log) |
| Stale reviewed cost before worker save | Pass | After confirming +10% from 17, a separate WooCommerce save set #10 to 22. Worker reported one failure naming #10 and explaining that the preview had changed. The independent edit survived, with controls and selling prices unchanged. [Before and after](qa-evidence/min-stale.log) |
| Minimum stack, HPOS on | Pass | Previewed a 10% increase for three products, confirmed two, verified costs through WooCommerce, then rolled both back. [Per-product results](qa-evidence/min-flow.log) |
| Minimum stack, HPOS off | Pass | Mixed XLSX upload, validation, apply with a partial failure, report download and rollback. [Per-row results](qa-evidence/min-xlsx.log) |
| XLSX duplicates, missing cost, negative cost, mismatched ID/SKU, leading-zero SKU | Pass | Of seven data rows, two were valid. The validation download identified both occurrences of the duplicate and each of the three other invalid rows. Both valid SKUs retained leading zeros. Preparation left the three sampled product values unchanged. [Workbook](qa-evidence/mixed.xlsx) · [Reports](qa-evidence/min-xlsx.log) |
| Partial import save failure and download | Pass | A QA-only before-save exception on #11 left its cost at 15. Only #10 changed, from 10 to 17.25. The update error download identified spreadsheet row 3, product #11. Rollback restored just #10. [Evidence](qa-evidence/min-xlsx.log) |
| Partial rollback failure and retry | Pass | #10 restored to 10. #11 failed and stayed at 16.50. The retry review contained only #11, which restored to 15. Control #12 stayed at 20 and all three prices stayed at 40. [Evidence](qa-evidence/min-flow.log) |
| Presets and Settings access | Pass | Shop manager saw both tabs, including Save settings and Force clear. Customer received HTTP 403 on both direct URLs. Admin opened both direct links and created, edited and deleted a synthetic preset. The existing upgrade preset kept its revision. [Role observations](qa-evidence/roles.log) · [Admin checks](qa-evidence/min-tabs.log) |
| Current stable WordPress and WooCommerce | Pass | Fresh activation on WordPress 7.1.5, WooCommerce 11.3.1, PHP 8.4.28 web/CLI, Chrome 158.0.8127.107 and MySQL 8.0.46-0ubuntu0.24.04.6. HPOS on. The 10% adjustment changed two selected products, preserved the control and prices, and recovered from one injected rollback failure. [Versions](qa-evidence/stable-activation.log) · [Costs and outcomes](qa-evidence/stable-flow.log) · [Package hashes](qa-evidence/archive-sha256.txt) |
| All-keyboard product selection and confirmation | Pass | At 390 CSS pixels, Tab reached the filter, Find products, cost field and row checkbox. Space selected the row, Enter opened confirmation, focus cycled inside the dialog, and Escape returned focus to Review changes. [Focus sequence](qa-evidence/keyboard.log) |
| Confirm, cancel review, apply, reject replay | Pass | An explicit row selection enabled Review changes. Cancelling the dialog preserved all values. Confirmation changed only #10 from 10 to 17 and the server rejected a second use of the preview. [WooCommerce results](qa-evidence/min-visible.log) |
| Reload during import preparation and cancel | Pass | Uploaded the workbook, reloaded, opened Import / export and saw Cancel preparation. Escape left the job pending. Confirmation cancelled it with zero rows processed and unchanged sampled costs. [Browser and worker log](qa-evidence/min-cancel.log) |
| Existing E2E suite as a release check | Fail | Each row records the outcome of the named test with release fixtures enabled. A failure applies to the test as executed. |

## Browser suite results

| # | Existing test scenario | Status | Duration |
| --- | --- | --- | --- |
| 1 | loads admin page with six actions and accessible filter controls | Pass | 4.1s |
| 2 | keeps the apply panel in document flow on mobile | Pass | 3.4s |
| 3 | search matches product title and SKU and reset clears filters | Pass | 8.3s |
| 4 | filters by category, price range, COGS range, and combined AND conditions | Pass | 4.8s |
| 5 | filters simple, variable, variation, grouped, and external products | Pass | 10.4s |
| 6 | filters all stock states | Pass | 16.2s |
| 7 | filters by supported brand taxonomy when available | Pass | 8.5s |
| 8 | previews all six actions without modifying the current COGS value | Pass | 23.6s |
| 9 | preview shows images, edit links, increase green and decrease red | Pass | 6.0s |
| 10 | skips relative operations for empty COGS and WooCommerce-normalized zero | Pass | 11.8s |
| 11 | rounds calculated COGS to store precision | Pass | 6.0s |
| 12 | paginates large previews and reports total matching products | Pass | 5.0s |
| 13 | renders malicious product names as text | Pass | 5.1s |
| 14 | requires valid filters, action values, nonce, and capability | Pass | 3.7s |
| 15 | cancellation request is scoped to an existing authorized operation | Pass | 3.7s |
| 16 | confirms apply, processes selected disposable product, and rejects replay | Fail | 1.5m |
| 17 | rounds imported decimals at zero, two, and three configured decimal places | Pass | 7.1s |
| 18 | batches CSV validation, rejects cross-batch duplicates and invalid rows, and preserves costs | Pass | 27.2s |
| 19 | reads multi-batch XLSX shared strings and sparse worksheet rows without losing products | Pass | 1.1m |
| 20 | rejects XLSX formulas and invalid CSV headers before updating costs | Pass | 56.3s |
| 21 | Cancel preparation requires confirmation, Escape keeps running, and tabs remain accessible | Fail | 12.3s |
| 22 | Stop update requires confirmation and allows returning from Settings to both editor tabs | Pass | 30.6s |
| 23 | force clear confirms first, requests cancellation, and keeps the operation record | Pass | 17.5s |
| 24 | force clear rejects stale reviewed references without cancelling a newer operation | Pass | 12.7s |
| 25 | applies five CSV rows after excluding 255, rejects replay, hides empty reports, and rolls back | Pass | 39.5s |
| 26 | UI continues Apply beyond 250 reviewed products, reuses changed-cost selection, and rolls back all | Fail | 10.0m |
| 27 | pending and started retention cleanup reject new and existing selection reuse paths | Pass | 30.5s |
| 28 | rejects cleanup that begins after the preview precheck and before product reads return | Pass | 9.3s |
| 29 | cleanup persists its marker before each outcome deletion and retains it across bounded retries | Pass | 21.5s |
| 30 | retention recheck preserves outcomes when cleanup has not started and the source is still retained | Pass | 10.4s |
| 31 | exports selected columns across batches without changing product costs | Pass | 21.1s |
| 32 | 1.3.1 tab links support direct URLs, Back, and Forward | Pass | 8.9s |
| 33 | 1.3.1 filters distinguish empty, stored zero, positive, selling and regular prices | Pass | 16.3s |
| 34 | 1.3.1 browse prices without Step 2, manage columns, and contextual filter help | Pass | 4.7s |
| 35 | 1.3.1 stacked steps align on desktop and avoid overflow on mobile | Pass | 5.7s |
| 36 | 1.3.1 action-value debounce allows decimal entry before preview refresh | Pass | 4.3s |
| 37 | 1.3.1 inline edits save, cancel, reset, validate, survive paging, and clear with action changes | Pass | 7.6s |
| 38 | 1.3.1 preview editing rejects invalid amounts, nonce, unreviewed IDs, and stale costs | Pass | 6.8s |
| 39 | 1.3.1 inline zero applies to a disposable product and remains visible after completion | Pass | 17.7s |
| 40 | 1.3.1 feature enable action is idempotent and rejects an invalid nonce | Pass | 1.6s |
| 41 | 1.3.1 cached health notice dismisses for one hour per user | Fail | 11.7s |
| 42 | 1.3.1 saved-filter name and loading controls share a row on desktop | Pass | 3.9s |
| 43 | 1.3.1 disabled COGS notice enables the feature and reloads the editor | Pass | 10.6s |
| 44 | 1.3.1 disabled COGS keeps Find products disabled after initialization | Pass | 6.7s |

**Documentation discrepancy.** AGENTS.md describes 25-product checkpoints and a 10-second worker budget. The checkout declares a 50-product progress interval, a 10-second progress interval by time, and a 20-second worker budget in `admin/class-dkbce-bulk-processor.php`. The measured 50-count checkpoint is consistent with the checkout. The readme’s 50-product or 10-second checkpoint description matches the observed checkpoint.

## Commands

The following commands identify the main entry points used. The December 7 private audit workspace was `/tmp/dkbce-qa-ad98282`. Its credential files and browser authentication state are excluded from the report.

```sh
git rev-parse HEAD
wp --path=/var/www/html/wpdev eval-file /tmp/dkbce-qa-ad98282/probe.php seed
wp --path=/var/www/html/wpdev eval-file /tmp/dkbce-qa-ad98282/probe.php snapshot
python3 /tmp/dkbce-qa-ad98282/browser.py export
python3 /tmp/dkbce-qa-ad98282/browser.py import
python3 /tmp/dkbce-qa-ad98282/browser.py apply
bash /tmp/dkbce-qa-ad98282/redo.sh
bash /tmp/dkbce-qa-ad98282/worker.sh
DKBCE_BASE_URL=https://wsl.com/wpdev DKBCE_WP_PATH=/var/www/html/wpdev \
  DKBCE_E2E_HOST_RESOLVER_RULES='MAP wsl.com 127.0.0.1' DKBCE_E2E_RELEASE=1 \
  WP_CLI_CONFIG_PATH=/tmp/dkbce-qa-ad98282/wp-cli.yml \
  npm run test:e2e -- --output=/tmp/dkbce-qa-ad98282/test-results
```

December 8 commands ran from the checkout. Private credential files and browser storage state are excluded. The minimum-stack wrapper invoked the extracted PHP 7.4 binary, its private ini file and WP-CLI with the minimum WordPress path. The role probe invoked the project Playwright CLI. The additional December 8 scripts are archived with their original relative paths. [QA probe archive](qa-evidence/probes.zip) [WooCommerce verification probe](qa-evidence/min-probe.php.txt) · [Percentage and rollback script](qa-evidence/min-flow.cjs.txt) · [XLSX script](qa-evidence/min-xlsx.cjs.txt)

```sh
wp --path=/var/www/html/wpdev option get siteurl
wp --path=/var/www/html/wpdev plugin status bulk-cogs-editor-for-woocommerce
git diff --name-only 1.3.2 HEAD -- admin assets languages bulk-cogs-editor-for-woocommerce.php readme.txt
DKBCE_BASE_URL=https://wsl.com/wpdev DKBCE_WP_PATH=/var/www/html/wpdev \
  DKBCE_E2E_HOST_RESOLVER_RULES='MAP wsl.com 127.0.0.1' DKBCE_E2E_RELEASE=1 \
  WP_CLI_CONFIG_PATH=/tmp/releaseqa8/wp-cli.yml \
  npm run test:e2e -- --output=/tmp/releaseqa8/results
apt-get download php7.4-cli php7.4-common php7.4-json php7.4-mysql php7.4-xml php7.4-mbstring php7.4-zip
/tmp/releaseqa8/min/wp eval-file /tmp/releaseqa8/min-probe.php seed
node /tmp/releaseqa8/min-flow.cjs
node /tmp/releaseqa8/min-xlsx.cjs
python3 /tmp/releaseqa8/roles.py
node /tmp/releaseqa8/keyboard.cjs
node /tmp/releaseqa8/min-visible.cjs
node /tmp/releaseqa8/min-cancel.cjs
node /tmp/releaseqa8/min-tabs.cjs
/tmp/releaseqa8/min/wp eval-file /tmp/releaseqa8/catalog.php seed
node /tmp/releaseqa8/catalog.cjs
node /tmp/releaseqa8/catalog-reuse.cjs
node /tmp/releaseqa8/min-stale.cjs
curl -fLsS --max-time 60 https://wordpress.org/latest.zip -o /tmp/releaseqa8/stable/wp.zip
curl -fLsS --max-time 60 https://downloads.wordpress.org/plugin/woocommerce.latest-stable.zip -o /tmp/releaseqa8/stable/wc.zip
bash /tmp/releaseqa8/stable/setup.sh
/tmp/releaseqa8/stable/wp eval-file /tmp/releaseqa8/stable/min-probe.php seed
node /tmp/releaseqa8/stable/min-flow.cjs
node /tmp/releaseqa8/stable/health.cjs
DKBCE_E2E_FPM_SOCKET=/run/php/php8.3-fpm.sock python3 tests/e2e/cleanup-private-files.py
wp --path=/var/www/html/wpdev eval-file /tmp/releaseqa8/restore-options.php
```

## Findings

### Blank costs appear in validation errors despite the documented skip workflow

**Low severity.** A merchant filling only part of an exported template receives errors for intentionally untouched rows. The observed impact is report interpretation. Costs on the sampled control products stayed unchanged.

1. Open Import / export with the supplied seven-row workbook. Row 6 contains SKU `QA-blank` and an empty cost. Row 7 contains a negative cost. The other rows include two valid updates, two duplicates and a mismatched ID/SKU.
2. Prepare the preview. Download validation errors and compare the row numbers with the input.
3. The readme says to leave a cost blank to skip that row. The expected result is a skipped row distinguishable from malformed input. The preview counted two valid and five invalid rows. The report listed row 6 with the same non-negative decimal validation message as row 7. The earlier CSV round-trip also counted intentionally untouched rows as invalid. [Workbook](qa-evidence/mixed.xlsx) · [Preview and reports](qa-evidence/min-xlsx.log) · [Readme](readme.txt)

### Four existing E2E checks failed

Run the release-suite command above using fresh disposable fixtures to reproduce these checks. The [result list](qa-evidence/e2e-results.log) and [failure diagnostics](qa-evidence/e2e-failures.log) preserve the executed scenarios.

| Suite check | Reproduction and observed failure | Independent check and release impact |
| --- | --- | --- |
| 16. Single-product confirmation and replay | Filter to the synthetic SIMPLE SKU and set cost to 15. The test checks the selected-only mode, without checking the product row, then tries Review changes. The snapshot shows zero selected and Review changes disabled. | Explicitly selecting the row enabled confirmation. Cancelling preserved all values, confirming updated one product, and replay was rejected. The suite also passed the CSV replay check. [Single-row run](qa-evidence/min-visible.log) |
| 21. Cancellation after reload | Seed a pending import, then reload from Bulk edit. The test expects Cancel preparation to be immediately visible. The snapshot shows Bulk edit selected and the cancel button hidden. | A real XLSX upload survived reload. Opening Import / export exposed Cancel preparation. Escape kept it running and confirmation cancelled it without a cost write. Automatic tab selection on a reload into Bulk edit remains unverified for a real upload. [Import cancellation](qa-evidence/min-cancel.log) |
| 26. More than 250 reviewed products | Review three pages of the 260-product fixture, then click Review changes without explicitly selecting the rows. After 10 minutes the snapshot showed zero selected and the button disabled. | Using Select all produced a pending preflight followed by one job. A second run retained the 260-product selection after the filter stopped matching, then rolled all 260 costs back. [First run](qa-evidence/catalog.log) · [Reuse and rollback](qa-evidence/catalog-reuse.log) |
| 41. Health-notice dismissal | Seed two missing costs and one above-price cost, then reload. The test expected “Counts refresh hourly”. The page displayed “Counts refresh automatically every hour”. The assertion stopped the test before dismissal. | On stable WordPress, dismissing hid the notice on reload. The user-meta deadline was 3,595 seconds away when sampled. Clearing that deadline and seeding two above-price costs showed the appropriate warning. [Browser and timing](qa-evidence/stable-health.log) |

The failures above affect automated release verification. The product checks provide separate evidence for releasing this build. No code-review suspicion is classified as a confirmed product defect.

## Fixture teardown

The full suite exited 1 after 29.5 minutes and completed global teardown. A separate WP-CLI check found zero remaining products and users from its manifest. Two previous interrupted fixture sets (26 and 171 verified products) were removed using the repository cleanup. The optional upload cleanup removed two temporary files and found six already absent. Both private HTTP servers and their socket-only database processes were stopped. On wpdev, rollback mode was restored to none, rollback policy to overwrite and tracking to yes. COGS and HPOS were enabled. The installed candidate and the manually created synthetic upgrade fixtures, including the order and preset, were retained. [Final store state](qa-evidence/teardown.json)

## Usability follow-up

- Show intentionally blank import rows separately. Acceptance criterion — the seven-row fixture displays two valid, one skipped blank and four invalid rows. The validation download distinguishes the blank from the negative cost.
- Reduce keyboard travel from the search results to cost entry on narrow screens. Acceptance criterion — a keyboard user can move directly to the next workflow section after Find products, with a visible focus indicator. The measured route took 117 Tab presses from Find products to the cost field. [Focus sequence](qa-evidence/keyboard.log)

## Regression tests worth adding

- Check a leading-zero SKU round-trip against WooCommerce getters for a selected simple product, its unselected controls, a variation, selling prices and an existing order.
- Interrupt a percentage update after outcome persistence and before the next progress checkpoint. Assert exact per-product values after retry.
- Roll back a mixed selection under skip-changed, then retry under overwrite. Assert only the remaining product is restored.
- Exercise a seven-row workbook with two duplicate occurrences and an injected save failure. Compare both downloadable reports against the original sheet row numbers and the WooCommerce getters.
- Make the one-product and 260-product browser tests select rows through the visible controls and assert the selected count before opening confirmation.
- Exercise cancelling a real uploaded file after reload on both editor tabs. Assert the job and costs after Escape and after confirmation.
- Verify health dismissal against the per-user deadline and notice visibility without coupling the check to the exact hourly-refresh wording.
