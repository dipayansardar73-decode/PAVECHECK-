# Executed verification

Date: 9 December 2026 (Asia/Kolkata).

| Check | Actual result |
| --- | --- |
| TypeScript + Vite production build | Passed |
| Vitest numerical / validation / workflow / import / report suite | 65 passed, 0 failed |
| Independent Python / pytest suite | 14 passed, 0 failed |
| Chromium production-browser workflow suite | 10 passed, 0 failed (static production build) |

Numerical fixtures cover moisture, density, sand replacement, bracketed/unbracketed Proctor, CBR at 2.5/5 mm and review cases, sieve mass balance, sequential shape, absorption, AIV, ACV, abrasion, actual-area cube strength, specimen mean/sample SD and routine sampling with retests excluded.

Python independently re-evaluates the JavaScript benchmark export and every supported synthetic raw observation. It does not import the TypeScript formulas. The deterministic dataset contains 80 lots and 164 records, including pending/invalid observations, documented MDD reference, 7/28-day cube groups, four original failures and an NCR awaiting retest.

Workflow tests verify rule identity, units, condition and date matching; original criteria snapshots after edits; duplicate/invalid imports; half-open lot boundaries and overlaps; location deduplication; original failures preserved after retesting; sequential reviewer closure; escaped HTML and CSV exports.

Browser scenarios: both carriageways and demo loading; chainage drill-down; raw observation calculation and save/reload; rule editing with historical version preservation; NCR creation; linked retest plus recorded reviewer closure; downloadable self-contained report; project setting persistence; rejected malformed CSV; narrow mobile layout.

The initial development-browser run exposed an inaccessible exact label on the construction lot selector. This was fixed; all ten scenarios then passed. Final verification runs against the static production build, not Vite development transforms.

Scope: computational and browser verification only. No field validation, equipment calibration, accredited laboratory verification, standards certification or contractual acceptance is implied. Testing was performed in Chromium; Safari and Firefox were not separately exercised.

## Delivery status

The production build passed all checks listed above. Source publication through the signed-in GitHub browser session is in progress; the native file picker successfully committed the application source on 9 December 2026. GitHub API integration and local CLI authentication remain unavailable. Final Pages deployment is verified separately before delivery.
