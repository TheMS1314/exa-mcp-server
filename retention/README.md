# Exa MCP • Consumed Agent events stay live until handoff

[exa-labs/exa-mcp-server 3.7.0](https://github.com/exa-labs/exa-mcp-server/tree/54f2e2d196b21b4cfc6d6464aed220cdb7b16752) · local investigation · January 1, 2027

**A caller waiting on a long Agent run pays a memory cost for events the tool has already processed.** The original server retained about 88 MiB of additional live JS heap in a 10,000-event local replay with 4 KiB of text padding per event. The patched server retained less than 0.7 MiB in the median run on each tested runtime. Even a 256-byte replay showed the effect. A heap sample after completion can miss it.

## Mechanism and scope

[The original helper](https://github.com/exa-labs/exa-mcp-server/blob/54f2e2d196b21b4cfc6d6464aed220cdb7b16752/src/tools/agentRun.ts#L227-L272) calls interrupted.then for every operation against one pending promise. Promise.race leaves the losing handler attached. Each handler can keep the settled race and its winning value reachable through the timer or abort listener. Stream reads, resumed GETs and delays all use this path. The original default window is 45 seconds. This is temporary retention during a call. The tests do not establish a permanent leak, actual hosted traffic sizes, or production failures.

The patch keeps the deadline and abort listener per call. Only the current sequential wait has a wake callback. It is cleared in finally on success, failure or interruption. The first interrupt reason is remembered between reads. Both callers await one operation at a time. A future parallel caller would need separate waiters. This leaves the public schema, progress behavior and upstream cancellation policy alone. It does not bound intentional progress state for distinct tool calls or stop a still-pending network request.

The helper dates to [#383](https://github.com/exa-labs/exa-mcp-server/pull/383). [#400](https://github.com/exa-labs/exa-mcp-server/pull/400) added resume and heartbeat behavior. I searched 493 public issue and PR titles and bodies across open and closed records, checked the helper history, and found no equivalent fix or report. Private work and differently worded discussions may exist. [SDK #274](https://github.com/exa-labs/exa-js/pull/274) concerns SSE delimiters. This replay uses ordinary LF framing throughout and the original locked SDK 2.16.0.

## Reproduction

Run `bash verify.sh` from this folder with Bash, Git, npm, Python 3, and Node 24.22.3 or 20.20.2. Installation uses the public GitHub repo and npm lockfile. Fixtures require no Exa key or live Exa API. A fresh temporary directory holds both worktrees and logs. If the default npm cache is read-only, set npm_config_cache to a writable directory. The runner expects a failing baseline regression, then exercises the patched suite, build, concurrency checks and paired measurements. Repeat on the other runtime for both matrices. To inspect saved results run `python3 summary.py node20.jsonl node24.jsonl`.

## Results

Median additional live heap in MiB after forced GC, relative to a post-start sample. Three fresh processes per side per row, order reversed on pass two. Each process runs the actual MCP Client, in-memory transport, registered agent_run tool, SDK and local HTTP fixture. A preliminary-list progress notification sent after the last search trace triggers measurement before the fixture sends completion. Each trace has the same call ID so the progress maps need only the latest value. Each run checks one POST, ID, completed status and final output.

| Node | Events | Text padding | Original | Fixed | Reduction |
|---|---:|---:|---:|---:|---:|
| 20 | 1,000 | 256 B | 1.547 | 0.551 | 64.40% |
| 20 | 10,000 | 256 B | 12.829 | 0.424 | 96.69% |
| 20 | 5,000 | 4 KiB | 43.950 | 0.527 | 98.80% |
| 20 | 10,000 | 4 KiB | 87.554 | 0.619 | 99.29% |
| 24 | 1,000 | 256 B | 1.476 | 0.257 | 82.57% |
| 24 | 10,000 | 256 B | 12.761 | 0.380 | 97.02% |
| 24 | 5,000 | 4 KiB | 43.952 | 0.496 | 98.87% |
| 24 | 10,000 | 4 KiB | 87.614 | 0.673 | 99.23% |

Raw held and after fields are byte deltas, elapsed is milliseconds. The measurement includes both sides of the loopback fixture in one process. It measures a checkpoint, not peak RSS or latency. Node versions ran concurrently. Timing includes scheduler and GC noise and should not be used to infer a speedup.

## Independent controls

- In the new regression test V8 counted 100 of 100 payload instances still live on the original implementation. The patched test allows two in-flight instances. It skips on older runtimes without the experimental queryObjects API.
- Eight concurrent calls with synthetic clients, paused together before completing, retained 16,000 of 16,000 event payloads originally. With the change, 8 remained on Node 20 and 0 on Node 24. For polling the counts fell from 800 to 16 and 8 respectively. These are WeakRef counts after forced GC, independent of the heap-size measure.
- Half of each group was interrupted. Every call preserved its ID and returned the expected status. No upstream cancellation or leftover abort listener was observed. Strict unhandled-rejection mode covered late poll failures.
- All 278 tests passed on both runtimes. Formatting, type checking and stdio build passed. The original and patched builds both warn about three import.meta expressions in agentSkill.ts when bundling CommonJS.

A separate clean Node 24 rerun of verify.sh reproduced the baseline failure, passed CI and build and measured 87.581 to 0.636 MiB for 10,000 large events (99.27% lower). See clean.log.
