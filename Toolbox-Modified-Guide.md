# Toolbox Modified + Simple Calendar

This build combines Toolbox Modified `3.34-modified.2`, based on [Toolbox v3.34](https://github.com/FaraC-scripts/Toolbox/tree/b75a455261b234e4958f1f33999a9a6518aec115) by **FaraC**, with [Simple Calendar](https://github.com/wertyqazx/ai-dungeon-simple-calendar/tree/0ee8c2dc965a23d238b25c8cbf66c393ead0c125) by **wertyqazx (Jubami)**. Both use the MIT license. See the [Toolbox license](LICENSE) and [Calendar license](LICENSE-World-Calendar.txt).

## Installation

Enable scripts in your scenario and open the [AI Dungeon Scripting Editor](https://help.aidungeon.com/scripting). Copy each file in [`scripts/`](scripts/) into the matching `Library`, `Input`, `Context` or `Output` tab and save. If you already use Toolbox, replace it so only one copy runs.

When upgrading, replace **all four tabs**. Run a turn with Optimized Context off. Toolbox moves the World Calendar card to **Settings** and renames it **⏳ Simple Calendar**, keeping its date and settings. It also renames CYOA Choice Size to Ideas Choice Size and keeps your value. In new adventures the calendar starts disabled. Change `Enabled: false` to `Enabled: true` in the card’s **Description** to activate it.

## Commands

Enter commands in **Do** or **Say** mode. Start each command with `:`. Command names and template types are case-insensitive.

| Command | Alias | Description |
| --- | --- | --- |
| `:ideas` | `:a` | Generate four options. Choose one with `:1`, `:2`, `:3` or `:4`. |
| `:snapshot` | `:s` | Describe a scene visually. Try `:s the docks`. |
| `:mindview` | `:m` | Show a character’s inner monologue. Try `:m Mara`. |
| `:map` | `:w` | Describe the layout, connections and landmarks of a place. Try `:w Red Willow Tavern`. |
| `:fastforward` | `:f` | Summarize events up to a given point. Try `:f the next morning`. |
| `:protagonist` | `:p` | Switch the character you play. Try `:p Mara`. |
| `:direct` | `:d` | Set the direction of the scene. Try `:d Mara waits for the bell`. |
| `:card` | `:c` | Create a Prompt Card or Story Card. |
| `:update` | `:u` | Update a card. Try `:u Mara; include her new role`. |
| `:motive` | `:v` | Record a character’s current motive. Try `:v Mara`. |
| `:reflect` | `:x` | Record a character’s thoughts. Try `:x Mara`. |
| `:relationships` | `:r` | Show relationships recorded in cards. |
| `:speed` | `:z` | Change the narrative pace. Try `:z 0.25` or `:z reset`. |
| `:help` | `:h` | Show Toolbox help followed by Simple Calendar help. |
| `:list` | `:l` | List available tools. |
| `:summary repair` | — | Check and repair Smart Summary boundaries without generating text. |

Fast Forward uses headings such as `⏩ Fast Forward: Events leading up to the next morning`. In tools with a visibility switch, the result follows `Visible to AI? (Y/N)`. Edit the response and change `N` to `Y` to include the result as an aside in the model’s context. Change it back to `N` to hide it.

To schedule a tool, append a number to `-s`. Try `:snapshot -s20 the docks` or `:card -s20 -s -t=event a turning point`. The tool runs immediately and repeats at the specified interval on eligible turns. Edit entries in **Tool Schedule**. For tools other than `:card`, a bare `-s` uses the default interval of 10 turns.

## Simple Calendar

Enter calendar commands directly in **Story**, **Do** or **Say** mode, for example `:skip 3 days`. The **⏳ Simple Calendar** card under **Settings** shows the date and optionally the season. Only `:skip` advances the date. Ordinary turns and Toolbox Fast Forward leave it unchanged.

| Command | Result |
| --- | --- |
| `:date`, `:calendar`, `:time` | Show the current date and season if enabled. |
| `:skip night` | Advance to the next morning with a brief overnight scene. |
| `:skip 5 days`, `:skip 2 weeks`, `:skip 3 months`, `:skip 1 year` | Skip the specified period and start a new scene. |
| `:skip 1 year 2 months 3 days` | Combine several units in one skip. |
| `:yes`, `:no` | Confirm or cancel a pending skip. |
| `:undo` | Reverse the last skip within the original three-action window. |
| `:time help` | Show calendar help only. |
| `:help`, `:h` | Show combined help even when the calendar is disabled. |

By default, skips of up to seven days take effect immediately. Longer skips require confirmation. Change `Auto-Skip Limit` in **Description** to adjust the threshold. To edit the date and era manually, change the `Date:` line in **Entry** to a value such as `Date: 29 February 2024 Age of Stars`. A short date such as `2024-02-29` keeps the current era.

**Description** defaults to `Hemisphere: North`. Use `Hemisphere: South` for the Southern Hemisphere. Set `Seasons: false` to hide the season from **Entry**, date responses and the calendar’s model context. Set `Seasons: true` to restore it for the selected hemisphere.

To disable seasons by default, set `SEASONS_ENABLED: false` in `WorldCalendarSettings` at the top of Library. An explicit `Seasons` value in **Description** takes precedence.

Set defaults for new adventures in `WorldCalendarSettings` at the top of [`scripts/library.js`](scripts/library.js). The initial date is 1 January 2000 AD. A single skip can cover roughly 1,000 years. Use the ⏳ Simple Calendar card to turn the calendar on or off.

## Cards

| Input | Result |
| --- | --- |
| `:card Deepwater Station` | Generate a free-form card using **Tool Settings → Default to Prompt Cards** to select the format. |
| `:card -p -t=character Mara` | Create a Prompt Card from the Character template. |
| `:card -s -t=location Deepwater Station; include the old elevator` | Create a Story Card from the Location template with an extra instruction after the semicolon. |
| `:card -s -t="Trade Route" Amber Road` | Create a Trade Route Story Card. Toolbox uses a matching template if available and otherwise generates a free-form entry. |

Use `-p` for a Prompt Card or `-s` for a Story Card. If you supply both flags, the last one wins. Use `-t=` to select a type and its matching template if one exists. Quote multi-word names.

**Prompt Load Order** controls which Prompt Cards enter the context. Toolbox derives Story Card triggers from the title according to **Full-Title Triggers**. Edit fields or switch `S/P` in the generated response. To change Story Card triggers, edit `🎴 Card Triggers:` above the visibility switch. Changes take effect on the next action. Undo keeps the card. Retry replaces it after successful generation.

The **Character** template assigns the status in the title for both card formats. With no existing Character Prompt Cards and no current protagonist, Toolbox creates `Mara - Character (Protagonist)`. Otherwise, the new character gets `(Supporting Character)`. Use `:protagonist` to change who you play.

For ordinary narration, Toolbox adds `The story is told from Mara Elara Vale's perspective.` to **Core Instructions**, taking the full name from `Mara Elara Vale - Character (Protagonist)`. This works even with Default Instructions and Basic Personification off. When you switch protagonists with `:protagonist` (`:p`), Toolbox sends the model a notice with both full names and inserts it at the start of the saved response.

`[The protagonist has changed from Mara Elara Vale to Quinn Imani Gray. Continue the story from Quinn Imani Gray's perspective.]`

The notice stays in history and enters subsequent context with the response. Retry replaces the response and keeps one copy of the notice. The model receives instructions to establish the new perspective in the first sentence and continue from the last event. **Style** controls grammatical person and tense.

### Editing and creating templates

On first use, Toolbox adds 14 templates under `Template` in **Story Cards**. Open a template and edit **Entry**. To add one, create a card named after the template, such as `🛶 Trade Route`, set **Custom Type** to `Template` and leave **Triggers** empty. Toolbox matches `-t=` to the title regardless of capitalization or a leading emoji.

Set the generated Prompt Card’s category with a single line in **Notes**. Use `Prompt Category: Character`, `Prompt Category: World` or `Prompt Category: Story`. The default is `World`. On the next run in normal mode, Toolbox converts legacy `Component - …` templates to `Template` and preserves their categories in **Notes**.

Example **Entry** for Trade Route

```text
> Name: Give the official name of the route.
> Endpoints: Name the settlements or landmarks it connects. Size: 18
> !{Waypoint Name}: Describe an important stop along the route. Size: 20

> Special Instructions: Include trade constraints from established lore.
```

Each `> Field: instruction` line defines an output field. End a line with `Size: N` to suggest a word count. `Special Instructions` applies to the entire card. For a dynamic field such as `!{Waypoint Name}`, the model supplies a specific name and may generate several differently named lines. `Title` sets the card title. A template field named `Triggers` stays in **Entry** as ordinary text. Use `🎴 Card Triggers:` to control Story Card triggers separately.

| Generated Prompt Card category | Built-in templates |
| --- | --- |
| Character | Character, Relationship |
| World | Class, Profession, Region, Location, Faction, Species, Magic, Technology, Lore, Item, Event, Quest |

## Settings and context

Configure default context, tools, Dynamic Opening and output formatting in `ToolboxSettings` beside `WorldCalendarSettings` at the top of [`scripts/library.js`](scripts/library.js). In an existing adventure, edit the Settings cards.

| Setting | Default |
| --- | --- |
| Improved Story Summarization | `true` |
| AI Card Management | `false` |
| Prompt Load/Unload Notifications | `false` |
| Reminder Text | `false` |

On **Continue**, Smart Summary checks for overflow before adding saved summaries. If enough unsummarized history has accumulated, Toolbox summarizes it first. Otherwise, **Summary Summarization** can combine ordinary **Story Summary** cards that meet the secondary compression threshold. **Compressed Story Summary** cards provide reference material and never undergo another round of compression. If secondary compression does not apply, Toolbox checks the v3.34 fallback rules for primary compression, including the five-**Continue** interval for short passages.

When space is tight, Toolbox prioritizes unsummarized narrative and includes the summaries that fit. Turn off AI Dungeon’s built-in Auto Summarization when using Smart Summary. With AI Card Management enabled, the model can manage Prompt Cards through **Prompt Load Order**. See the [original Toolbox settings](https://github.com/FaraC-scripts/Toolbox/blob/b75a455261b234e4958f1f33999a9a6518aec115/README.md#smart-context).

### Repairing Smart Summary boundaries

Toolbox checks boundaries before summarizing and again before saving. New summaries store action and line numbers, a hash of the narrative and several lines on either side of each boundary. **Compressed Story Summary** cards inherit their source ranges. If indices shift, Toolbox uses matching text and neighboring boundaries to recover them. It marks summaries entirely outside the available history window as archived. For a partially visible range, it checks the visible tail against a saved checkpoint.

If the source text changes or a boundary is ambiguous, Toolbox pauses new summaries. You can keep playing. Enter `:summary repair` in **Do** or **Say** to update verified metadata in **Description** and see a report. The command preserves cards and their **Entry** text. AI Dungeon may display a script-stop message because repair ends the turn in Input before generation. Check the adventure message or script log for the report. See the [AI Dungeon Scripting API](https://help.aidungeon.com/faq/how-do-i-write-scripts-and-use-scripting).

Older summaries gain a hash when Toolbox locates both source boundaries. If only the ending is reliable, the report indicates partial verification. Review the summary manually if the old line is missing from available history and the action number is unknown.

### Prompt Load Order

Open **Prompt Load Order** in Story Cards. Change the first letter of a line to set its status, as in `L - 🏡 Inn - Location`. Move whole lines to reorder loaded cards.

| Status | Visibility | AI Card Management |
| --- | --- | --- |
| `Y` | Loaded | The model can unload the card. |
| `N` | Hidden | The model can load the card. |
| `L` (Locked) | Loaded | Only the player can change the status. |
| `B` (Blocked) | Hidden | Only the player can change the status. |

When Toolbox first creates **Prompt Load Order** with **AI Card Management** enabled, it assigns `L` to cards listed in `ToolboxSettings.LockedPromptCards`. Use full titles, including any leading emoji. For titles with placeholders, use the same `${...}` syntax as the card.

Manual statuses also work with AI Card Management off. Toolbox preserves `L` and `B` when refreshing the list, moving lines or renaming cards. Cards added after initialization start with `Y`.

**Optimized Context.** When `info.useCacheEfficient === true`, you can use `:help`, `:list`, `:relationships` and their aliases. Use `:1` through `:4` to choose an option from the previous response. With Simple Calendar enabled, you can check the date (`:date`, `:calendar`, `:time`), request help (`:time help`, `/help`), cancel a pending skip (`:no`) or undo a skip (`:undo`). Date and help commands preserve pending confirmations. To activate the calendar in a new adventure, first run a normal turn with Optimized Context off and enable the ⏳ Simple Calendar card.

Context rebuilding, model-driven tools, scheduling and calendar skips (`:skip`, `:yes`) resume when the flag returns to `false`. Settings, cards and accumulated data persist. Hooks without the flag use its last known value. If Context receives a new value first, Input still uses the previous value that turn. The script produces help, lists and other read-only responses in Output. AI Dungeon may run normal generation before that hook. See the [Scripting API update](https://play.aidungeon.com/whats-new/patch/patch:100000819).

Universal Generator imports support `Placeholder - Main`, `Placeholder - Protagonist` and `Placeholder - Background`. Enable Dynamic Opening under **Hidden → Dynamic Opening** at the top of [`scripts/library.js`](scripts/library.js). It uses Narrative, Scenario, Backstory and Style when the adventure starts. See [Universal Generator and Dynamic Opening](https://github.com/FaraC-scripts/Universal-Generator-Scenario-Publishing#dynamic-openings).
