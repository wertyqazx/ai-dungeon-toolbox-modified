# Toolbox Modified + Simple Calendar verification report

This integration combines Toolbox Modified `3.34-modified.2` with the calendar engine from [Simple Calendar](https://github.com/wertyqazx/ai-dungeon-simple-calendar/tree/0ee8c2dc965a23d238b25c8cbf66c393ead0c125) by wertyqazx (Jubami), revision `0ee8c2dc965a23d238b25c8cbf66c393ead0c125`. The runtime includes only the calendar engine from that project. Both original MIT licenses remain in place.

## Integration decisions

| Area | Behavior |
| --- | --- |
| Shared help command | `:help` and `:h` show Toolbox help followed by Simple Calendar help. When the calendar is enabled, `:time help` shows calendar help alone. |
| Installation and upgrades | A new ⏳ Simple Calendar card appears under Settings with `Enabled: false`. Upgrading a World Calendar card preserves the date, era, enabled state and automatic skip limit. |
| Calendar commands and scheduled tools | Calendar commands take precedence. Scheduled tools remain eligible for the next suitable action. Smart Summary runs its generations on separate turns. |
| Context limits | Toolbox counts the date block in the context budget before trimming. History compression uses the original Toolbox instructions. |
| Scene transitions | Long skips remove the raw previous scene from the prompt while retaining persistent memory, cards, Author’s Note and summaries that fit. Overnight skips preserve recent history. |
| Calendar messages and configuration | Service responses and transaction markers stay in history for display and Undo. The context builder excludes them from the narrative. Toolbox excludes the calendar configuration card from lore selection. |

The integration preserves calendar commands, arithmetic, confirmation and undo windows, card fields and numeric settings. The original calendar prompt served as the reference for comparison. Toolbox retains its existing model instructions.

## Test results

The English documentation and fixture update passed **127 of 127 tests** under Node.js v24.24.0. All four runtime scripts passed `node --check`.

The original integration run used Node.js v24.22.3. All 119 tests passed, covering 85 Toolbox cases, 24 calendar cases and 10 Optimized Context cases. All four scripts passed syntax checks.

- Byte-for-byte comparisons with the original calendar engine covered transformed input, model context and output for date queries, overnight skips, timed skips, confirmation, cancellation, Undo and range errors. Combined `:help` output was checked separately.
- Additional cases covered leap dates, month boundaries, era changes, card edits, previous settings, disabling the calendar, Retry, history-based undo, scheduling, Smart Context, Smart Summary and a 1,450-character context limit.
- The tests invoke each hook separately and simulate Story Card storage and model responses. The hook contract and context limits were checked against the [Scripting API documentation](https://help.aidungeon.com/scripting#scripting-api). Live AI Dungeon sessions and real model generation remain unverified.

## Protagonist perspective

Tests cover extraction of the full name from the card title, placement in Core Instructions, all combinations of Default Instructions and Basic Personification, preservation of scenario AI Instructions and tight context limits. The `:protagonist` command sends both full names to the model and saves the notice before the narrative.

Coverage includes subsequent context, event order, Style settings, Retry after a switch, duplicate notices in model output, selecting the same character, switching back and choosing a random first protagonist. Card generation, Update and both Smart Summary prompt types exclude the perspective rule.

## Character template

Earlier tests covered custom roles in Story Card and Prompt Card titles and edits during format changes. The current Character template assigns protagonist or supporting status automatically and ignores model-supplied roles. Tests check that Entry omits a separate Role field, `:protagonist` switches characters, Story Card titles stay synchronized and AI Card Management and Prompt Load Order retain the correct state across renames. Regression tests cover Role handling in free-form generation and other templates.

## Smart Summary

The reference was Toolbox v3.34 at `b75a455261b234e4958f1f33999a9a6518aec115`. In the earlier build, the volume of saved summaries alone could trigger compression. Secondary compression could select already compressed cards. When the history window moved, a repeated ending line could also point to the wrong action.

Primary, secondary and fallback primary prompts were compared byte for byte with the reference. A local simulation ran 280 turns with a 64-action history window, producing 19 primary batches and 6 secondary batches. Each of the 266 summarized events appeared exactly once in the source batches and once in the saved summaries. The last 14 events stayed in context in their original order. Deterministic model responses allowed checks of selection, boundaries and event transfer between cards.

Tests cover empty and stale responses, inclusion of complete source cards in prompts and compatibility with legacy Ending Line and Ending Index fields. Recovery cases include automatic and manual repair, Retry, Undo, edits and deletions inside a range, identical endings and passages, ranges partly or entirely outside the history window and metadata inheritance during secondary summarization. In the local test, `:summary repair` returns `stop: true` from Input and saves the report in `state.message`.

## Prompt Load Order

Tests cover all four statuses during context assembly, available AI Card Management actions, model commands by card name and owner, notifications and manual status changes with AI Card Management disabled. Restrictions persist across automatic refreshes, reordering, renaming, title reuse, duplicate titles, temporary card type changes and replacement of a generated card through Retry.

## Optimized Context

AI Dungeon announced `info.useCacheEfficient` in the [February 5, 2026 Scripting API update](https://play.aidungeon.com/whats-new/patch/patch:100000819). The [community reference](https://worldsmythe.github.io/blog/intro-to-ai-dungeon-scripting/) lists this Boolean field for Context. The official reference describes hook order without specifying field availability in every hook.

With Optimized Context enabled, Context passes text through unchanged. Input and Output handle supported commands. Tests cover help, lists and relationships outside the normal Toolbox cycle, selection of a previous Ideas option, reading the date while preserving a pending skip, cancellation, Undo and replaying its result through Retry.

Cards, settings, summaries and schedules persist. Model-driven commands resume when the mode is disabled. If the first Input after a switch lacks the flag, the new value takes effect in the first hook that receives it. Tests cover this order and resuming on Continue with a queue from the previous turn.

## Reproducing the tests

Run the following command from the repository root. No dependency installation or network access is required.

```sh
node --test tests/toolbox.test.cjs
```

The `tests/` directory contains the harness and fixtures. The `tests/upstream-calendar/` directory contains the original calendar engine with its original settings and minimal test wrappers. The `tests/upstream-v3.34/` directory contains FaraC’s reference scripts.
