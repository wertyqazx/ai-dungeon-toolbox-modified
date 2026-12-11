# 🧰 Toolbox Modified

A modified edition of [FaraC’s Toolbox v3.34](https://github.com/FaraC-scripts/Toolbox/tree/b75a455261b234e4958f1f33999a9a6518aec115) for AI Dungeon, with the date-only [Simple Calendar](https://github.com/wertyqazx/ai-dungeon-simple-calendar) engine built in. Use scripted tools, manage story context and summaries, and track the date and season in your adventure.

## Features

- Colon commands for story ideas, scene changes, card generation, character thoughts, and other Toolbox tools.
- Ideas generates four suggestions. Choose an existing suggestion with `:1` through `:4`.
- Card generation supports Story Cards, Prompt Cards, free-form entries, and 14 editable templates. Retry and edits to generated output preserve card format and field changes.
- Smart Context manages Prompt Card order and visibility. Smart Summary follows the v3.34 compression order and keeps already compressed summaries out of new compression batches.
- Supports recurring tool commands, Universal Generator placeholders, and Dynamic Opening.
- Simple Calendar tracks the date and can track seasons for either hemisphere. It supports time skips, confirmation, undo, and manual editing of the date and era. The bundled calendar engine is disabled by default.
- With Optimized Context on, help, the tool list, card relationships, existing Ideas choices, and calendar utilities remain available. Context-dependent tools resume automatically when it is off.

This edition replaces CYOA with Ideas and removes the original Use tool. Calendar dates advance through explicit changes. Weather, travel, events, Inner Self, and Auto-Cards are outside this bundle.

## Installation

Open your scenario’s **Details → Scripting**, enable scripts, and open the scripting editor. Paste each file from [`scripts/`](scripts/) into its corresponding tab.

| File | Script tab |
| --- | --- |
| [`library.js`](scripts/library.js) | Library |
| [`input.js`](scripts/input.js) | Input |
| [`context.js`](scripts/context.js) | Context |
| [`output.js`](scripts/output.js) | Output |

Save all four tabs. If upgrading from Toolbox v3.34 or a prior Toolbox Modified build, replace that script in place. Saved settings and cards carry over. To enable Simple Calendar, run a turn with Optimized Context off, then set `Enabled: true` in the **⏳ Simple Calendar** Story Card Description. The card is in the **Settings** category.

## Toolbox commands

Enter Toolbox commands as **Do** or **Say** actions. Start a command with a colon and add the request after the command name.

| Command | Alias | Description |
| --- | --- | --- |
| `:ideas` | `:a` | Generate four ways to continue the story. |
| `:snapshot` | `:s` | Describe what a subject looks like. |
| `:mindview` | `:m` | Show a character’s inner monologue. |
| `:map` | `:w` | Describe a location’s layout and connections. |
| `:fastforward` | `:f` | Narrate the events leading up to a later scene. |
| `:protagonist` | `:p` | Switch the character you play. |
| `:direct` | `:d` | Give instructions for the scene. |
| `:card` | `:c` | Generate a Story Card or Prompt Card. |
| `:update` | `:u` | Update an existing card. |
| `:motive` | `:v` | Record a character’s current motivation. |
| `:reflect` | `:x` | Record a character’s thoughts. |
| `:relationships` | `:r` | Show connections recorded in cards. |
| `:speed` | `:z` | Set the story’s pacing multiplier or reset it. |
| `:help` | `:h` | Show help for Toolbox and Simple Calendar. |
| `:list` | `:l` | List available Toolbox commands. |
| `:summary repair` | — | Check and repair saved Smart Summary boundaries in Input. |

Use `:card -s Mara` for a Story Card or `:card -p Mara` for a Prompt Card. Add a template with `-t`, for example `:card -s -t=character Mara` or `:card -s -t="Trade Route" Amber Road`. Omit `-t` for free-form generation. Edit the **Component – Character**, **Component – World**, and **Component – Story** template cards in Story Cards. In compatible tool output, edit **Visible to AI? (Y/N)** to control whether Toolbox inserts that output as an aside.

The **Character** template assigns the status in the title for both card formats. With no existing Character Prompt Cards and no current protagonist, Toolbox creates `Mara - Character (Protagonist)`. Otherwise, the new character gets `(Supporting Character)`. Use `:protagonist` to change who you play.

Editable templates appear in Story Cards under the single custom type `Template`. The optional `Prompt Category: Character`, `Prompt Category: World`, or `Prompt Category: Story` line in Notes controls the generated Prompt Card type. The default is `World`. Existing `Component - …` templates move to `Template` when Toolbox next runs in normal mode.

For narrative generation, Toolbox adds `The story is told from Mara Elara Vale's perspective.` to **Core Instructions** when the card is named `Mara Elara Vale - Character (Protagonist)`. The rule works with Default Instructions and Basic Personification disabled. When `:protagonist` (`:p`) switches between two named protagonists, Toolbox sends a bracketed notice to the model before generation and inserts it at the start of the saved response. The notice uses both full card names, stays in story history for later context, and appears once in a retried response. The prompt opens the scene from the new character's perspective and continues from the last event. The existing **Style** card governs grammatical person and tense.

Use a cadence flag such as `-s20` to repeat a supported tool command. For example, `:card -s20 -s -t=event a turning point` schedules a Story Card every 20 turns. Edit scheduled entries in the **Tool Schedule** Story Card.

## Simple Calendar commands

Enter calendar commands in **Story**, **Do**, or **Say**. Type the command directly, for example `:skip 3 days`.

| Command | Description |
| --- | --- |
| `:date`, `:calendar`, `:time` | Show the current date and the season when enabled. |
| `:skip night` | Advance to the next morning. |
| `:skip 5 days`, `:skip 2 weeks`, `:skip 3 months`, `:skip 1 year` | Advance by the requested duration. |
| `:skip 1 year 2 months 3 days` | Combine units in one skip. |
| `:yes`, `:no` | Confirm or cancel a pending skip. |
| `:undo` | Revert the latest skip within three actions. |
| `:time help`, `/help` | Show calendar-only help. |

Skips of seven days or fewer run immediately by default. Longer skips require confirmation.

## Configuration

Use the **Tool Settings**, **Context Settings**, and **Misc Settings** Story Cards to configure Toolbox. Improved Story Summarization starts enabled. AI Card Management, Prompt Load/Unload Notifications, and Reminder Text start disabled. Turn off AI Dungeon’s native Auto Summarization if you use Toolbox’s Smart Summary.

### Smart Summary repair

Toolbox checks the saved boundaries before starting or saving a summary. It repairs shifts it can verify from the source text, its fingerprint, and neighboring boundaries. If a boundary is ambiguous or the covered text changed, Toolbox pauses compression and leaves narration available.

Enter `:summary repair` as a **Do** or **Say** action. The command reports repaired, archived, partially verified, and unresolved ranges through the adventure message and the script log. It updates card descriptions only. Input stops before generation, so AI Dungeon may also show its generic script-stop message. Older cards gain a fingerprint when both ends of their source can be located. If only the ending can be located, Toolbox records it and reports the limited evidence. [AI Dungeon Scripting API](https://help.aidungeon.com/faq/how-do-i-write-scripts-and-use-scripting)

Edit the **⏳ Simple Calendar** Story Card Entry to set the date or era, for example `Date: 29 February 2024 Age of Stars`. Edit its Description to change `Enabled` or `Auto-Skip Limit`. Existing **World Calendar** cards move to **Settings** and become **⏳ Simple Calendar** when Toolbox next runs with Optimized Context off. The defaults for new adventures are at the top of [`scripts/library.js`](scripts/library.js), where you can also configure Toolbox defaults and Dynamic Opening.

Set `Hemisphere: South` in the card's Description to use Southern Hemisphere seasons. The default is `Hemisphere: North`. Set `Seasons: false` to omit the season from the card Entry, date commands, and the calendar context sent to the AI. Set `Seasons: true` to restore seasons for the selected hemisphere.

Set `SEASONS_ENABLED: false` in `WorldCalendarSettings` at the top of the Library script to disable seasons by default. An explicit `Seasons: true` or `Seasons: false` in the card's Description overrides this default.

### Prompt Load Order

In **Story Cards → Prompt Load Order**, edit the letter before a card’s name or move the entire line to change its position.

| Status | Prompt Card visibility | AI Card Management |
| --- | --- | --- |
| `Y` | Loaded | May unload it. |
| `N` | Hidden | May load it. |
| `L` (Locked) | Loaded | Only the player can change it. |
| `B` (Blocked) | Hidden | Only the player can change it. |

For a new adventure, edit `ToolboxSettings` next to `WorldCalendarSettings` at the top of [`scripts/library.js`](scripts/library.js). With `AI Card Management` enabled, `ToolboxSettings.LockedPromptCards` sets matching cards to `L` when Toolbox first creates `Prompt Load Order`. Enter full titles, including any leading emoji. Title placeholders can use the same `${...}` text as the cards.

Locked and blocked cards keep their statuses when Toolbox refreshes the order or a card is renamed. Prompt Cards added after initialization start at `Y`. The status controls the Prompt Cards layer of Toolbox’s context, including when AI Card Management is off.

#### Calendar-driven quests

With Simple Calendar enabled, a `Prompt - Quest` card can opt in by putting these lines in its Notes:

```text
Track: Main
Starts: 6 June 1761
Last active day: 19 June 1761
```

Use `Track: Main` or `Track: Secondary` and give each quest its own dates. The first and last days are inclusive. Omit `Last active day` for an open quest. Narrative deadlines and completion conditions in Notes do not close quests automatically.

The first calendar sync sets scheduled rows to `L` while active and `B` outside their own dates. Skips, undo and date edits use the resulting calendar date. After the first sync, a manual change to a quest’s letter takes precedence over its schedule, including on later dates. To close an open quest manually, set it to `B`. Quest scheduling resumes with the rest of Toolbox when Optimized Context is off.

### Optimized Context

While Optimized Context is on, `:help`, `:list`, `:relationships` and their aliases remain available, along with `:1`–`:4` for existing Ideas. An enabled calendar also supports date and help commands, cancellation with `:no`, and `:undo`.

Toolbox context assembly, model-based tools, schedules, `:skip` and `:yes` resume after Optimized Context is off. Settings, cards, and the calendar state are retained. The script reads `info.useCacheEfficient`. If Input does not receive that field, it uses the last mode until a later hook reports the change.

## Documentation and tests

- [Detailed guide in Russian](Toolbox-Modified-Guide.md)
- [Verification report](Toolbox-Modified-Verification.md)

Run the tests from the repository root with Node.js. The suite includes reference fixtures from Toolbox v3.34 and Simple Calendar and exercises all three hooks locally.

```sh
node --test tests/toolbox.test.cjs
```

## Credits and licenses

Toolbox Modified is based on [Toolbox v3.34](https://github.com/FaraC-scripts/Toolbox/tree/b75a455261b234e4958f1f33999a9a6518aec115) by FaraC. The calendar engine comes from [Simple Calendar](https://github.com/wertyqazx/ai-dungeon-simple-calendar/tree/0ee8c2dc965a23d238b25c8cbf66c393ead0c125) by wertyqazx (Jubami).

- [Toolbox MIT license](LICENSE)
- [World Calendar MIT license](LICENSE-World-Calendar.txt)
