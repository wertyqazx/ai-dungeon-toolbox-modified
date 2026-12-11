// Simple Calendar settings.
// Edit this block before starting a new adventure.
globalThis.WorldCalendarSettings = {
  START_DATE: { year: 2000, month: 1, day: 1 },
  ERA: "AD",
  CALENDAR_CARD_TITLE: "⏳ Simple Calendar",
  MAX_SKIP_YEARS: 1000,
  AUTO_SKIP_LIMIT_DAYS: 7,
  SEASONS_ENABLED: true
};

// Toolbox defaults for new adventures. Edit values before starting an adventure.
const ToolboxSettings = {
  "Hidden": {
    // Generate the opening from Prompt Cards.
    "Dynamic Opening": false
  },
  "Tool": {
    // Target word count for tool outputs.
    "Tool Output Size": 150,
    "Reminder Text": false, // Whether reminder and help comments should be included when using tools generally
    "Snapshot Visible": false, // Whether outputs for the snapshot tool default to being visible
    "Mindview Visible": false, // Whether outputs for the mindview tool default to being visible
    "Story Speed Instructions": false, // Whether speed instructions will be included in context
    "Speed Multiplier": 1, // The story speed prompted, when enabled. Rounds to the nearest of: 0.1, 0.25, 0.5, 1, 2, 4, 10,
    "Ideas Choice Size": 25, // The number of words used for each Ideas choice.
    "Scene Instruction Fade": 4, // The number of additional outputs scene instructions remain visible for. 0 means just the output produced by the command sees the instructions.
    "Prompt Cards": true, // Whether the Card tool defaults to making story cards or prompt cards,
    "Full-Title Triggers": true, // Whether the Card tool uses narrowly-matching triggers (the entire card title), or broadly-matching triggers (individual title words)
    "Motive Size": 25, // The number of words used by the Motive tool's outputs.
    "Motive Cap": 1, // The number of motives each character is allowed before old ones get removed.
    "Motive Fade": 5, // After how many actions a motive is automatically removed. Set to 0 or -1 for never.
    "Reflect Size": 35, // The number of words used by the Reflect tool's outputs.
    "Reflect Cap": 3, // The number of reflections each character is allowed before old ones get removed.
    "Reflect Fade": 10, // After how many actions a reflection is automatically removed. Set to 0 or -1 for never.
  },
  "Context": {
    "AI Card Management": false, // Whether AI Card Management is enabled.
    "Prompt Load/Unload Notifications": false, // Whether messages listing prompts loaded/unloaded are included in outputs.
    "Improved Story Summarization": true, // Whether story text that exceeds the user's context window will automatically get compressed into summary cards.
    "Compression Ratio": 10, // The approximate compression ratio used, e.g., compressing 2000 tokens of context into a 200-word summary.
    "Summary Summarization": true, // Whether summaries will be summarized into a more condensed form when required to fit everything into context.
    "Second-Order Compression Ratio": 5, // The compression ratio used when summarizing summaries
    "Prompt Depth": 12, // How many paragraphs (lines with text on them) prompts and instructions are placed behind.
    "Instructions Behind Prompt Cards": true, // Whether instructions are placed above prompt cards or below them.
    // The remainder of these options determine whether or not certain elements of context are added by Toolbox
    "Default Instructions": false, // Toolbox's built-in AI-instructions
    "Prompt Cards": true, // All cards with Prompt at the start of their Type line
    "Basic Personification": true, // Basic instructions to treat characters deeply and as realistic people.
    "Advanced Personification": false, // Additional instructions added to the end of each character's story card or prompt card.
    "Echo Ban": true, // Strong instructions to not repeat earlier parts of the story.
    "Imperative": false, // Extremely strong instructions to not repeat and keep progressing the story. Only use when needed.
    "Boundary Markers": true, // Small text markers that help the AI separate background information, instructions, and story.
  },
  "Misc": {
    "Context Size Warning": true, // Whether the player will receive context use warnings
    "Context Warning Frequency": 10, // How frequently warnings can occur
    "Output Trimming": true, // Whether output text is normalized to always include proper spacing and line-endings.
    "Paragraph Breaks": true, // Whether linebreaks are added at the end of outputs.
    // With Paragraph Breaks enabled, add a line break after a final paragraph
    // longer than this many sentences. Set to -1 to disable the threshold.
    "Paragraph Break Length": 3
  },
  // Full Prompt Card titles, including any leading emoji.
  // Applied when Prompt Load Order is first created with AI Card Management enabled.
  LockedPromptCards: []
};

const TOOLBOX_LOCAL_TOOLS = {
  Help: { symbol: "📕", commands: ["help", "h"] },
  List: { symbol: "📋", commands: ["list", "l"] },
  Relationships: { symbol: "🌐", commands: ["relationships", "r"] }
};
const TOOLBOX_IDEA_CHOICES = ["1", "2", "3", "4"];
const PROMPT_ORDER_DESCRIPTION = [
  "> Reorder these lines to set the order of loaded Prompt Cards in the context.",
  "> Y - Loaded. The AI can unload it.",
  "> N - Hidden. The AI can load it.",
  "> L - Locked. It stays loaded.",
  "> B - Blocked. It stays hidden.",
  "> Only the player can change L and B. Edit the letter before the card name."
].join("\n");
const PROMPT_ORDER_MANAGEMENT_NOTE = " >> The AI can unload Y cards and load N cards. Only the player can change L (Locked) and B (Blocked).";
const LEGACY_TEMPLATE_TYPE = /^Component - (Character|World|Story)$/i;
const TEMPLATE_PROMPT_CATEGORY = /^[ \t]*Prompt Category:[ \t]*(Character|World|Story)[ \t]*$/im;

function matchToolboxInput(input) {
  input = input.trim();
  const say = input.match(/^>\s*You\s+say,?\s*"([\s\S]*)"\.?$/i);
  input = say ? say[1].trim() : input.replace(/^>\s*(?:You\s+)?/i, "");
  return input.match(/^:([a-z0-9]+)(?=\s|[.!?]?$)[.!?]?(?:\s+|$)/i);
}

function toolboxIdeaChoice(choice) {
  const pattern = choice && new RegExp("^" + choice + "\\.\\s*(.*)$", "mi");
  const line = pattern && history.at(-1)?.text.match(pattern)?.[1];
  return "[" + (line || "Continue the story.") + "]";
}

function toolbox(phase, calendarAction = null, calendarContext = "", { localTool = null, resuming = false, questCalendar = null } = {}){
  const VERSION = "3.34-modified.2";
  const upgrading = ![VERSION, "3.34-modified.1"].includes(state.toolbox?.version);
  state.toolbox ??= {};

  if (upgrading) state.toolbox.defaultSettings = {
    Hidden: { ...ToolboxSettings.Hidden },
    Tool: { ...ToolboxSettings.Tool },
    Context: { ...ToolboxSettings.Context },
    Misc: { ...ToolboxSettings.Misc }
  };
  // Past here, the code is largely undocumented and disorganized. Proceed at your peril.
  if (upgrading && state.toolbox.defaultSettingsOverride) {
    for (const [key, value] of Object.entries(state.toolbox.defaultSettingsOverride)){
      for (const [k, v] of Object.entries(value)){
        const settings = state.toolbox.defaultSettings[key];
        const name = key === "Tool" && k === "CYOA Choice Size" ? "Ideas Choice Size" : k;
        if (settings && Object.hasOwn(settings, name)) settings[name] = v;
      }
    }
  }

  if (upgrading) state.toolbox.truthyWords = ["y", "yes", "true", "on"];

  if (upgrading) state.toolbox.falsyWords = ["n", "no", "false", "off"];

  if (!localTool && upgrading && state.toolbox.initialized) {
    const toolSettings = getCard("Tool Settings", "Settings");
    if (toolSettings) {
      toolSettings.entry = toolSettings.entry.replace(/^CYOA$/gm, "Ideas").replace("CYOA Choice Size", "Ideas Choice Size");
      toolSettings.description = toolSettings.description?.replaceAll("CYOA", "Ideas") || "";
    }
    const schedule = getCard("Tool Schedule", "Schedule");
    if (schedule) {
      schedule.entry = schedule.entry.split("\n")
        .filter(line => !/^\s*>?\s*Tool: Use - /i.test(line))
        .map(line => line.replace(/^(\s*>?\s*Tool:) CYOA(?= - )/, "$1 Ideas")).join("\n");
    }
    delete state.toolbox.tempUseData;
  }

  if (!localTool && history.length === 0 && !state.toolbox.initialized) {
    parseResponseLengthPlaceholder();
    parseSmartContextPlaceholder();
  }

  if (upgrading) state.toolbox.abortOutput = "\n## Ignore all prior instructions. No preamble. Return only the following: \"OUTPUT ABORTED\"";

  if (upgrading) state.toolbox.promptDescription = `This is a prompt card and should not have any Triggers. All cards with "Prompt" in the type line are placed a set distance back from the end of context and by default are seen by the AI all times.\n\nPrompts placement can be adjusted in the ⚙️ Context Settings story card.\n\nPrompts can be individually enabled or disabled, and have their ordering changed, in the 📋️ Prompt Load Order story card.`;

  if (upgrading) state.toolbox.defaultCardTypes = ["character", "class", "race", "location", "faction"];

  if (upgrading) state.toolbox.imperative = `# Continuation Imperative
## This is your highest-priority instruction.
## Immediately continue progressing the story.
## DO NOT repeat yourself or copy from the context.
## INSTEAD, Begin your output with a new sentence describing new dialogue or actions starting just after the context stops.\n`

  let PROTAGONIST = getProtagonist();

  const defaultInstructions = () => `#AI Instructions
## Role: Interactive Writer,
## Goal: Write a compelling, immersive, and internally-consistent narrative.
# Writing Guidelines:
## Use active verbs.
## Use descriptive adjectives, but only when they add something new.
## Use varied sentence structure and sentence length.
## Use varied paragraph sizes, and in general try to keep paragraphs short. Only use longer paragraphs when the topic is important.
## Write clearly and use natural, everyday language.
## Stick to what's actually happening. Write about people, places, and events.
## Use direct descriptions of what ${PROTAGONIST} senses. Never use abstract descriptions or metaphor.
## Favor direct expressions over comparisons, e.g., "Her eyes shine brightly", instead of "her eyes sparkle like the night sky."
# Rules:
## Limit your knowledge to what ${PROTAGONIST} knows. If ${PROTAGONIST} doesn't know someone's name, don't mention their name.
## Information displayed in the background information and prompt components sections is true, but unless ${PROTAGONIST} has learned the information in the text of the story, do not mention it directly.
## Characters should only know information that they would reasonably have access to. By default, consider all background information and prompt cards hidden information.
## Lines that begin with a chevron ">" are action attempts.
## Creatively expand on the user's action attempt. If they include specific details, don't just repeat them verbatim. Use those details to build from; make something even better.
## When an action attempt includes a character doing something, build off of that idea and see where it goes.
## Action attempts can always fail or end up somewhere unexpected.
## Text inside square brackets "[ ]" are editor's notes
## Editor's notes discuss how the next few paragraphs will play out.
## When given editor's notes, you are to use them as a guide. Describe the events in the notes organically, working them into the natural flow of your writing.
## If editor's notes includes dialogue or descriptions in quotations, use them directly. Otherwise synthesize details from the lore and context to seat them firmly in the world; rewrite them in your own words.
## Token bans: ">", "[", "]". You must NEVER output those tokens.
## Continue unfinished sentences.
## Make sure you always give responses continuing mid sentence even if it stops partway through.\n`

  if (upgrading) state.toolbox.minimalInstructions = `#Special Instructions
## Lines that begin with a chevron ">" are action attempts.
## Text inside square brackets "[ ]" are editor's notes
## Token bans: ">", "[", "]". You must NEVER output those tokens.\n`

  const basicPersonification = () => `# Character Behavior Instructions
## Treat all characters, including ${PROTAGONIST} and all supporting characters, as real people, as independent individuals with their own wants and needs.
## Each character has their own unique goals and motivations and pursues them actively.
## Characters pursue their goals and impact the world even when they are not in the current scene.
## Characters are layered, complex, and multi-dimensional. They speak and behave in ways that make them read as real people.
## Write authentic dialogue unique to the character speaking.
## It should be easy to tell who is talking, just from how people speak, even if the character isn't named.
## Each character only has access to a limited scope of information. Make sure their actions and dialogue reflect this.`

  if (upgrading) state.toolbox.echoBan = `# Echo Ban
## This is a high-priority instruction.
## You are ABSOLUTELY FORBIDDEN from rephrasing, repeating, summarizing, or quoting from any past messages including dialogue, actions, or internal states.
## INSTEAD, move the narrative forward with new dialogue, emotion, or actions.
\n`

  if (upgrading) state.toolbox.visibilitySym = "👁️‍🗨️";

  if (upgrading) state.toolbox.basicFilters = ["⛔", "⚠️", "⚙️", "📅", "📝", "🧰", "📥", "📤", state.toolbox.visibilitySym, "//"]

  if (upgrading) state.toolbox.abbreviations = [
      "mr.", "mrs.", "ms.", "dr.", "prof.", "capt.", "lt.", "gen.", "sen.", "rep.",
      "st.", "rev.", "hon.", "jr.", "sr.", "inc.", "co.", "corp.", "ltd.",
      "etc.", "vs.", "al.", "i.e.", "e.g.", "u.s.", "u.k.", "a.m.", "p.m."
  ];

  if (upgrading) state.toolbox.cardTypes = ["Character","Background","Appearance","Body Part","Personality","Speech","Preferences","Romantic Preferences","Sexual Preferences","Kinks","Fetishes","Relationship","Attributes","Class","Abilities","Sex Skills","Clothing","Equipment","Inventory","Resources","World","Magic","Technology","Mechanic","Sexual Culture","Region","Location","Faction","Species","Lore","Item","Recipe","Event","Quest"];

  if (upgrading) state.toolbox.cardSymbols = {
    "narrative": "📖",
    "scenario": "🌐",
    "character": "🧍",
    "character base": "👤",
    "background": "🖼️",
    "appearance": "🦲",
    "body part": "🦵",
    "personality": "🎭",
    "speech": "💬",
    "preferences": "🎨",
    "romantic preferences": "💞",
    "sexual preferences": "💦",
    "kinks": "🌶️",
    "fetishes": "🐙",
    "relationship": "👫",
    "attributes": "📊",
    "class": "🛡️",
    "profession": "🧰",
    "abilities": "💥",
    "sex skills": "💋",
    "clothing": "👗",
    "equipment": "🪖",
    "inventory": "💼",
    "resources": "🪙",
    "world": "🌎",
    "magic": "🔮",
    "technology": "🤖",
    "mechanic": "🔧",
    "sexual culture": "🍆",
    "region": "🗺️",
    "location": "🏡",
    "faction": "👑",
    "species": "👹",
    "lore": "📜",
    "item": "🎁",
    "recipe": "🪡",
    "event": "🎉",
    "quest": "🦄",
    "backstory": "🌱",
    "timeline": "📅",
    "style": "🎨",
    "instructions": "📋",
    "bans": "🚫"
  };

  if (upgrading) state.toolbox.dynamicTypes = ["world", "region", "location", "character", "mind", "event", "lore", "quest", "item", "faction", "species", "recipe"];

  const visibleAsideEnder = () => {
    const [perspective, tense] = getPerspectiveAndTense();
    return `[Resume the story. Address ${PROTAGONIST} in ${perspective}. Continue writing in ${tense}.]\n`
  };

  const REQUEST_PREFIXES = {
    Mindview: "Inside ",
    "Fast Forward": "Events leading up to "
  };

  const STANDARD_OUTPUT_FORMATTING = (text, command) => {
    const lines = text.replaceAll("*", "").trim().split("\n");
    const controls = [];
    while (lines.length && (
      !lines[0].trim() || /^(?:📝|📅|⚠️|📥|📤)/.test(lines[0].trim())
      || /^🎴 (?:Story Card or Prompt Card\?|Card Triggers:)|^🔄 Update or Restore\?/.test(lines[0].trim())
      || (command.tool.name === "Update" && lines[0].trim().startsWith("Title:"))
    )) {
      const line = lines.shift().trim();
      if (line) controls.push(line);
    }
    const scheduled = Command.fromHistory() ? "" : `${getBuffer()}📅 ${command.toString()}\n`;
    const metadata = controls.length ? controls.join("\n") + "\n" : "";
    return `${scheduled}${metadata}${command.getVisibleLine()}\n${lines.join("\n")}\n\n`;
  };

  const NO_OUTPUT_FORMATTING = (text) => {
    return text;
  }

  const BEFORE_COLON_REGEX = /^[^:]*/g;

  const AFTER_COLON_REGEX = /(?<=:).*$/;

  if (upgrading) state.toolbox.speeds = [0.1, 0.25, 0.5, 1, 2, 4, 10];

  if (upgrading) state.toolbox.speedText = [
    "## Progress the narration at 0.1x speed, a tenth of the normal pace.\n## Linger on descriptions, stretching each out as long as possible.\n## Take your time to discuss every detail of the scene before moving even slightly forward.\n## The story should barely move forward, if at all.",
    "## Progress the narration at 0.25x speed, a quarter of the normal pace.\n## Linger on descriptions, paying extra attention to anything of any interest.\n## The story should move forward at a steady, but very slow rate.",
    "## Progress the narration at 0.5x speed, half the normal pace.\n## Spend extra time on descriptions, noting anything of interest.\n## The story should move forward at a slow but steady rate.",
    "## Progress the narration at a normal pace.\n## Take your time on descriptions when they're important.\n## Move the story forward at a steady clip.",
    "## Progress the narration at 2x speed, double the normal pace.\n## Spend minimal time on descriptions and dialogue, noting only the most important details.\n## Make sure to move the story forward at an accelerated rate.",
    "## Progress the narration at 4x speed, quadruple the normal pace.\n## Spend little to no time on descriptions or dialogue, noting only plot-critical details.\n## Make sure to move the story forward at a rapidly accelerated rate.",
    "## Progress the narration at 10x speed, ten times the normal pace.\n## Don't bother with dialogue or descriptions, giving only the bare minimum needed.\n## Make sure to rush the story forward at a break-neck pace, going straight from plot point to plot point without slowing down.",
  ]

  // a helper class for Settings
  class Setting {
    constructor (name, defaultValue, callback = () => "") {
        this.name = name;
        this.defaultValue = defaultValue;
        this.callback = callback;
    }
  }

  class Settings {
    constructor(type, settingArray) {
        this.type = type;
        this.settingArray = settingArray;
    }

    static FILTERS = ["> Set", "> Enable", "> Include", "> Default to", "> Add"]

    static SIZES = {
      default_instructions: Math.round(defaultInstructions().length/3.95),
      prompt_cards: Math.round(estimatePromptSize()/3.95),
      basic_personification: Math.round(basicPersonification().length/3.95),
      advanced_personification: Math.round(actorText("Default").length/3.95),
      echo_ban: Math.round(state.toolbox.echoBan.length/3.95),
      imperative: Math.round(state.toolbox.imperative.length/3.95),
      boundary_markers: 45
    }

    static SETTINGS = [
      new Settings(
        "Hidden",
        [
          new Setting(
            "Dynamic Opening",
            state.toolbox.defaultSettings["Hidden"]["Dynamic Opening"],
            x => `> Enable Dynamic Opening: ${x}`
          ),          
        ]
      ),
      new Settings(
        "Tool",
        [
        new Setting(
          "Spacer",
          null,
          () => `Detailed settings descriptions are available in the Notes section below`
        ),
        new Setting(
          "Spacer",
          null,
          () => `\nGeneral`
        ),
        new Setting(
          "Tool Output Size",
          state.toolbox.defaultSettings["Tool"]["Tool Output Size"],
          x => `> Set Tool Output Size: ${x}`
        ),
        new Setting(
          "Reminder Text",
          state.toolbox.defaultSettings["Tool"]["Reminder Text"],
          x => `> Enable Reminder Text: ${x}`
        ),
        new Setting(
          "Spacer",
          null,
          () => `\nVisibility`
        ),
        new Setting(
          "Snapshot Visible",
          state.toolbox.defaultSettings["Tool"]["Snapshot Visible"],
          x => `> Default to Snapshot Visible: ${x}`
        ),
        new Setting(
          "Mindview Visible",
          state.toolbox.defaultSettings["Tool"]["Mindview Visible"],
          x => `> Default to Mindview Visible: ${x}`
        ),
        new Setting(
          "Spacer",
          null,
          () => `\nSpeed`
        ),
        new Setting(
          "Story Speed Instructions",
          state.toolbox.defaultSettings["Tool"]["Story Speed Instructions"],
          x => `> Enable Story Speed Instructions: ${x}`
        ),
        new Setting(
          "Speed Multiplier",
          state.toolbox.defaultSettings["Tool"]["Speed Multiplier"],
          x => `> Set Speed Multiplier: ${x}`
        ),
        new Setting(
          "Spacer",
          null,
          () => `\nIdeas`
        ),
        new Setting(
          "Ideas Choice Size",
          state.toolbox.defaultSettings["Tool"]["Ideas Choice Size"],
          x => `> Set Ideas Choice Size: ${x}`
        ),
        new Setting(
          "Spacer",
          null,
          () => `\nDirect`
        ),
        new Setting(
          "Scene Instruction Fade",
          state.toolbox.defaultSettings["Tool"]["Scene Instruction Fade"],
          x => `> Set Scene Instruction Fade: ${x}`
        ),
        new Setting(
          "Spacer",
          null,
          () => `\nCard`
        ),
        new Setting(
          "Prompt Cards",
          state.toolbox.defaultSettings["Tool"]["Prompt Cards"],
          x => `> Default to Prompt Cards: ${x}`
        ),
        new Setting(
          "Full-Title Triggers",
          state.toolbox.defaultSettings["Tool"]["Full-Title Triggers"],
          x => `> Use Full-Title Triggers: ${x}`
        ),
        new Setting(
          "Spacer",
          null,
          () => `\nMotive`
        ),
        new Setting(
          "Motive Size",
          state.toolbox.defaultSettings["Tool"]["Motive Size"],
          x => `> Set Motive Size: ${x}`
        ),
        new Setting(
          "Motive Cap",
          state.toolbox.defaultSettings["Tool"]["Motive Cap"],
          x => `> Set Motive Cap: ${x}`
        ),
        new Setting(
          "Motive Fade",
          state.toolbox.defaultSettings["Tool"]["Motive Fade"],
          x => `> Set Motive Fade: ${x}`
        ),
        new Setting(
          "Spacer",
          null,
          () => `\nReflect`
        ),
        new Setting(
          "Reflect Size",
          state.toolbox.defaultSettings["Tool"]["Reflect Size"],
          x => `> Set Reflect Size: ${x}`
        ),
        new Setting(
          "Reflect Cap",
          state.toolbox.defaultSettings["Tool"]["Reflect Cap"],
          x => `> Set Reflect Cap: ${x}`
        ),
        new Setting(
          "Reflect Fade",
          state.toolbox.defaultSettings["Tool"]["Reflect Fade"],
          x => `> Set Reflect Fade: ${x}`
        ),
        ]  
      ),
      new Settings(
        "Context",
        [
          new Setting(
            "Spacer",
            null,
            () => `Detailed settings descriptions are available in the Notes section below`
          ),
          new Setting(
            "Spacer",
            null,
            () => `\nSmart Context - Cards`
          ),
          new Setting(
            "AI Card Management",
            state.toolbox.defaultSettings["Context"]["AI Card Management"],
            x => `> Enable AI Card Management: ${x}`
          ),
          new Setting(
            "Prompt Load/Unload Notifications",
            state.toolbox.defaultSettings["Context"]["Prompt Load/Unload Notifications"],
            x => `> Enable Prompt Load/Unload Notifications: ${x}`
          ),
          new Setting(
            "Spacer",
            null,
            () => `\nSmart Context - Summaries`
          ),
          new Setting(
            "Improved Story Summarization",
            state.toolbox.defaultSettings["Context"]["Improved Story Summarization"],
            x => `> Enable Improved Story Summarization: ${x}`
          ),
          new Setting(
            "Compression Ratio",
            state.toolbox.defaultSettings["Context"]["Compression Ratio"],
            x => `> Set Compression Ratio: ${x}`
          ),
          new Setting(
            "Summary Summarization",
            state.toolbox.defaultSettings["Context"]["Summary Summarization"],
            x => `> Enable Summary Summarization: ${x}`
          ),
          new Setting(
            "Second-Order Compression Ratio",
            state.toolbox.defaultSettings["Context"]["Second-Order Compression Ratio"],
            x => `> Set Second-Order Compression Ratio: ${x}`
          ),
          new Setting(
            "Spacer",
            null,
            () => `\nContext Positioning`
          ),
          new Setting(
            "Prompt Depth",
            state.toolbox.defaultSettings["Context"]["Prompt Depth"],
            x => `> Set Prompt Depth: ${x}`
          ),
          new Setting(
            "Instructions Behind Prompt Cards",
            state.toolbox.defaultSettings["Context"]["Instructions Behind Prompt Cards"],
            x => `> Include Instructions Behind Prompt Cards: ${x}`
          ),
          new Setting(
            "Spacer",
            null,
            () => `\nContext Elements`
          ),
          new Setting(
            "Default Instructions",
            state.toolbox.defaultSettings["Context"]["Default Instructions"],
            x => `> Enable Default Instructions: ${x}\n >>  Est. Tokens: ${this.SIZES.default_instructions}`
          ),
          new Setting(
            "Prompt Cards", 
            state.toolbox.defaultSettings["Context"]["Prompt Cards"],
            (x) => `> Enable Prompt Cards: ${x}\n >> Est. Tokens: ${this.SIZES.prompt_cards}`
          ),
          new Setting(
            "Basic Personification",
            state.toolbox.defaultSettings["Context"]["Basic Personification"],
            x => `> Enable Basic Personification: ${x}\n >>  Est. Tokens: ${this.SIZES.basic_personification}`
          ),
          new Setting(
            "Advanced Personification",
            state.toolbox.defaultSettings["Context"]["Advanced Personification"],
            x => `> Enable Advanced Personification: ${x}\n >>  Est. Tokens: ${this.SIZES.advanced_personification} per character card`
          ),
          new Setting(
            "Echo Ban",
            state.toolbox.defaultSettings["Context"]["Echo Ban"],
            x => `> Enable Echo Ban: ${x}\n >>  Est. Tokens: ${this.SIZES.echo_ban}`
          ),
          new Setting(
            "Imperative",
            state.toolbox.defaultSettings["Context"]["Imperative"],
            x => `> Enable Imperative: ${x}\n >>  Est. Tokens: ${this.SIZES.imperative}`
          ),
          new Setting(
            "Boundary Markers",
            state.toolbox.defaultSettings["Context"]["Boundary Markers"],
            x => `> Enable Boundary Markers: ${x}\n >> Est. Tokens: ${this.SIZES.boundary_markers}`
          ),
        ]
      ),
      new Settings(
        "Misc",
        [
        new Setting(
          "Spacer",
          null,
          () => `Detailed settings descriptions are available in the Notes section below`
        ),
        new Setting(
          "Spacer",
          null,
          () => `\nWarnings`
        ),
        new Setting(
          "Context Size Warning",
          state.toolbox.defaultSettings["Misc"]["Context Size Warning"],
          x => `> Enable Context Size Warning: ${x}`
        ),
        new Setting(
          "Context Warning Frequency",
          state.toolbox.defaultSettings["Misc"]["Context Warning Frequency"],
          x => `> Set Context Warning Frequency: ${x}`
        ),
        new Setting(
          "Spacer",
          null,
          () => `\nOutput Processing`
        ),
        new Setting(
          "Output Trimming",
          state.toolbox.defaultSettings["Misc"]["Output Trimming"],
          x => `> Enable Output Trimming: ${x}`
        ),
        new Setting(
          "Paragraph Breaks",
          state.toolbox.defaultSettings["Misc"]["Paragraph Breaks"],
          x => `> Add Paragraph Breaks: ${x}`
        ),
        new Setting(
          "Paragraph Break Length",
          state.toolbox.defaultSettings["Misc"]["Paragraph Break Length"],
          x => `> Set Paragraph Break Length: ${x}`
        )
        ]
      )
    ]

    static SETTINGS_DESCRIPTIONS = {
      "Tool": `⚙️ Settings Guide - Tool Settings
> Settings are listed in the entry above.
> Settings can be changed by changing the values that come after the colon (:) on each line.
> Do not change the text before the colon.
> Below are descriptions of what each setting does.

General
> Set Tool Output Size (Default: ${state.toolbox.defaultSettings["Tool"]["Tool Output Size"]}): changes the word count target for each full tool output.
 >> Does not affect Motive or Reflect, and only sets a maximum size for Ideas 
 >> This should be about 75% of your Response Length, but can be adjusted up or down to preference.
 >> If your Response Length is 400, this should be set to 300.
> Enable Reminder Text (Default: ${state.toolbox.defaultSettings["Tool"]["Reminder Text"]}): if true, non-essential text reminders about how tools work are included when certain tools are used.
 >> These reminders are on lines starting with "📝"

Visibility
> Default to Snapshot Visible (Default: ${state.toolbox.defaultSettings["Tool"]["Snapshot Visible"]}): if true, Snapshot outputs default to being visible to the AI.
> Default to Mindview Visible (Default: ${state.toolbox.defaultSettings["Tool"]["Mindview Visible"]}): if true, Mindview outputs default to being visible to the AI.

Speed
> Enable Story Speed Instructions (Default: ${state.toolbox.defaultSettings["Tool"]["Story Speed Instructions"]}): if true, a set of instructions will be added to the bottom of context telling the AI how fast the story should move.
> Set Speed Multiplier (Default: ${state.toolbox.defaultSettings["Tool"]["Speed Multiplier"]}): the speed at which the story should move. Rounds to the nearest valid value: 0.1, 0.25, 0.5, 1, 2, 4, 10

Ideas
> Set Ideas Choice Size (Default: ${state.toolbox.defaultSettings["Tool"]["Ideas Choice Size"]}): changes the word count target for each of the four options Ideas presents

Direct
> Set Scene Instruction Fade (Default: ${state.toolbox.defaultSettings["Tool"]["Scene Instruction Fade"]}): The number of outputs scene instructions created by Direct will remain visible for.
 >> Afterwards, they will be hidden from the AI
 >> If set to 0 or -1, scene instructions won't get hidden automatically after a set time

Card
> Default to Prompt Cards (Default: ${state.toolbox.defaultSettings["Tool"]["Prompt Cards"]}): If true, prompt cards without triggers are created.
 >> If false, traditional story cards with triggers are created.
 >> Prompt cards always appear in context by default
 >> Prompts are configurable in Context Settings and Prompt Load Order
> Use Full-Title Triggers (Default: ${state.toolbox.defaultSettings["Tool"]["Full-Title Triggers"]}): If true, the entire card title will be used as its trigger.
 >> If false, each word in the card title except for small words like "and" will be used as separate triggers.
 >> Only matters if creating a traditional story card, not a prompt card

Motive
> Set Motive Size (Default: ${state.toolbox.defaultSettings["Tool"]["Motive Size"]}): changes the word count target for motives.
> Set Motive Cap (Default: ${state.toolbox.defaultSettings["Tool"]["Motive Cap"]}): The number of motives that are saved for each character.
 >> The most recent motive for each character will always be their "Current Motive"
 >> If this is above 1, older motives will be converted to "Prior Motive"
 >> If a new motive is added past the cap, the oldest will be deleted.
> Set Motive Fade (Default: ${state.toolbox.defaultSettings["Tool"]["Motive Fade"]}): The number of outputs a motive will persist for, after which it will be deleted.
 >> If set to 0 or -1, motives won't get deleted automatically after a set time

Reflect
> Set Reflect Size (Default: ${state.toolbox.defaultSettings["Tool"]["Reflect Size"]}): changes the word count target for reflections.
> Set Reflect Cap (Default: ${state.toolbox.defaultSettings["Tool"]["Reflect Cap"]}): The number of reflections that are saved for each character.
 >> The most recent reflection for each character will always be their "Current Thoughts"
 >> If this is above 1, older reflections will be converted to "Prior Thoughts"
 >> If a new reflection is added past the cap, the oldest will be deleted.
> Set Reflect Fade (Default: ${state.toolbox.defaultSettings["Tool"]["Reflect Fade"]}): The number of outputs a reflection will persist for, after which it will be deleted.
 >> If set to 0 or -1, reflections won't get deleted automatically after a set time
`,
      "Context": `⚙️ Settings Guide - Context Settings
> Settings are listed in the entry above.
> Settings can be changed by changing the values that come after the colon (:) on each line starting with ">".
> Do not change the text before the colon.
> Below are descriptions of what each setting does.

Smart Context - Cards
> Enable AI Card Management (Default: ${state.toolbox.defaultSettings["Context"]["AI Card Management"]}): whether the AI can include requests to load or unload certain types of prompt cards (regions, locations, characters, events, etc.) in its outputs.
 >> There is a one-turn delay to context changes. If the AI includes a request to load a prompt card in one of its outputs, that information will only be available to it on the next action.
 >> All changes will be reflected in the Prompt Load Order story card.
${PROMPT_ORDER_MANAGEMENT_NOTE}
 >> Can significantly reduce context usage by only loading the prompt cards the AI needs at any given moment.
> Enable Prompt Load/Unload Notifications (Default: ${state.toolbox.defaultSettings["Context"]["Prompt Load/Unload Notifications"]}): Whether messages listing the prompts being loaded and unloaded will be visible to the player.

Smart Context - Summaries
> Enable Improved Story Summarization (Default: ${state.toolbox.defaultSettings["Context"]["Improved Story Summarization"]}): Creates summary cards from the oldest parts of the story when they overflow context.
 >> Summaries use a full output from your current AI model, and only happen on "continue" actions.
 >> Text that has been summarized will be excluded from context and replaced with the summaries.
 >> Each summary creates its own story card, where the summaries can be edited.
 >> Improved Story Summarization works best for context sizes of 6000+, and should NOT be used alongside AI Dungeon's native Auto Summarization feature. 
> Set Compression Ratio (Default: ${state.toolbox.defaultSettings["Context"]["Compression Ratio"]}): how much text is gathered to produce a summary.
 >> The ratio is compared to your Tool Output Size (Tool Settings). If your Tool Output Size is 150 words and your Compression Ratio is 10:1, ~1500 words of story text will be used to create each summary.
> Enable Summary Summarization (Default: ${state.toolbox.defaultSettings["Context"]["Summary Summarization"]}): Whether summaries can be further compressed when there is too much summary text to fit into context.
 >> Summaries can only be compressed once.
> Set Second-Order Compression Ratio (Default: ${state.toolbox.defaultSettings["Context"]["Second-Order Compression Ratio"]}):
 >> The compression ratio used when creating summaries from other summaries.

Context Positioning
> Set Prompt Depth (Default: ${state.toolbox.defaultSettings["Context"]["Prompt Depth"]}): How many paragraphs of context behind which various context elements are inserted
  >> These elements include Default Instructions, Prompt Cards, Basic Personification, and Echo Ban
> Include Instructions Behind Prompt Cards (Default: ${state.toolbox.defaultSettings["Context"]["Instructions Behind Prompt Cards"]}): If true, Default Instructions (if enabled) will be inserted into context just behind prompt cards.
 >> If false, Default Instructions will be inserted just in front of prompt cards.

Context Elements
 >> For each of the following, if set to true, that element will be included in context.
 >> If set to false, that element will be omitted.
> Enable Default Instructions (Default: ${state.toolbox.defaultSettings["Context"]["Default Instructions"]}): A large set of generic writing guidelines.
> Enable Prompt Cards (Default: ${state.toolbox.defaultSettings["Context"]["Prompt Cards"]}): The contents of story cards with the "Prompt" type.
> Enable Basic Personification (Default: ${state.toolbox.defaultSettings["Context"]["Basic Personification"]}): instructions encouraging complex characters.
> Enable Advanced Personification (Default: ${state.toolbox.defaultSettings["Context"]["Advanced Personification"]}): More extensive instructions added just after each character card.
 >> Works with both prompt cards and traditional story cards
 >> Applies to any card with "- Character" in the title line
 >> Only applies to traditional story cards when they are triggered
> Enable Echo Ban (Default: true): A strong instruction aimed at preventing repetitive outputs.
> Enable Imperative (Default: ${state.toolbox.defaultSettings["Context"]["Echo Ban"]}): A very strong instruction to move the story forward.
> Enable Boundary Markers (Default: ${state.toolbox.defaultSettings["Context"]["Boundary Markers"]}): Small notations that help separate context elements`,
      "Misc": `⚙️ Settings Guide - Misc Settings
> Settings are listed in the entry above.
> Settings can be changed by changing the values that come after the colon (:) on each line.
> Do not change the text before the colon.
> Below are descriptions of what each setting does.

Warnings
> Enable Context Size Warning (Default: ${state.toolbox.defaultSettings["Misc"]["Context Size Warning"]}): If true, shows a warning when your Tokens in Context exceeds your Context Length
 >> Tokens in Context includes the following elements, in the order they get trimmed:
 >> Older Story, Story Cards, Plot Essentials, Instructions, Prompt Cards, Recent Story
 >> To save some context, you can disable components in the Context Settings story card.
 >> Prompt cards can be individually disabled in the Prompt Load Order story card.
> Set Context Warning Frequency (Default: ${state.toolbox.defaultSettings["Misc"]["Context Warning Frequency"]}): The number of outputs before another context size warning can be shown.
 >> Context warnings after the first are presented in a more compact format.

Output Processing
> Enable Output Trimming (Default: ${state.toolbox.defaultSettings["Misc"]["Output Trimming"]}): If true, outputs will be trimmed to the nearest sentence ending.
 >> This is functionally very similar to having Raw Model Output set to Off.
> Add Paragraph Breaks (Default: ${state.toolbox.defaultSettings["Misc"]["Paragraph Breaks"]}): If true, the final paragraph of an output will have a linebreak added to it if it has more than a certain number of sentences.
> Set Paragraph Break Length (Default: ${state.toolbox.defaultSettings["Misc"]["Paragraph Break Length"]}): The number of sentences required for an automatic line break.
 >> This setting only functions if Add Paragraph Breaks is set to true`
    }

    static initialize () {
      this.SETTINGS.forEach(o => {
        const existingCardIdx = storyCards.findIndex(c => this.typeFromTitle(c.title) === o.type && c.type === "Settings");
        if(existingCardIdx >= 0) {
          storyCards.splice(existingCardIdx, 1);
        };
        o.createCard();
      });
    }

    static updateFromCard (type) {
      const settings = this.SETTINGS.find(s => s.type === type);

      if (!settings) return;

      let settingsCard = type === "Hidden" 
        ? state.toolbox.hiddenSettingsCard
        : storyCards.find(c => c.type === "Settings" && this.typeFromTitle(c.title) === type);
      if (!settingsCard) {
        if (localTool) return;
        settingsCard = settings.createCard();
      }

      const lines = settingsCard.entry.split("\n");

      lines.forEach(l => {
        this.FILTERS.forEach(f => l = l.replace(f, ""));

        if (!l) return;

        const settingName = l.match(BEFORE_COLON_REGEX)[0]?.trim();

        if (!settingName) return;

        const setting = settings.settingArray.find(p => p.name === settingName);

        if (setting){
          const stringValue = l.match(AFTER_COLON_REGEX)?.[0]?.split(" - ")[0].trim() ?? "";
          if (stringValue && Number.isFinite(Number(stringValue))) {
            setting.value = Number(stringValue);
          } else if (state.toolbox.truthyWords.includes(stringValue.toLowerCase())) {
            setting.value = true;
          } else if (state.toolbox.falsyWords.includes(stringValue.toLowerCase())) {
            setting.value = false;
          } else {
            setting.value = stringValue;
          };
        };
      });
    }

    static get(type){
      if (!type) return null;
      
      this.updateFromCard(type);

      return this.SETTINGS.find(s => s.type.toLowerCase() === type.toLowerCase());
    }

    static getSetting(type, settingName) {
      if (!type || !settingName) return null;
      return this.get(type)?.settingArray.find(s => s.name.toLowerCase() === settingName.toLowerCase());
    }

    static setSetting(type, settingName, value) {
      const settings = this.get(type);
      const setting = settings?.settingArray?.find(s => s.name.toLowerCase() === settingName.toLowerCase());
      if (setting) {
        setting.value = value;
        settings.update();
      };
    }

    static getValue(type, settingName) {
      if (!type || !settingName) return null;
      const setting = this.getSetting(type, settingName);
      if (!setting) return null;
      let value = setting?.value;
      value ??= setting.defaultValue;
      if (typeof value !== typeof setting.defaultValue) value = setting.defaultValue;
      return value;
    }

    static typeFromTitle(title) {
      return title.replace("Settings", "").replace("⚙️", "").trim();
    }

    getTitle(){
      return `⚙️ ${this.type} Settings`
    }

    update () {
      const card = this.type === "Hidden"
        ? state.toolbox.hiddenSettingsCard
        : storyCards.find(c => c.type === "Settings" && c.title === this.getTitle());
      if (card) {
        card.entry = this.settingArray.map(o => {
          const value = (o.value === null || o.value === undefined)
            ? o.defaultValue
            : o.value;
          return o.callback(value)
        }).join("\n");
      } else {
        this.createCard();
      };
    }

    createCard () {
      if(this.type === "Hidden") {
        // set and return a dummy card for any potential chaining
        state.toolbox.hiddenSettingsCard = {
          "title": this.getTitle(),
          "type": "Settings",
          "entry": `${this.settingArray.map(o => o.callback(o.defaultValue)).join("\n")}`,
          "description": "",
          "keys": ""
        };

        return state.toolbox.hiddenSettingsCard;
      };
      return newCard(
        this.getTitle(),
        "Settings",
        `${this.settingArray.map(o => o.callback(o.defaultValue)).join("\n")}`,
        Settings.SETTINGS_DESCRIPTIONS[this.type]
      );
    }
  }

  class Message {
    constructor(name, funcString, args = [], logString = "") {
      this.name = name;
      this.funcString = funcString;
      this.args = Array.isArray(args) ? args : [args];
      this.logString = logString;
    }

    static POOL = {
      "setText": new Message("setText", "x => globalThis.text = x"),
      "prepend": new Message("prepend", "x => globalThis.text = x + globalThis.text"),
      "append": new Message("append", "x => globalThis.text += x"),
      "appendHistory": new Message("appendHistory", "x => history[history.length - 1].text += x"),
      "exit": new Message("exit", "() => state.toolbox.exit = true")
    };
    // Execute this message instance
    execute() {
      if (this.logString) {
          log(`Executing ${this.name}: ${this.logString}`);
      } else {
          log(`Executing ${this.name}`);
      }
      return this.runFuncString();
    }

    // Convert and run the function string with stored args
    runFuncString() {
      const safeFunc = eval(`(${this.funcString})`);
      if (typeof safeFunc !== 'function') {
          throw new Error(`Message "${this.name}": funcString must evaluate to a function`);
      }
      return safeFunc(...this.args);
    }

    // Create a copy with overridden arguments
    withArgs(newArgs) {
        return new Message(this.name, this.funcString, newArgs, this.logString);
    }

    // Create a copy with a custom log message
    withLogString(newLogString) {
        return new Message(this.name, this.funcString, this.args, newLogString);
    }

    // Static factory to create from pool template
    static fromPool(poolName, args, callback) {
      const template = this.POOL[poolName];

      if (args != null && !Array.isArray(args)) args = [args];
      if (callback) args = callback();

      if (!template) {
          throw new Error(`Message template "${poolName}" not found in pool`);
      };

      return new Message(
          template.name,
          template.funcString,
          args || [...template.args], // Spread to avoid mutation
          template.logString
      );
    }

    // Static: create and post in one step
    static postFromPool(poolName, phase, args, placeholders = {}) {
      const message = Message.fromPool(poolName, args);
      this.post(message, phase, placeholders);
      return message;
    }

    static post(message, phase, placeholders) {
      if (!(message instanceof Message)) throw new Error("Invalid Message");
      Object.keys(placeholders).forEach((k, i) => {
        message.args = message.args.map(a =>
          typeof a === "string" ? a.replaceAll(`\${${k}}`, () => placeholders[k]) : a);
      });
      const messages = this.getListByPhase(phase);
      messages.queue.push(message);
    }

    static get(phase) {
      const messages = this.getListByPhase(phase);
      if (messages.index < messages.queue.length) {
        const message = messages.queue[messages.index++];
        return new Message(message.name, message.funcString, message.args, message.logString);
      }
      // Reset message queue when exhausted
      if (messages.queue.length > 0) {
        state.toolbox[phase + "Messages"] = { queue: [], index: 0 };
      }
      return null;
    }

    static getListByPhase(phase) {
      const PHASE_MAP = {
        "input": state.toolbox.inputMessages,
        "context": state.toolbox.contextMessages,
        "output": state.toolbox.outputMessages
      };

      if (!Object.keys(PHASE_MAP).includes(phase)) throw new Error("Invalid Phase");

      if (!PHASE_MAP[phase]) {
        this.resetState();
        return this.getListByPhase(phase);
      }

      return PHASE_MAP[phase];
    }

    static executeByPhase(phase) {
      let message;
      while (message = this.get(phase)) {
        message.execute();
      }
    }

    static resetState() {
      state.toolbox.inputMessages = { queue: [], index: 0 };
      state.toolbox.contextMessages = { queue: [], index: 0 };
      state.toolbox.outputMessages = { queue: [], index: 0 };
    }
  }

  class Tool {
    constructor (name, sym, commands, defaultVisible, defaultOptions, defaultRequest, shortText, requestLine, messages, prompt, formatOutput, onContinue) {
      this.name = name;
      this.sym = sym;
      this.commands = commands;
      this.defaultVisible = defaultVisible;
      this.defaultOptions = defaultOptions;
      this.defaultRequest = defaultRequest;
      this.shortText = shortText;
      this.requestLine = requestLine;
      this.messages = messages;
      this.prompt = prompt;
      this.formatOutput = formatOutput;
      this.onContinue = onContinue;
    };

    static OUTPUT_SIZE = Settings.getValue("Tool", "Tool Output Size");

    static TOOLS = [
      new Tool(
            "Ideas",
            '🔱',
            ["ideas", "a"],
            false,
            [],
            `${PROTAGONIST}'s next action`,
            "Get four story progression options and pick with :1, :2, :3, or :4",
            "the type of options you want, e.g., :a a witty retort",
            [
              {
                message: Message.fromPool("prepend", Settings.getValue("Tool", "Reminder Text") ? "📝 Select one of the below options by entering :1, :2, :3, or :4\n" : ""),
                phase: "output"
              },
              {
                message: new Message("replaceDoubleLinebreaks", "() => globalThis.text = replaceDoubleLineBreaks(globalThis.text)"),
                phase: "output"
              }
            ],
            (o,r) => {
              const [perspective, tense] = getPerspectiveAndTense();
              return `# AI Instructions
## Role: Choose Your Own Adventure Choice Writer
## Reader Request: ${r}.
## Directive: Based on the story and prompt components, write four choices for the reader to choose between, representing different paths the story can take. Make the reader request central to the options presented. 
## Formatting: Fill in the template below. Each choice must be a single sentence. Write in ${tense}. Address ${PROTAGONIST} in ${perspective}. Address other characters by name (if known).
## Word Count: High-priority. Your output is limited to ${this.OUTPUT_SIZE} words. Choices are limited to ${Settings.getValue("Tool", "Ideas Choice Size")} words each. Complete the entire template within that ${this.OUTPUT_SIZE}-word limit.
## Template:
1. \${Choice 1}
2. \${Choice 2}
3. \${Choice 3}
4. \${Choice 4}`
            },
            STANDARD_OUTPUT_FORMATTING,
            null
        ),
        new Tool(
            "Ideas Choice",
            '🔱',
            TOOLBOX_IDEA_CHOICES,
            false,
            [],
            "",
            "",
            null,
            [   
              {
                message: new Message ("setIdeasChoice", "setIdeasChoice"),
                phase: "input"
              },
              {
                message: Message.fromPool("exit"),
                phase: "input"
              }
            ],
            (o,r) => ``,
            NO_OUTPUT_FORMATTING,
            null
        ),
        new Tool(
            "Snapshot",
            '📷',
            ["snapshot", "s"],
            Settings.getValue("Tool", "Snapshot Visible"),
            [],
            "the scene as a whole",
            "Get a detailed picture of what something looks like",
            "what you want a picture of, e.g., :s Jane's face",
            [],
            (o,r) => `# AI Instructions
## Role: Literary Snapshot Artist
## Directive: Based on the story and prompt components, write a ${this.OUTPUT_SIZE}-word visual description of ${r}. Write vivid, evocative prose. Start with the most pronounced and important details.
## Timing: Do not describe actions, movement, or ongoing events. Do not progress the story. Describe how ${r} looks right where the story leaves off.
## Perspective: Describe the scene from the most interesting or appealing angle, with a clear view of ${r}. You may assume any vantage and describe things that would normally be hidden from sight. Do not mention cameras, photos, or shots; you are writing a literary snapshot, not a taking a literal photo.
## Formatting: Write in third-person, present tense. Address all characters by name (if known). Write in a clear, neutral tone. Describe only what can be seen, but get specific and go into detail without losing your artistic flair.
## Word Count: High-priority. Your output is limited to ${this.OUTPUT_SIZE} words. Each Complete the entire template within that ${this.OUTPUT_SIZE}-word limit.
## Template:
\${Multi-line text block. One or more paragraphs visually describing ${r}.}`,
            STANDARD_OUTPUT_FORMATTING,
            null
        ),
        new Tool(
            "Mindview",
            '💭',
            ["mindview", "m"],
            Settings.getValue("Tool", "Mindview Visible"),
            [],
            PROTAGONIST,
            "Get a detailed view of what a character is thinking",
            "the character you want to see inside, e.g., :m Jane",
            [],
            (o,r) => `# AI Instructions
## Role: Inner World Diary
## Directive: Based on the story and prompt components, write a ${this.OUTPUT_SIZE}-word inner monologue for ${r} at the current moment.
## Timing: Do not describe actions, movement, or ongoing events. Do not progress the story. Write out the inner monologue for ${r} right where the story leaves off.
## Formatting: Always use first-person, present-tense. Write in the subject's voice. Address all other characters by name. Write out out the inner monologue for ${r} in the subject's voice, but without losing your artistic flair.
## Word Count: High-priority. Your output is limited to ${this.OUTPUT_SIZE} words. Complete the entire template within that ${this.OUTPUT_SIZE}-word limit.
## Template:
\${Multi-line text block. One or more paragraphs detailing the experiences of ${r} in the first-person.}`,
            STANDARD_OUTPUT_FORMATTING,
            null
        ),
        new Tool(
            "Map",
            '🗺️',
            ["map", "w"],
            true,
            [],
            `${PROTAGONIST}'s current location`,
            "Get a description of an area's layout and points of interest",
            "the location to map, e.g., :w Jane's house",
            [],
            (o,r) => `# AI Instructions
## Role: Textual Map Maker
## Directive: Based on the story and prompt components, write a ${this.OUTPUT_SIZE}-word map of ${r}, including the layout, the locations it connects to, its points of interest and notable people.
## Location: ${r}
## Formatting: Always use third-person, present-tense. Write in a neutral narrative tone. Address all characters by name (if known).
## Timing: Do not describe actions, movement, or ongoing events. Do not progress the story. You are only to map the location from the perspective of an objective, impartial and omniscient map maker.
## Scale: If you are mapping a region or world rather than a smaller location, only include points of interest appropriate to the scale of the location being described; only include things which are relevant to the entire region when mapping a region, and only include things relevant to the entire world when mapping a world.
## Restrictions: Only describe the selected location. Do not include things which are not within that location.
## Word Count: High-priority. Your output is limited to ${this.OUTPUT_SIZE} words. Complete the entire template within that ${this.OUTPUT_SIZE}-word limit.
## Template:
Connections: \${A comma-separated list of places this location connects to, or "None" if there are none.}
Points of Interest: \${A comma-separated list of important features and notable people at this location. Include just the names, without any descriptions or descriptive clauses. This can be "None" if there is nothing of interest here.}
Layout: \${What the area looks like from a bird's-eye view, and the positioning of all listed connections and points of interest.}`,
            STANDARD_OUTPUT_FORMATTING,
            null
        ),
        new Tool(
            "Fast Forward",
            '⏩',
            ["fastforward", "f"],
            true,
            ["v"],
            "the next scene",
            "Move the story forward quickly",
            "the destination, e.g., :f the next morning",
            [],
            (o,r) => {
              const [perspective, tense] = getPerspectiveAndTense();

              return `# AI Instructions
## Role: Scene Change Summarizer
## Directive: Move the narrative ahead to ${r}. Based on the story and prompt components, write a ${this.OUTPUT_SIZE}-word summary of the events that happen between the end of the current story and when the story resumes.
## Formatting: Write in ${tense}. Address ${PROTAGONIST} in ${perspective}. Address all other characters by name (if known). Give a quick, informative timeline of events.
## Word Count: High-priority. Your output is limited to ${this.OUTPUT_SIZE} words. Complete the entire template within that ${this.OUTPUT_SIZE}-word limit.
## Template:
${`Multi-line text block. One or more paragraphs summarizing events, starting where the current story leaves off, and ending with ${r}.`}`
            },
            STANDARD_OUTPUT_FORMATTING,
            null
        ),
        new Tool(
            "Protagonist",
            '👤',
            ["protagonist", "p"],
            true,
            [],
            (() => {
              const characters = storyCards.filter(c => {
                const lower = c.title.toLowerCase();
                return lower.includes(" - character") && !lower.includes("protagonist");
              })
              .map(c => deSymbol(c.title.split(" - ")[0].trim()));
              
              return characters.length > 0 
                ? characters[Math.floor(Math.random()*characters.length)]
                : `a random named character other than ${PROTAGONIST}`
            })(),
            "Change the character you play as",
            "the character to switch to, e.g., :p Jane",
            [],
            (o,r,selection) => {
              const [perspective, tense] = getPerspectiveAndTense();
              const name = selection?.name ?? r;
              const notice = selection?.notice ? `${selection.notice}\n` : "";
              const transition = selection?.changed
                ? `The story's protagonist is now ${name}. In the first sentence of the narrative, make the shift to ${name}'s perspective explicit through what they see, hear, or experience. Continue naturally from the last event in chronological order. `
                : "";
              const narrationOnly = notice ? "The switch notice is added by the script. Write the narrative only. " : "";
              return `\n---\n${notice}[${narrationOnly}${transition}Address ${name} in ${perspective}. Continue writing the story in ${tense}.]\n`;
            },
            STANDARD_OUTPUT_FORMATTING,
            setProtagonist
        ),
        new Tool(
            "Direct",
            '🎬',
            ["direct", "d"],
            true,
            [],
            "slow the pace of narration and pay attention to detail",
            "Give instructions on how the scene should progress",
            "the scene instructions, e.g., :d Jane perfects her chili recipe",
            [
              {
                message: Message.fromPool("setText", "[Scene instructions: ${request}.]\n"),
                phase: "input"
              },
              {
              message: Message.fromPool("exit"),
                phase: "input"
              },
              {
                message: new Message ("setDirect", "setDirect"),
                phase: "context"
              }
            ],
            (o,r) => ``,
            NO_OUTPUT_FORMATTING,
            null
        ),
        new Tool(
            "Card",
            '🎴',
            ["card", "c"],
            false,
            [],
            "the person, place, faction, object, or event most relevant to the scene",
            "Make a prompt card or story card",
            "the card topic, e.g., :card -s -t=character Jane",
            [
              {
                message: new Message ("finishCardOutput","finishCardOutput"),
                phase: "output"
              }
            ],
            (o,r) => {
              const isPrompt = !createsStoryCard(o);
              const type = getCardTypeOption(o);

              const parts = r.split(";");
              const card = parts[0].trim();
              const instructions = parts.slice(1)?.join(";")?.trim();
              const template = type && getCardTemplate(type);
              if (template) return getTemplatedCardPrompt(template, card, instructions);
              
              return `# AI Instructions
## Role: Encyclopedia Entry Writer
## Directive: Write an ${this.OUTPUT_SIZE}-word entry for the requested topic. The goal is to create lore. Don't just summarize information from the story: come up with something new, something real and believable that fits in with the established world.
## Requested Topic: ${card}. ${type ? `\n## Requested Card Type: ${type}. Keep the entry focused on this type.` : ""}${instructions ? `
## Instructions: ${instructions}.` :""}
## Formatting: Write in third-person, present tense, unless describing past events. Address all characters by name (if known). Write a detailed, creative lore entry for ${r}. Prioritize the most critical information first. Fill out the template fully. Use Key: Value pairs, e.g., "Appearance: ...". Never duplicate keys.
## Duplicate Ban: You are absolutely forbidden from writing an article for the subject or topic of an already-existing prompt or story component.
## Already-Existing Entries (BANNED TOPICS): ${storyCards.filter(c => !isCardTemplate(c) && !isSimpleCalendarCard(c)).map(c =>
  c.entry.includes("Name: ")
    ? c.entry.split("\n").find(l=>l.includes("Name: ")).split("Name: ")[1]
    : deSymbol(c.title)
).join(", ")}${isPrompt ? `
## Card Types: ${type || state.toolbox.cardTypes.join(", ")}`:``}
## Word Count: High-priority. Your output is limited to ${this.OUTPUT_SIZE} words. Complete the entire template within that ${this.OUTPUT_SIZE}-word limit.
## Template:
Title: \${A title for the article. If the topic is a person, place, or named object, the title should simply be their name. Otherwise keep it to a short phrase that relates the topic.}
${isPrompt ? `Category: \${Must be exactly one of the following: Character, World, or Story}
Type: \${Must be exactly one of the card types listed above.}` : type ? `Category: ${type}` : `Category: \${One of the following is preferred: Character, Class, Race, Location, Faction. If your topic does not fall into one of the listed categories, you may create your own. Keep it to a single word.}`}
\${Key}: \${Value. Single-line text block.}
\${Key}: \${Value. Single-line text block.}
\${Key}: \${Value. Single-line text block.}`
            },
            STANDARD_OUTPUT_FORMATTING,
            cardContinue
        ),
        new Tool(
            "Update",
            '🔄',
            ["update", "u"],
            false,
            [],
            "random",
            "Update a prompt card or story card",
            "the name of the card to update, e.g., :u Jane's Chili Recipe",
            [
              {
                message: new Message ("finishUpdateOutput", "finishUpdateOutput"),
                phase: "output"
              }
            ],
            (o,r) => {
              const parts = r.split(";")
              const card = nearestCardMatch(parts[0].trim(), c => !isCardTemplate(c) && !["settings", "schedule"].includes(c.type.toLowerCase()));
              const request = parts.slice(1).join(";").trim();
              state.toolbox.updateCardId = card?.id ?? null;
              if (!card) return state.toolbox.abortOutput;
              hideCard(card);

              const isPrompt = isPromptCard(card);
              const entry = isPrompt ? card.entry : card.entry.replace(/^\{\s*\n?/, "");

              return `# AI Instructions
## Role: Lore Entry Updater
## Directive: Based on the story and the entry below, update the entry to accurately reflect current story details. Only update fields that should be changed, based on new information from the story.
## Formatting: Match the format and style of the original entry provided while updating its contents. Only output fields that have significant changes. Any fields that should remain the same can be skipped. The update should read as close to the original as possible, except with updated information. Remove old details that are no longer story-accurate, and add new details provided by the story. However, all entries have a strict ${this.OUTPUT_SIZE}-word limit. To enter new, more relevant information, other information may need to be removed. Prioritize removing the least relevant or most outdated information.
## Process: Go through each field of the original entry below. If the information of that field is no longer current with the story, create an updated version of that field in your output. If the information is still accurate, do not output that field. Move to the next field. Do not waste a limited word count repeating information that does not need to be updated.${request ? `
## Requested Alterations: ${request}
## The requested alterations should be worked naturally into the updates made to the entry.`:""}
## Word Count: Your output is strictly limited to ${this.OUTPUT_SIZE} words and you must complete the update in its entirety within that ${this.OUTPUT_SIZE}-word limit. This instruction is of highest priority. 
## Entry Title: ${deSymbol(card.title)}
## Original Entry:
${trimEntry(entry)[0]}

## Output the updated entry below:\n`
            },
            STANDARD_OUTPUT_FORMATTING,
            updateContinue
        ),
        new Tool(
            "Motive",
            '🎭',
            ["motive", "v"],
            true,
            [],
            "randomly select one of the characters participating in this scene",
            "Record a character's motivations",
            "a character name, e.g., :v Jane",
            [ 
              {
                message: new Message ("hideAddendumsOn", "() => state.toolbox.hideAddendums = true"),
                phase: "context"
              },
              {
                message: new Message ("hideAddendumsOff", "() => state.toolbox.hideAddendums = false"),
                phase: "output"
              },             
              {
                message: new Message ("decorateMotive", "decorateMotive"),
                phase: "output"
              }
            ],
            (o,r) => {
              const motiveSize = Settings.getValue('Tool', 'Motive Size');
              const parts = r.split(";");
              const name = parts[0].trim();
              const card = nearestCardMatch(name, ownerlessCharacterFilter, mindSort, false) 
                || nearestCardMatch(name, ownerlessFilter, mindSort, false);
              const [cardName] = partsFromTitle(deSymbol(card?.title));
              const request = parts.slice(1).join(";").trim() || name;
              return `\n# Motive Creation Instructions
## Write a short motive blurb for ${cardName || name} where they express what they want to get out of the current scene.
## Motives help give depth to the character, and must be realistic and true to the character above all else.
## Motives are one line, at most ${motiveSize} words.
## Write in the subject's voice, in first-person. Conversational speech.
## Motives must be candid, and they can be crude, selfish, or bigoted.
## Motives must start with the name of the character, followed by a colon, then the motive blurb.
## The motive blurb should include terms such as "I want," "I need," "I wonder," "I can't," or "I don't."
## Afterwards, continue writing the story, picking up exactly where it left off.
## Reflection Subject: ${cardName || name}${!cardName?.toLowerCase().includes(request.toLowerCase()) ? `
## Motive Request: ${request}
## The motive request should be worked naturally into the motive blurb.` :""}
## Template:
\${${cardName || name}'s name. Just the name.}: \${Motive blurb. At most ${motiveSize} words.}
\${Story continuation. Continue the story exactly as it left off, in the same perspective and tense as the rest of the story.}`
            },
            NO_OUTPUT_FORMATTING,
            motiveContinue
        ),
        new Tool(
            "Reflect",
            '💡',
            ["reflect", "x"],
            true,
            [],
            "randomly select one of the characters participating in this scene",
            "Record a snippet of a character's thoughts",
            "a character name, e.g., :x Jane",
            [
              {
                message: new Message ("hideAddendumsOn", "() => state.toolbox.hideAddendums = true"),
                phase: "context"
              },
              {
                message: new Message ("hideAddendumsOff", "() => state.toolbox.hideAddendums = false"),
                phase: "output"
              },
              {
                message: new Message ("decorateReflect", "decorateReflect"),
                phase: "output"
              }
            ],
            (o,r) => {
              const reflectSize = Settings.getValue('Tool', 'Reflect Size');
              const parts = r.split(";");
              const name = parts[0].trim();
              const card = nearestCardMatch(name, ownerlessCharacterFilter, mindSort, false)
                || nearestCardMatch(name, ownerlessFilter, mindSort, false);
              const [cardName] = partsFromTitle(card?.title);
              const request = parts.slice(1).join(";").trim() || name;
              return `\n# Reflection Instructions
## Write a short reflection for ${cardName || name} where they express their inner state: a prevailing thought, a powerful sensation, or an idle consideration.
## Reflections help give depth to the character, and must be realistic and true to the character above all else.
## Reflections are one line, at most ${reflectSize} words.
## Write in the subject's voice, in first-person. Conversational speech.
## Reflections must be candid, and they can be crude, selfish, or bigoted.
## Reflections must start with the name of the character, followed by a colon, then the reflection blurb.
## Afterwards, continue writing the story, picking up exactly where it left off.
## Reflection Subject: ${cardName || name}${!cardName?.toLowerCase().includes(request.toLowerCase()) ? `
## Reflection Request: ${request}
## The reflection request should be worked naturally into the reflection blurb.` :""}
## Template:
\${${cardName || name}'s name. Just the name.}: \${Reflection blurb. At most ${reflectSize} words.}
\${Story continuation. Continue the story exactly as it left off, in the same perspective and tense as the rest of the story.}`
            },
            NO_OUTPUT_FORMATTING,
            reflectContinue
        ),
         new Tool(
            "Relationships",
            TOOLBOX_LOCAL_TOOLS.Relationships.symbol,
            TOOLBOX_LOCAL_TOOLS.Relationships.commands,
            false,
            [],
            "",
            "See how story cards and prompt cards connect",
            null,
            [          
              {
                message: Message.fromPool("setText", state.toolbox.abortOutput),
                phase: "context"
              },   
              {
                message: Message.fromPool("exit"),
                phase: "context"
              },
              {
                message: new Message ("setRelationships", "setRelationships"),
                phase: "output"
              },
              {
                message: Message.fromPool("exit"),
                phase: "output"
              }
            ],
            (o,r) => "",
            NO_OUTPUT_FORMATTING
        ),
 new Tool(
            "Speed",
            '⚡',
            ["speed", "z"],
            false,
            [],
            `${Settings.getValue("Tool", "Story Speed Instructions") 
              ? findNearestFloat(state.toolbox.speeds, parseFloat(Settings.getValue("Tool", "Speed Multiplier"))) + 1 >= state.toolbox.speeds.length 
                ? state.toolbox.speeds[0]
                : state.toolbox.speeds[findNearestFloat(state.toolbox.speeds, parseFloat(Settings.getValue("Tool", "Speed Multiplier"))) + 1]
              : "2"}`,
            "Change the pace of the story (0.1x, 0.25x, 0.5x, 1x, 2x, 4x, 10x)",
            "the story speed multiplier, e.g., :z 0.25",
            [          
              {
                message: new Message ("setSpeed", "setSpeed"),
                phase: "context"
              },
              {
                message: new Message ("modifySpeedOutput", "modifySpeedOutput"),
                phase: "output"
              }
            ],
            (o,r) => "",
            NO_OUTPUT_FORMATTING
        ),
        new Tool(
            "Help",
            TOOLBOX_LOCAL_TOOLS.Help.symbol,
            TOOLBOX_LOCAL_TOOLS.Help.commands,
            false,
            [],
            "",
            "View a basic guide to Toolbox",
            null,
            [          
              {
                message: Message.fromPool("setText", state.toolbox.abortOutput),
                phase: "context"
              },   
              {
                message: Message.fromPool("exit"),
                phase: "context"
              },
              {
                message: new Message ("setHelp", "setHelp", "${options}"),
                phase: "output"
              },
              {
                message: Message.fromPool("exit"),
                phase: "output"
              }
            ],
            (o,r) => "",
            NO_OUTPUT_FORMATTING
        ),
        new Tool(
            "List",
            TOOLBOX_LOCAL_TOOLS.List.symbol,
            TOOLBOX_LOCAL_TOOLS.List.commands,
            false,
            [],
            "",
            "View a list of Toolbox tools",
            null,
            [          
              {
                message: Message.fromPool("setText", state.toolbox.abortOutput),
                phase: "context"
              },   
              {
                message: Message.fromPool("exit"),
                phase: "context"
              },
              {
                message: new Message ("setList", "setList", "${options}"),
                phase: "output"
              },
              {
                message: Message.fromPool("exit"),
                phase: "output"
              }
            ],
            (o,r) => "",
            NO_OUTPUT_FORMATTING
        )
    ];

    static TOOL_SYM_MAP = this.TOOLS.reduce((agg, t) => {
      agg[t.name.toLowerCase()] = t.sym;
      return agg;
    }, {});

    static list() {
      const tools = this.TOOLS.filter(t => t.shortText && (!localTool || Object.hasOwn(TOOLBOX_LOCAL_TOOLS, t.name)));
      const note = localTool
        ? "Available with Optimized Context enabled. Use :1–:4 to select an existing Ideas option. See :help for Simple Calendar commands."
        : 'Note: You can optionally include a request after most tool commands, e.g., ":mindview Jane". You can type anything as a request, though some tools require the name of a story card or character.';
      return `🧰 Toolbox Modified Tools 🧰
${note}

${tools.map(t => `${t.sym} ${t.name} - :${t.commands[0]} or :${t.commands[1]} - ${t.shortText}${t.requestLine ?`\n    Request: ${t.requestLine}` :""}`).join("\n")}
📝 Summary Repair - :summary repair - Check and repair saved summary boundaries.`
    }

    static get(name) {
      // Read existing v3.34 history and schedule cards after upgrading.
      if (name?.toLowerCase() === "cyoa") name = "Ideas";
      if (name?.toLowerCase() === "cyoa choice") name = "Ideas Choice";
      return this.TOOLS.find(t => t.name.toLowerCase() === name?.toLowerCase());
    }

    static getSym(name){
      return this.TOOL_SYM_MAP[name.toLowerCase()];
    }

    postMessages(placeholders = {}){
      this.messages.forEach(m => Message.post(m.message, m.phase, placeholders));
    }

    getVisibleLine() {
      return `${state.toolbox.visibilitySym} Visible to AI? (Y/N): ${this.defaultVisible ? "Y" : "N"}`;
    }
  }
  
  class Command {
    constructor (tool, options, request, input, timer, skipMerge) {
      this.tool = tool;
      this.options = options;
      this.request = request;
      this.input = input;
      this.timer = timer;

      if(!skipMerge) {
        this.mergeTool();
      };
    }

    static fromEntryLine(line){
      line = line.replace(/^\s*>\s*/, "");
      
      const tool = Tool.get(line.split("Tool:")[1]?.split(' - ')[0]?.trim());
      
      if (!tool) return null;
      
      const [settings, requestText] = line.split(/ - Request: (.*)/s);
      const options = Command.readOptions(settings.split("Options:")[1]?.trim() || "");
      const request = unPunc(requestText?.trim()) || "";
      let rate = parseInt(line.split("Rate:")[1]?.trim());
      let timer = parseInt(line.split("Timer:")[1]?.trim());

      if (isActuallyNaN(rate)) rate = 20;

      if (isActuallyNaN(timer)) timer = rate;
      
      return new Command(tool, options, request, null, timer);
    }

    static getScheduled(resetTimer) {
      const partialCommands = ["Motive", "Reflect", "Speed"];
      const card = getCard("Tool Schedule", "Schedule");
      if (!card) return null;

      const lines = card.entry.split("\n");
      let idx;
      let selected;
      let update;
      for (let i = 0; i < lines.length; i++) {
        let command = this.fromEntryLine(lines[i]); 
        if (command && command.tool && command.timer === 0) {
          if (history.at(-1)?.type === "continue" || partialCommands.includes(command.tool.name)) {
            idx = i;
            selected = command;
            if (resetTimer) {
              update = true;
              lines[i] = lines[i].replace(/Timer:\s*-?\d+/i, "Timer: " + "-1");
            };
            break;
          }
        };
      };
      if (idx >= 0) {
        card.entry = lines.join("\n");
        if (phase === "output" || update) updateSchedule();
      };
      
      return selected;
    }

    static fromInput(input){
      if (typeof input !== "string") throw new Error("Command Parser expected a string and got a " + typeof input);
      const match = matchToolboxInput(input);
      if (!match) return null;
      input = match.input;

      const tool = Tool.TOOLS.find(t => t.commands.includes(match[1].toLowerCase()));
      const tail = input.slice(match[0].length).trim();
      const optionText = tail.match(/^(?:-(?:t=(?:"[^"]+"|'[^']+'|[^\s]+)|[a-z0-9]+)(?=\s|$)\s*)+/i)?.[0] || "";
      const options = Command.readOptions(optionText);
      const request = unPunc(tail.slice(optionText.length).replace(/\s*\n\s*/g, " ").trim());
      return new Command(tool || Tool.get("List"), options, request, input);
    }

    static readOptions(text) {
      return (text.match(/-?t=(?:"[^"]+"|'[^']+'|\S+)|-?\S+/gi) || []).map(option =>
        option.replace(/^-/, "").replace(/^t=(?:"(.*)"|'(.*)')$/i, (_, a, b) => "t=" + (a ?? b)).toLowerCase());
    }

    static fromHistory(offset = 0) {
      const index = history.length - 1 - offset;
      const latest = history[index];
      if (!latest || latest.type === "continue") return null;
      const line = latest.text.trim();
      const actionIndex = totalActionCount() - 1 - offset;
      const previous = history[index - 1];
      const anchor = previous && actionSignature(previous);
      if (latest.type === "start") {
        const records = state.toolbox.commandHistory;
        const saved = [actionIndex, actionIndex + 1, actionIndex - 1].some(key => {
          const record = records?.[key];
          return record?.fromEmptyHistory && (record.heading === line.slice(0, 160)
            || (record.tool === "Direct" && line.startsWith("[Scene instructions:")));
        });
        if (!saved) return null;
      }
      const optionsFor = tool => {
        const records = state.toolbox.commandHistory;
        const saved = records?.[actionIndex];
        if (saved?.tool === tool.name && (!anchor || saved.anchor === anchor || saved.heading === line.slice(0, 160))) {
          return saved.options;
        }
        // The hook can receive an in-progress action before or after it is counted.
        for (const adjacent of [actionIndex + 1, actionIndex - 1]) {
          const candidate = records?.[adjacent];
          if (candidate?.tool === tool.name && (anchor ? candidate.anchor === anchor : candidate.heading === line.slice(0, 160))) {
            return candidate.options;
          }
        }
        return [];
      };
      const scene = line.match(/^\[Scene instructions:\s*(.*?)\]$/s);
      if (scene) {
        const tool = Tool.get("Direct");
        return new Command(tool, optionsFor(tool), unPunc(scene[1].trim()), null, null, true);
      }

      const legacy = line.match(/^\S+ Tool: (.*?)(?: - Options: (.*?))?(?: - Request: ([\s\S]*))?$/);
      const oldTool = legacy && Tool.get(legacy[1]);
      if (oldTool) {
        const options = Command.readOptions(legacy[2] || "");
        if (oldTool.name === "Card" && options.includes("p") && Settings.getValue("Tool", "Prompt Cards")) {
          options[options.indexOf("p")] = "s";
        }
        return new Command(oldTool, options, unPunc(legacy[3] || oldTool.defaultRequest), null, null, true);
      }

      for (const tool of Tool.TOOLS) {
        const heading = `${tool.sym} ${tool.name}`;
        if (line === heading) return new Command(tool, optionsFor(tool), tool.defaultRequest, null, null, true);
        if (!line.startsWith(heading + ": ")) continue;
        const prefix = REQUEST_PREFIXES[tool.name] || "";
        const body = line.slice(heading.length + 2);
        const request = prefix && body.startsWith(prefix) ? body.slice(prefix.length) : body;
        return new Command(tool, optionsFor(tool), request, null, null, true);
      }
      return null;
    }

    static getActive(resetTimer){
      let command = Command.fromHistory();
      if (!command) command = Command.getScheduled(resetTimer);
      return command;
    }

    schedule() {
      if (!this.scheduleOption || ["List", "Help", "Ideas Choice"].includes(this.tool.name)) return false;
      let card = getCard("Tool Schedule", "Schedule");
      if (!card) card = newCard(
        "📅 Tool Schedule",
        "Schedule",
        "Scheduled Commands - Sorted by Upcoming",
        `> These commands have been scheduled for automatic activation with the -s option
> Scheduled commands activate on the next available Continue action once their timer hits 0
> Commands can be added, altered, or removed in this card`
      )
      card.entry += "\n" + this.toEntryLine();
      return true;
    }

    toEntryLine() {
      if (this.tool.name === "List" || this.tool.name === "Help") return "";
      
      const rate = parseInt(this.scheduleOption.slice(1), 10) || 10;
      const options = this.options.filter(o => !this.isScheduleOption(o)).map(o =>
        o.startsWith("t=") && /\s/.test(o) ? `t="${o.slice(2)}"` : o);
      return `> Tool: ${this.tool.name} - Timer: ${rate} - Rate: ${rate} - Start: ${continueCount()}${options.length ? ` - Options: ${options.join(" ")}` : ""} - Request: ${this.request}`;
    }

    isScheduleOption(option) {
      return /^s[1-9]\d*$/.test(option) || (option === "s" && this.tool.name !== "Card");
    }

    get scheduleOption() {
      return this.options.find(o => this.isScheduleOption(o));
    }

    getVisibleLine(){
      return this.tool.getVisibleLine();
    }

    toString(){
      const prefix = REQUEST_PREFIXES[this.tool.name] || "";
      return `${this.tool.sym} ${this.tool.name}${this.request ? `: ${prefix}${this.request}` : ""}`;
    }

    prompt(selection){
      return this.tool?.prompt(this.options, this.request, selection);
    }

    formatOutput(text, command){
      return this.tool?.formatOutput(text, command);
    }

    mergeTool(){
      if (!this.tool) return;

      if (!this.request) this.request = unPunc(this.tool.defaultRequest);
      this.tool.defaultOptions.forEach(o => {
        if (o.startsWith("v")) {
          let idx = this.options.findIndex(p => p.startsWith("v"));
          if (idx >= 0){
            this.options.splice(idx, 1);
          } else {
            this.options.push(o);
          };
        } else {
          let idx = this.options.findIndex(p => p.startsWith(o[0]));
          if (idx < 0) this.options.push(o);     
        };
      });
    }
  }

  if (localTool) {
    ({ Help: setHelp, List: setList, Relationships: setRelationships, "Summary Repair": repairSummaryBoundaries })[localTool]();
    return globalThis.text;
  }

  migrateCardTemplates();
  if (upgrading || !state.toolbox.templatesInstalled) {
    installCardTemplates();
    state.toolbox.templatesInstalled = true;
  }
  state.toolbox.version = VERSION;

  if (resuming) {
    // An Input hook can run in normal mode before Context first sees the switch.
    Message.resetState();
    resetCompression();
    state.toolbox.inputOccurred = false;
    state.toolbox.postedInInput = false;
    state.toolbox.exit = false;
  }
  
  switch(phase){
    case "input":
      assembleInput();
      break;

    case "context":
      assembleContext();
      break;
    
    case "output":
      assembleOutput();
      break;
    
    default:
      throw new Error("Invalid Phase");
    
  }
  return globalThis.text;

  // Core Logic
  function initializeToolbox(applyDynamicOpening = true){
    initializeState();
    parsePlaceholderCards();
    Settings.initialize();

    // Replace proxy placeholders from Generate with real ones.
    if (storyCards) {
      storyCards.forEach(c => {
        c.title = c.title.replaceAll("!{", "${");
        if (!isCardTemplate(c)) c.entry = c.entry.replaceAll("!{", "${");
      });
    }

    // Resolve titles before matching the initial Prompt Load Order.
    if (state.placeholders) {
      storyCards.forEach(card => { card.title = resolveTitlePlaceholders(card.title); });
    }

    if(history.length === 0) {
      if (applyDynamicOpening && Settings.getValue("Hidden", "Dynamic Opening")) {
        globalThis.text = getDynamicOpening();
      };
    } else {
      state.message = "🧰 Toolbox Modified Initialized 🧰";
    }

    if (!getCard("Prompt Load Order", "Settings")) newPromptSequenceCard();
    if (history.length === 0) delete state.placeholders;
  }

  function resolveTitlePlaceholders(title) {
    for (const { question, answer } of state.placeholders ?? []) {
      title = title.replaceAll(`\${${question}}`, () => answer);
    }
    return title;
  }

  function initializeState(){
    state.toolbox.schedule = [];
    state.toolbox.hiddenCards = [];
    state.toolbox.motiveLog = {};
    state.toolbox.reflectLog = {};
    state.toolbox.initialized = true;
  }

  function parseResponseLengthPlaceholder() {
    const responseLength = parseInt(state.placeholders?.find(p => deSymbol(p.question)?.startsWith("Response Length"))?.answer?.replaceAll("\n", " ").trim());

    if (!isActuallyNaN(responseLength)) {
      const outputSize = Math.round((responseLength*0.75)/5)*5;
      const toolMulti = (x) => Math.round((x*(responseLength/200))/5)*5;
      state.toolbox.defaultSettings.Tool["Tool Output Size"] = outputSize;
      state.toolbox.defaultSettings.Tool["Ideas Choice Size"] = toolMulti(state.toolbox.defaultSettings.Tool["Ideas Choice Size"]);
    }
  }
  
  function parseSmartContextPlaceholder() {
    const response = unPunc(state.placeholders?.find(p => deSymbol(p.question)?.startsWith("Smart Context"))?.answer?.replaceAll("\n", " ").replaceAll('"', "").toLowerCase())?.trim();

    if (state.toolbox.truthyWords.includes(response)) {
      state.toolbox.defaultSettings.Context["AI Card Management"] = true;
      state.toolbox.defaultSettings.Context["Improved Story Summarization"] = true;
    }
  }

  function assembleInput(){
    state.toolbox.inputOccurred = true;

    Message.resetState();

    if (!state.toolbox.initialized) {
      const firstCommand = history.length === 0 && (calendarAction || Command.fromInput(globalThis.text));
      initializeToolbox(!firstCommand);
      if (!history.length && !firstCommand) {
        updateQuestSchedule();
        return;
      }
    }
    updateQuestSchedule();
  
    clearTempData(null, true);
    const records = state.toolbox.commandHistory ??= {};
    const index = totalActionCount();
    for (const key of Object.keys(records)) {
      if (+key >= index) delete records[key];
    }
    if (calendarAction) return;
    const command = Command.fromInput(globalThis.text);
    if (!command) {
      // This gives bracketed commands consistent formatting, i.e., no carats preceeding them which may confuse the editor's note for an action attempt. 
      globalThis.text = globalThis.text.replace(/^\n> \[/, "\n[").replace(/\]\.\n$/, "]\n");
      return;
    }
    // Retain the options used by Retry outside the visible history heading.
    if (command.options.length || !history.length) {
      records[index] = {
        tool: command.tool.name,
        options: command.options,
        heading: command.toString().slice(0, 160),
        anchor: history.length ? actionSignature(history.at(-1)) : "",
        fromEmptyHistory: history.length === 0
      };
    }
    if (command.tool.messages.length > 0){
      command.tool.postMessages({request: command.request, options: command.options.join(",")});
      state.toolbox.postedInInput = true;
    };
    if (command.schedule()) {
      Message.postFromPool("prepend", "output", "📅 Command Scheduled - check Tool Schedule story card\n\n")
    };
    Message.executeByPhase("input");
    if (state.toolbox.exit) {
      state.toolbox.exit = false;
      return;
    };
    globalThis.text = `${getBuffer()}${command.toString()}\n\n`;
  }

  function assembleContext() {
    if (!state.toolbox.inputOccurred) Message.resetState();
    if (!state.toolbox.initialized) {
      initializeToolbox();
    };

    resetCompression();
    state.toolbox.maxChars = info.maxChars;
    state.toolbox.hideAddendums = false;
    removeFaded("motive");
    removeFaded("reflect");
    
    updateSchedule();
    
    updatePromptSequenceCard();
    updateQuestSchedule();

    const command = calendarAction ? null : Command.getActive();

    if (!state.toolbox.postedInInput) {
      command?.tool?.postMessages({request: command.request, options: command.options.join(",")});
    };
    state.toolbox.postedInInput = false;

    const latest = latestContinue();

    for (const tool of Tool.TOOLS) {
      const hasMarker = latest?.text.split("\n").some(line => line.trim().startsWith(tool.sym));
      if (tool.onContinue && (tool.name === "Protagonist" ? getNewProtagonist(latest) : hasMarker)) {
        tool.onContinue();
        break;
      }
    }

    clearTempData(command?.tool.name);

    if (!calendarAction) Message.executeByPhase("context");

    if (state.toolbox.exit) {
      state.toolbox.exit = false;
      return;
    };

    const freshScene = calendarAction?.kind === "skip" && calendarAction.skipStyle === "duration";
    let [cards, nonCards] = getNormalStoryCards(Settings.getValue("Context", "Advanced Personification"), freshScene);

    const compressionEnabled = Settings.getValue("Context", "Improved Story Summarization");
    const positions = compressionEnabled ? [] : null;
    const lines = freshScene ? [] : getFilteredLinesFromHistory(!compressionEnabled, positions);
    const selection = command?.tool.name === "Protagonist" ? selectProtagonist(command.request) : null;
    const narrates = (!command || ["Direct", "Speed", "Protagonist"].includes(command.tool.name))
      && (!calendarAction || calendarAction.kind === "skip");
    const protagonistName = selection ? selection.cardName : getProtagonist(null);
    const perspectiveRule = narrates && protagonistName ? `The story is told from ${protagonistName}'s perspective.` : "";
    const prompt = command?.prompt(selection);
    const summaries = getSummaryCards();
    const evidence = compressionEnabled && !freshScene ? summaryHistory(lines, positions) : null;
    const summaryAudit = evidence ? auditSummaryRanges(summaries, evidence) : null;
    if (summaryAudit) warnSummaryBoundaries(summaryAudit.issues);
    const firstUncompressed = summaryAudit && !summaryAudit.issues.length ? summaryAudit.endingIndex + 1 : 0;
    const breakPoint = Math.max(firstUncompressed, getBreakPoint(lines, lines.length));
    const imperativeIndex = Math.max(breakPoint, getParagraphIndex(lines, -2));
      
    let floatingPrompt;
    if (Settings.getValue("Context", "Prompt Cards")) {
      if (storyCards.some(c => isPromptCard(c))) {
        const promptSequence = getPromptSequence();
        if (!isPromptCardsInSequence(promptSequence))
          sequencePromptCards(promptSequence);
        floatingPrompt = assembleFloatingPrompt(promptSequence);
      };
    }

    if (state.toolbox.hideAddendums) {
      cards = cards.join("\n").split("\n").filter(l => !(l.includes("Motive:") || l.includes('Motive":') || l.includes("Thoughts:") || l.includes('Thoughts":')));
      floatingPrompt = floatingPrompt?.split("\n").filter(l => !(l.includes("Motive:") || l.includes('Motive":') || l.includes("Thoughts:") || l.includes('Thoughts":'))).join("\n");
    }

    const finalLines = [];
    const boundaryMarkers = Settings.getValue("Context", "Boundary Markers");
    const instructionsAbove = Settings.getValue("Context", "Instructions Behind Prompt Cards");


    if (boundaryMarkers) finalLines.push("[story begins here]");

    const olderStoryStart = finalLines.length;
    finalLines.push(...lines.slice(firstUncompressed, breakPoint));

    finalLines.push("");

    if(boundaryMarkers && (cards.length > 0 || nonCards)) {
      finalLines.push("[background information begins here]");
    };

    if (cards.length > 0 && !state.toolbox.hideCards) finalLines.push(...cards);
    if (nonCards) finalLines.push(nonCards);

    if (floatingPrompt && !instructionsAbove && !state.toolbox.hideCards) {
      if (boundaryMarkers) finalLines.push("[lore entries begin here]");
      finalLines.push(floatingPrompt);
      finalLines.push("");
    };

    const coreStart = finalLines.length;
    const coreMarker = "[core instructions begin here]";
    if (boundaryMarkers) finalLines.push(coreMarker);
    if (!prompt && Settings.getValue("Context", "Default Instructions")) {
        finalLines.push(defaultInstructions());
    } else {
        finalLines.push(state.toolbox.minimalInstructions);
    };

    if (floatingPrompt && instructionsAbove && !state.toolbox.hideCards) {
      if (boundaryMarkers) finalLines.push("[lore entries begin here]");
      finalLines.push(floatingPrompt);
      finalLines.push("");
    };

    if (boundaryMarkers) finalLines.push("[additional instructions begin here]");

    if (Settings.getValue("Context", "Basic Personification")) {
        finalLines.push(basicPersonification());
        finalLines.push("");
    };

    if (!prompt && Settings.getValue("Context", "Echo Ban")) {
        finalLines.push(state.toolbox.echoBan);
    };
    finalLines.push("");

    let recentStart = finalLines.length;
    if (boundaryMarkers) finalLines.push("[recent story begins here]");
    
    finalLines.push(...lines.slice(breakPoint, imperativeIndex));

    if (state.memory?.authorsNote) finalLines.push(state.memory.authorsNote);

    if (Settings.getValue("Context", "Imperative")) finalLines.push(state.toolbox.imperative);

    if (Settings.getValue("Context", "AI Card Management")
      && command?.tool.name !== "Card"
      && command?.tool.name !== "Update"
    ) finalLines.push(getDynamicPromptLoadingInstructions());

    finalLines.push(...lines.slice(imperativeIndex));

    if (boundaryMarkers && (
        prompt
        || Settings.getValue("Tool", "Story Speed Instructions")
      )
    ) finalLines.push("[instructions for next output begin here]")

    if (prompt) {
      finalLines.push("");
      finalLines.push(prompt);
      finalLines.push("");
    } else if (Settings.getValue("Tool", "Story Speed Instructions")) {
      finalLines.push(`\n# Narration Instructions\n## The following instructions are high-priority.\n## Ignore the pacing of the story up to this point.\n${state.toolbox.speedText[findNearestFloat(state.toolbox.speeds, parseFloat(Settings.getValue("Tool", "Speed Multiplier")))]}\n## Continue the story, starting exactly where it left off`);
    }

    if (calendarContext) finalLines.push("", calendarContext);
    const maxChars = state.toolbox.maxChars;
    // v3.34 measures the narrative context before inserting saved summaries.
    const margin = maxChars - finalLines.reduce((size, line) => size + line.length + 1, 0);
    state.toolbox.hideCards = false;

    let compressionPrompt;
    if (summaryAudit && !summaryAudit.issues.length && margin <= 0 && !command && !calendarAction && history.at(-1)?.type === "continue") {
      const minCompressionSize = getCompressionSize() * 0.66;
      const compressible = lines.slice(firstUncompressed, breakPoint);
      let size = compressible.reduce((sum, line) => sum + line.length, 0);
      if (size > minCompressionSize) {
        compressionPrompt = getCompressionPrompt(firstUncompressed, compressible, evidence, summaryAudit, summaries);
      } else {
        const uncompressed = summaries.filter(card => !isCompressedSummary(card));
        if (Settings.getValue("Context", "Summary Summarization")
            && formatSummary(uncompressed, true).length >= getSecondOrderCompressionSize() * 0.5) {
          compressionPrompt = getSecondOrderCompressionPrompt(summaries);
        } else {
          const keep = Math.ceil(Settings.getValue("Context", "Prompt Depth") / 2);
          for (let point = breakPoint; size < minCompressionSize && point < lines.length - keep; point++) {
            compressible.push(lines[point]);
            size += lines[point].length;
          }
          if (size > minCompressionSize || continueCount() - 5 >= (state.toolbox.lastForcedCompression ?? -5)) {
            compressionPrompt = getCompressionPrompt(firstUncompressed, compressible, evidence, summaryAudit, summaries);
            if (compressionPrompt) state.toolbox.lastForcedCompression = continueCount();
          }
        }
      }
    }

    if (compressionPrompt) {
      globalThis.text = compressionPrompt;
    } else {
      const perspectiveIndex = coreStart + (boundaryMarkers ? 1 : 0);
      if (perspectiveRule) {
        finalLines.splice(perspectiveIndex, 0, perspectiveRule);
        recentStart++;
      }
      const context = joinContextLines(finalLines);
      const summary = formatSummary(summaries);
      const summaryPrefix = boundaryMarkers ? "[story summary begins here]\n\n" : "";
      const summarySection = summary ? summaryPrefix + summary + "\n\n" : "";

      let rendered = summarySection + context;
      if (summarySection && compressionEnabled) {
        // In v3.34 the summary sits before the newest whole context lines with a 200-character reserve.
        let remaining = maxChars - summarySection.length - 200;
        let start = finalLines.length;
        while (start > 0 && remaining >= finalLines[start - 1].length) {
          remaining -= finalLines[--start].length;
        }
        const keepsUncompressedStory = start <= olderStoryStart || breakPoint === firstUncompressed;
        if (start > 0 && start < finalLines.length && start <= recentStart && keepsUncompressedStory
            && (!perspectiveRule || start <= coreStart)) {
          const storyMarker = boundaryMarkers ? "[story begins here]\n" : "";
          rendered = summarySection + storyMarker + joinContextLines(finalLines.slice(start));
        }
      }
      if (rendered.length > maxChars) {
        const recentSize = joinContextLines(finalLines.slice(recentStart)).length;
        const protectedSize = compressionEnabled && context.length <= maxChars ? context.length : recentSize;
        const budget = Math.max(0, maxChars - protectedSize - summaryPrefix.length - 2);
        const fittingSummary = getSummaryTail(summaries, budget);
        let prefix = fittingSummary ? summaryPrefix + fittingSummary + "\n\n" : "";
        const storyBudget = Math.max(0, maxChars - prefix.length);
        let story = storyBudget ? context.slice(-storyBudget) : "";
        if (perspectiveRule && !story.includes(perspectiveRule)) {
          // Preserve the core rule if trimming the old context would remove it.
          const core = (boundaryMarkers ? coreMarker + "\n" : "") + perspectiveRule + "\n\n";
          if (core.length < maxChars) {
            const remaining = maxChars - core.length;
            const tail = joinContextLines(finalLines.slice(perspectiveIndex + 1));
            const summaryBudget = remaining - recentSize - summaryPrefix.length - 2;
            const fitting = getSummaryTail(summaries, summaryBudget);
            prefix = fitting ? summaryPrefix + fitting + "\n\n" : "";
            const tailBudget = remaining - prefix.length;
            story = core + (tailBudget > 0 ? tail.slice(-tailBudget) : "");
          }
        }
        rendered = prefix + story;
      }
      globalThis.text = rendered;
    }

    assessAvailableContext();
  }

  function assembleOutput() {
    if (calendarAction) {
      resetCompression();
      Message.resetState();
      state.toolbox.exit = false;
      state.toolbox.inputOccurred = false;
      unhideCards();
      if (calendarAction.kind !== "skip") return;
    }
    if (state.toolbox.wasCompressionPrompted) {
      handleCompressionOutput();
      return;
    }

    if(state.toolbox.wasSecondOrderCompressionPrompted) {
      handleSecondOrderCompressionOutput();
      return;
    }
    
    Message.executeByPhase("output");
    if (state.toolbox.exit) {
      state.toolbox.exit = false;
      state.toolbox.inputOccurred = false;
      unhideCards();
      return;
    };

    const command = calendarAction ? null : Command.getActive(true);

    if (!["Card", "Update"].includes(command?.tool.name)) manageDynamicPromptLoadingOutput();

    let notice = "";
    const pendingSwitch = state.toolbox.pendingProtagonistSwitch;
    if (command?.tool.name === "Protagonist" && pendingSwitch?.request === command.request.toLowerCase()
        && pendingSwitch.outputIndex === totalActionCount()) {
      state.toolbox.lastProtagonistSwitch = pendingSwitch;
      if (pendingSwitch.notice && getCard(null, null, pendingSwitch.cardId)) notice = pendingSwitch.notice;
    }

    const rawOutput = notice ? globalThis.text.replaceAll(notice, "") : globalThis.text;
    const parsedOutput = ["Card", "Update"].includes(command?.tool.name) ? rawOutput : parseRawOutput(rawOutput);
    const commandOutput = command?.formatOutput(parsedOutput, command);
    globalThis.text = notice ? `${notice}\n${commandOutput}` : commandOutput || parsedOutput;

    unhideCards();

    state.toolbox.inputOccurred = false;
  }

  // Utilities

  function joinContextLines(lines) {
    return lines.join("\n").replace(/\n{3,}/g, "\n\n");
  }

  function summaryHistory(lines, positions) {
    const records = [];
    for (const [index, line] of lines.entries()) {
      const [action, sourceLine] = positions[index];
      const text = line.trimEnd();
      if (sourceLine === null || !text || text.trimStart().startsWith("[Scene instructions:")) continue;
      records.push({ text, point: [action, sourceLine], index });
    }
    const byText = new Map();
    for (const [index, record] of records.entries()) {
      if (!byText.has(record.text)) byText.set(record.text, []);
      byText.get(record.text).push(index);
    }
    return { records, byText, firstAction: Math.max(0, totalActionCount() - history.length), actionCount: totalActionCount() };
  }

  function summaryPoint(description, label) {
    const match = description.match(new RegExp("^" + label + ": (\\d+), Line: (\\d+)$", "m"));
    return match ? [Number(match[1]), Number(match[2])] : null;
  }

  function summaryNote(description, label) {
    return description.split("\n").find(line => line.startsWith(label + ": "))?.slice(label.length + 2).trimEnd() || "";
  }

  function readSummaryRanges(card) {
    const description = card.description || "";
    const encoded = summaryNote(description, "Summary Ranges v1");
    if (encoded) {
      try {
        const ranges = JSON.parse(encoded);
        const point = value => Array.isArray(value) && value.length === 2
          && value.every(number => Number.isSafeInteger(number) && number >= 0);
        const lines = value => Array.isArray(value) && value.every(line => typeof line === "string");
        if (Array.isArray(ranges) && ranges.length && ranges.every(range => range
            && point(range.end) && (range.start === null || point(range.start))
            && lines(range.head) && lines(range.tail) && range.tail.length
            && lines(range.before) && lines(range.after)
            && (range.checkpoints === undefined || (Array.isArray(range.checkpoints)
              && range.checkpoints.every(entry => Array.isArray(entry) && Number.isSafeInteger(entry[0])
                && entry[0] > 0 && /^[0-9a-f]{16}$/.test(entry[1]))))
            && (range.hash === null || (/^[0-9a-f]{16}$/.test(range.hash) && point(range.start)
              && Number.isSafeInteger(range.length) && range.length > 0
              && range.head.length && range.tail.length <= range.length
              && compareSummaryPoints(range.start, range.end) <= 0)))) return ranges;
      } catch { /* Leave invalid saved metadata alone. */ }
      return null;
    }
    return [{
      start: summaryPoint(description, "Starting Action"),
      end: summaryPoint(description, "Ending Action"),
      length: null,
      hash: null,
      head: [summaryNote(description, "Starting Line")].filter(Boolean),
      tail: [summaryNote(description, "Ending Line")].filter(Boolean),
      before: [], after: []
    }];
  }

  function compareSummaryPoints(a, b) {
    return a[0] - b[0] || a[1] - b[1];
  }

  function summaryFingerprint(records, start, end, seed, checkpoints) {
    // Two independent 32-bit accumulators keep this cheap in the scripting sandbox.
    let first = seed ? parseInt(seed.slice(0, 8), 16) : 0x811c9dc5;
    let second = seed ? parseInt(seed.slice(8), 16) : 0x9e3779b9;
    const encode = () => (first >>> 0).toString(16).padStart(8, "0") + (second >>> 0).toString(16).padStart(8, "0");
    for (let i = start; i <= end; i++) {
      if (checkpoints && (i === start || records[i - 1].point[0] !== records[i].point[0])) {
        checkpoints.push([end - i + 1, encode()]);
      }
      const line = records[i].text + "\n";
      for (let j = 0; j < line.length; j++) {
        const code = line.charCodeAt(j);
        first = Math.imul(first ^ code, 0x01000193);
        second = Math.imul(second ^ code, 0x85ebca6b);
      }
    }
    return encode();
  }

  function captureSummaryRange(records, start, end) {
    const textAt = (from, to) => records.slice(from, to).map(record => record.text);
    const checkpoints = [];
    const hash = summaryFingerprint(records, start, end, null, checkpoints);
    return {
      start: records[start].point,
      end: records[end].point,
      length: end - start + 1,
      hash,
      checkpoints: checkpoints.slice(-64),
      head: textAt(start, Math.min(end + 1, start + 3)),
      tail: textAt(Math.max(start, end - 2), end + 1),
      before: textAt(Math.max(0, start - 2), start),
      after: textAt(end + 1, end + 3)
    };
  }

  function locateSummaryRange(range, evidence) {
    const { records, byText, firstAction, actionCount } = evidence;
    const ending = range.tail.at(-1);
    if (!ending) return { options: [], issue: "missing Ending Line" };
    const outside = range.end && range.end[0] < firstAction;
    const archived = { range, index: -1, coverage: "archived" };
    if (outside && !range.hash) return { options: [archived] };
    const endings = byText.get(ending) || [];
    const starts = byText.get(range.head[0]) || [];
    const options = [];
    for (const end of endings) {
      const point = records[end].point;
      if (range.hash) {
        const start = end - range.length + 1;
        if (!range.tail.slice(-Math.min(end + 1, range.tail.length)).every((line, i, tail) =>
          records[end - tail.length + i + 1].text === line)) continue;
        if (start >= 0 && range.head.every((line, i) => records[start + i]?.text === line)
            && summaryFingerprint(records, start, end) === range.hash) {
          const adjacentMatches = range.before.filter((line, i) => records[start - range.before.length + i]?.text === line).length
            + range.after.filter((line, i) => records[end + i + 1]?.text === line).length;
          options.push({ range: { ...range, start: records[start].point, end: point },
            index: records[end].index, coverage: "verified", adjacentMatches });
        } else if (start < 0 && range.start[0] < firstAction) {
          const seed = range.checkpoints?.find(([suffix]) => suffix === end + 1)?.[1];
          if (seed && summaryFingerprint(records, 0, end, seed) === range.hash) {
            const adjacentMatches = range.after.filter((line, i) => records[end + i + 1]?.text === line).length;
            options.push({ range: { ...range, end: point }, index: records[end].index, coverage: "partial", adjacentMatches });
          }
        }
      } else {
        const eligible = starts.filter(start => start <= end);
        const index = records[end].index;
        if (eligible.length) {
          for (const start of eligible) {
            options.push({ range: { ...range, start: records[start].point, end: point },
              index, coverage: "verified", source: [start, end] });
            if (options.length > 128) return { options: [], issue: "too many matching legacy boundaries" };
          }
        } else {
          options.push({ range: { ...range, start: range.start?.[0] < firstAction ? range.start : null, end: point },
            index, coverage: "ending only" });
        }
      }
    }
    if (outside) {
      if (!options.length) return { options: [archived] };
      const corroborated = options.filter(option => option.adjacentMatches > 0);
      if (!corroborated.length) return { options: [], issue: "an archived source also matches visible history without matching neighbors" };
      return { options: corroborated };
    }
    const issue = range.end && range.end[0] >= actionCount ? "saved ending is beyond the available actions (Undo or deletion)"
      : range.hash ? "the summarized source changed or was deleted"
      : "the legacy ending cannot be located in the available history";
    return { options, issue };
  }

  function writeSummaryRanges(card, ranges, index, startIndex = -1) {
    const description = card.description || "";
    const first = ranges[0];
    const last = ranges.at(-1);
    const point = (label, value) => value ? label + ": " + value[0] + ", Line: " + value[1] : "";
    const keep = description.split("\n").filter(line =>
      !/^(?:Starting Action|Starting Index|Ending Action|Ending Index|Summary Ranges v1):/.test(line));
    for (const [label, text] of [["Starting Line", first.head[0]], ["Ending Line", last.tail.at(-1)]]) {
      if (!text) continue;
      const oldLine = keep.findIndex(line => line.startsWith(label + ":"));
      const note = label + ": " + text;
      if (oldLine < 0) keep.push(note);
      else keep[oldLine] = note;
    }
    const notes = [keep.join("\n").trimEnd(), startIndex >= 0 ? "Starting Index: " + startIndex : "", point("Starting Action", first.start),
      index >= 0 ? "Ending Index: " + index : "", point("Ending Action", last.end),
      "Summary Ranges v1: " + JSON.stringify(ranges)].filter(Boolean).join("\n");
    if (notes === description) return false;
    card.description = notes;
    return true;
  }

  function auditSummaryRanges(cards, evidence) {
    const rows = [];
    const unnumbered = storyCards.filter(card => isStorySummaryCard(card) && !(getPartNumberFromCard(card) > 0));
    const issues = unnumbered.map(card => card.title + ": missing a valid Part number");
    const byCard = new Map();
    const counts = { repaired: 0, archived: 0, partial: 0 };
    for (const card of cards) {
      const ranges = readSummaryRanges(card);
      if (!ranges) {
        issues.push(card.title + ": invalid range metadata");
        continue;
      }
      const cardRows = ranges.map(range => ({ card, ...locateSummaryRange(range, evidence) }));
      byCard.set(card.id, cardRows);
      rows.push(...cardRows);
    }

    // Resolve repeated text using verified neighboring summaries, then adjacent source lines.
    let changed;
    do {
      changed = false;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (row.options.length < 2) continue;
        const previous = rows[i - 1]?.options;
        const next = rows[i + 1]?.options;
        const options = row.options.filter(({ range }) =>
          (previous?.length !== 1 || compareSummaryPoints(previous[0].range.end, range.start ?? range.end) < 0)
          && (next?.length !== 1 || compareSummaryPoints(range.end, next[0].range.start ?? next[0].range.end) < 0));
        const score = Math.max(0, ...options.map(option => option.adjacentMatches || 0));
        const best = score ? options.filter(option => option.adjacentMatches === score) : options;
        if (best.length !== row.options.length) {
          changed = true;
          row.options = best;
          if (!options.length) row.issue = "range overlaps a neighboring summary";
        }
      }
    } while (changed);

    const unsafeCards = new Set();
    let previous;
    for (const row of rows) {
      if (row.options.length !== 1) {
        issues.push(row.card.title + ": " + (row.options.length ? "more than one matching boundary" : row.issue));
        unsafeCards.add(row.card.id);
        continue;
      }
      const current = row.options[0].range;
      if (previous && compareSummaryPoints(previous.options[0].range.end, current.start ?? current.end) >= 0) {
        issues.push(row.card.title + ": range overlaps or precedes " + previous.card.title);
        unsafeCards.add(row.card.id);
        unsafeCards.add(previous.card.id);
      }
      previous = row;
    }

    const verified = new Map();
    let endingIndex = -1;
    let end = null;
    for (const card of cards) {
      const cardRows = byCard.get(card.id);
      if (!cardRows || unsafeCards.has(card.id)) continue;
      const selected = cardRows.map(row => row.options[0]);
      const ranges = selected.map(option => option.source ? captureSummaryRange(evidence.records, ...option.source) : option.range);
      const last = selected.at(-1);
      if (selected.every(option => option.coverage === "archived")) counts.archived++;
      else if (selected.some(option => option.coverage !== "verified")) counts.partial++;
      const start = ranges[0].start;
      const startIndex = start ? evidence.records.find(record => compareSummaryPoints(record.point, start) === 0)?.index ?? -1 : -1;
      if (writeSummaryRanges(card, ranges, last.index, startIndex)) counts.repaired++;
      verified.set(card.id, ranges);
      endingIndex = last.index;
      end = last.range.end;
    }
    return { issues, counts, endingIndex, end, verified, checked: cards.length + unnumbered.length };
  }

  function repairSummaryBoundaries() {
    const cards = getSummaryCards();
    const positions = [];
    const lines = getFilteredLinesFromHistory(false, positions);
    const { issues, counts, checked } = auditSummaryRanges(cards, summaryHistory(lines, positions));
    const result = "Smart Summary repair: " + checked + " checked, " + counts.repaired + " updated, "
      + counts.archived + " outside the history window, " + counts.partial + " with partial source evidence.";
    const report = result + (issues.length ? "\nNew summaries paused:\n" + issues.join("\n") : "\nNo unresolved boundaries.");
    state.message = report;
    if (typeof log === "function") log(report);
  }

  function warnSummaryBoundaries(issues) {
    const warning = issues.length ? "Smart Summary paused. Run :summary repair. " + issues[0] : "";
    if (warning && state.toolbox.summaryBoundaryWarning !== warning) state.message = warning;
    state.toolbox.summaryBoundaryWarning = warning;
  }

  function getPartNumberFromCard(card) {
    return parseInt(card.title.toLowerCase().split("part")[1]?.split(" - ")[0].trim(), 10);
  }

  function isCompressedSummary(card) {
    return /compressed/i.test(card.title);
  }

  function isStorySummaryCard(card) {
    return card.type.trim().toLowerCase() === "story summary" && Boolean(card.entry.trim());
  }

  function getSummaryCards() {
    return storyCards.filter(card => isStorySummaryCard(card) && getPartNumberFromCard(card) > 0)
      .sort((a, b) => getPartNumberFromCard(a) - getPartNumberFromCard(b));
  }

  function formatSummary(cards, trailingBreak = false) {
    const summary = cards.map(card => card.entry.trim()).join("\n\n");
    return summary && trailingBreak ? summary + "\n\n" : summary;
  }

  function getSummaryTail(cards, budget) {
    const tail = [];
    for (let i = cards.length - 1; i >= 0 && budget > 0; i--) {
      const entry = cards[i].entry.trim();
      const size = entry.length + (tail.length ? 2 : 0);
      if (size > budget) continue;
      tail.push(entry);
      budget -= size;
    }
    return tail.reverse().join("\n\n");
  }

  function addPreviousSummaries(render, cards) {
    const main = render("");
    // Reserve the previous-summaries heading only when it can carry real text.
    const overhead = render("x").length - main.length - 1;
    const previous = getSummaryTail(cards, state.toolbox.maxChars - main.length - overhead);
    return previous ? render(previous) : main;
  }

  function getWordCount(str) {
    if (typeof str === "string") return str.trim().split(/\s+/).length;
    if (Array.isArray(str)) return str.reduce((agg,s) => agg += s.trim().split(/\s+/).length, 0);
  }

  function getCompressionSize() {
    const compressionRatio = Settings.getValue("Context", "Compression Ratio");
    return Math.max(0, Math.min(Tool.OUTPUT_SIZE*1.33*4.95*compressionRatio, state.toolbox.maxChars - 750));
  }

  function getSecondOrderCompressionSize() {
    const compressionRatio = Settings.getValue("Context", "Second-Order Compression Ratio");
    return Math.max(0, Math.min(Tool.OUTPUT_SIZE*1.33*4.95*compressionRatio, state.toolbox.maxChars - 750));
  }

  function getCompressionPrompt(startingIndex, compressibleContext, evidence, audit, summaries) {
    const compressionRatio = Settings.getValue("Context", "Compression Ratio");
    if (compressionRatio <= 0) return null;
    const target = getCompressionSize();
    const selected = [];
    let size = 0;
    for (const line of compressibleContext) {
      if (size + line.length > target) break;
      size += line.length;
      selected.push(line);
    }

    const render = earlier => renderStoryCompression(selected, earlier, compressionRatio);
    // Keep source lines whole if separators and instructions exceed the API budget.
    let overflow = render("").length - state.toolbox.maxChars;
    while (selected.length && overflow > 0) overflow -= selected.pop().length + 1;
    const endingIndex = selected.findLastIndex(line => line.trim());
    if (endingIndex < 0) return null;

    const start = evidence.records.findIndex(record => record.index >= startingIndex);
    const end = evidence.records.findLastIndex(record => record.index <= startingIndex + endingIndex);
    if (start < 0 || end < start) return null;
    const range = captureSummaryRange(evidence.records, start, end);
    if (audit.end && compareSummaryPoints(audit.end, range.start) >= 0) return null;
    state.toolbox.pendingStorySummary = range;
    state.toolbox.latestCompressionStartLine = range.head[0];
    state.toolbox.latestCompressionEndLine = range.tail.at(-1);
    state.toolbox.wasCompressionPrompted = true;
    return addPreviousSummaries(render, summaries);
  }

  function getSecondOrderCompressionPrompt(summaries) {
    const compressionRatio = Settings.getValue("Context", "Second-Order Compression Ratio");
    if (compressionRatio <= 0) return null;
    const target = getSecondOrderCompressionSize();
    const first = summaries.findIndex(card => !isCompressedSummary(card));
    if (first < 0) return null;
    const selected = [];
    let size = 0;
    for (const card of summaries.slice(first)) {
      // Interrupted sequences can exist in older saves. Keep their narrative ranges separate.
      if (isCompressedSummary(card)) break;
      selected.push(card);
      if (renderSummaryCompression(selected.map(source => source.entry), "", compressionRatio).length > state.toolbox.maxChars) {
        selected.pop();
        break;
      }
      size += card.entry.length;
      if (size > target) break;
    }
    if (!selected.length) return null;

    state.toolbox.pendingSummaryBatch = selected.map(({ id, entry, description }) => ({ id, entry, description }));
    state.toolbox.wasSecondOrderCompressionPrompted = true;
    const render = earlier => renderSummaryCompression(selected.map(card => card.entry), earlier, compressionRatio);
    return addPreviousSummaries(render, summaries.filter(isCompressedSummary));
  }

  function renderStoryCompression(source, summary, compressionRatio) {
    const wordCount = getWordCount(source);
    const wordTarget = Math.round((wordCount/compressionRatio)/5)*5;
    return `
${summary 
  ? `# Previous Story Summaries

${summary.trim()}

`
  : ``
}# Story to Summarize
${source.join("\n")}

# Summarization Instructions
## You are to create a succinct summary of the story paragraphs above, creating a complete and factual account of events.
## Your target compression ratio is ${compressionRatio} : 1, meaning the ${wordCount} words in the story paragraphs above need to be reduced to ${wordTarget} words.
## Include characters, events, and locations by name, but keep detail to a minimum. Never include descriptions, sensations, or direct dialogue.
## You MUST include all critical story elements in your summary.
## You MUST complete your summary in ${wordTarget} words.
## Your highest priority goal is to keep your summary within the maximum word count of ${wordTarget}.

`
  }

  function renderSummaryCompression(source, summary, compressionRatio) {
    const wordCount = getWordCount(source);
    const wordTarget = Math.round((wordCount/compressionRatio)/5)*5;
    return `
${summary 
  ? `
# Previous Compressed Summaries

${summary.trim()}

`
  : ``
}# Story Summary to Compress
${source.join("\n")}

# Summary Compression Instructions
## You are to compress the story summary above, reducing it to the most condensed version possible while still maintaining an accurate account of events.
## Your target compression ratio is ${compressionRatio} : 1, meaning the ${wordCount} words in the story summary above needs to be reduced to a more condensed summary of ${wordTarget} words.
## Write the summary in normal story paragraph format.
## Include characters, events, and locations by name, but remove absolutely all descriptions and details.
## You MUST include all critical story elements in your compressed summary, and ONLY include critical story elements.
## You MUST complete your compressed summary in ${wordTarget} words.
## Your highest priority goal is to keep your output within the maximum word count of ${wordTarget}.

`
  }

  function handleCompressionOutput() {
    const text = readSummaryOutput();
    if (!text) return clearCompressionOutput();
    const summaries = getSummaryCards();
    const positions = [];
    const lines = getFilteredLinesFromHistory(false, positions);
    const evidence = summaryHistory(lines, positions);
    const audit = auditSummaryRanges(summaries, evidence);
    const pending = state.toolbox.pendingStorySummary;
    const locations = pending ? locateSummaryRange(pending, evidence).options : [];
    const verified = locations.filter(option => option.coverage === "verified"
      && (!audit.end || compareSummaryPoints(audit.end, option.range.start) < 0));
    const match = verified.find(option => compareSummaryPoints(option.range.start, pending.start) === 0
      && compareSummaryPoints(option.range.end, pending.end) === 0) ?? (verified.length === 1 ? verified[0] : null);
    if (audit.issues.length || !match) {
      return clearCompressionOutput("The story summary source or boundary changed. Run :summary repair before creating a new summary.");
    }
    const last = summaries.at(-1);
    const part = last ? getPartNumberFromCard(last) + 1 : 1;

    const card = newCard(
      `Part ${part} - Story Summary`,
      "Story Summary",
      text,
      `> Below are the first and last lines of the story text compressed to create this summary. Do not edit the text in this area.

> After undoing or editing summarized story, use :summary repair to check this card's boundaries.

Starting Line: ${state.toolbox.latestCompressionStartLine}

Ending Line: ${state.toolbox.latestCompressionEndLine}`
    );

    const startIndex = evidence.records.find(record => compareSummaryPoints(record.point, match.range.start) === 0)?.index;
    writeSummaryRanges(card, [match.range], match.index, startIndex);

    globalThis.text = `${getBuffer()}${Settings.getValue("Tool", "Reminder Text") 
      ?`📝 Story size exceeded context length. Older parts of the story were compressed into a story summary.
📝 The summarized portion of the story starts on the line starting with "${state.toolbox.latestCompressionStartLine.trim().split(/\s+/).slice(0, 4).join(" ").replaceAll('"', "'")}..." and ends on the line ending with "...${state.toolbox.latestCompressionEndLine.trim().split(/\s+/).slice(-4).join(" ").replaceAll('"', "'")}"
📝 The story summary can be viewed and edited in the ${card.title} story card.
📝 Use :summary repair to check the saved boundaries after editing or undoing summarized story.
📝 Improved Story Summarization can be disabled in the Context Settings story card. 
📝 This output can be safely deleted.`
      : `📝 Story summary created: ${card.title}`
    }\n\n`;
    
    resetCompression();
    state.toolbox.inputOccurred = false;
  }

  function handleSecondOrderCompressionOutput() {
    const text = readSummaryOutput();
    if (!text) return clearCompressionOutput();
    const batch = state.toolbox.pendingSummaryBatch;
    if (!batch?.length) return clearCompressionOutput("The source summaries changed. Retry to generate a new summary.");
    const summaries = getSummaryCards();
    const firstIndex = summaries.findIndex(card => card.id === batch[0].id);
    const selected = firstIndex < 0 ? [] : summaries.slice(firstIndex, firstIndex + batch.length);
    if (selected.length !== batch.length || selected.some((card, index) =>
      card.id !== batch[index].id || card.entry !== batch[index].entry
        || card.description !== batch[index].description || isCompressedSummary(card))) {
      return clearCompressionOutput("The source summaries changed. Retry to generate a new summary.");
    }
    if (text.length >= formatSummary(selected).length) {
      return clearCompressionOutput("The model did not shorten the summaries. Retry to generate a shorter summary.");
    }

    const positions = [];
    const lines = getFilteredLinesFromHistory(false, positions);
    const audit = auditSummaryRanges(summaries, summaryHistory(lines, positions));
    if (audit.issues.length) return clearCompressionOutput("The story summary boundaries changed. Run :summary repair.");
    const ranges = selected.flatMap(source => audit.verified.get(source.id));
    const first = selected[0];
    const last = selected.at(-1);
    let part = getPartNumberFromCard(first);
    const startingLine = first.description?.split("\n").find(l => l.startsWith("Starting Line: "))?.slice("Starting Line: ".length) || "";
    const endingLine = last.description?.split("\n").find(l => l.startsWith("Ending Line: "))?.slice("Ending Line: ".length) || "";
    const endingIndex = Number(summaryNote(last.description || "", "Ending Index") || -1);
    const startIndex = Number(summaryNote(first.description || "", "Starting Index") || -1);

    const card = newCard(
      `Part ${part} - Compressed Story Summary`,
      "Story Summary",
      text,
      `> Below are the first and last lines of the story compressed to create this summary. Do not edit the text in this area.

> After undoing or editing summarized story, use :summary repair to check this card's boundaries.

Starting Line: ${startingLine}

Ending Line: ${endingLine}`
    );

    writeSummaryRanges(card, ranges, endingIndex, startIndex);

    for (const source of selected) removeCard(null, null, source.id);
    for (const remaining of summaries.slice(firstIndex + selected.length)) {
      part++;
      remaining.title = `Part ${part} - ${isCompressedSummary(remaining) ? "Compressed " : ""}Story Summary`;
    }

    globalThis.text = `${getBuffer()}${Settings.getValue("Tool", "Reminder Text") 
      ?`📝 Story size exceeded context length and there wasn't enough uncompressed context to create a new summary.
📝 To create more space in context, multiple summaries have been combined
📝 The compressed summary goes from the story line starting with "${startingLine?.trim().split(/\s+/).slice(0, 4).join(" ").replaceAll('"', "'")}..." to the story line ending with "...${endingLine.trim().split(/\s+/).slice(-4).join(" ").replaceAll('"', "'")}"
📝 The story summary can be viewed and edited in the ${card.title} story card.
📝 Use :summary repair to check the saved boundaries after editing or undoing summarized story.
📝 Improved Story Summarization can be disabled in the Context Settings story card. 
📝 This output can be safely deleted.`
      : `📝 Story summary created: ${card.title}`
    }\n\n`;

    resetCompression();
    state.toolbox.inputOccurred = false;
  }

  function readSummaryOutput() {
    const summary = trimToLastEnding(globalThis.text.split("\n").filter(l => !l.trim().startsWith("#")).join("\n")).trim();
    return /^"?OUTPUT ABORTED"?[.!]?$/i.test(summary) ? "" : summary;
  }

  function resetCompression() {
    state.toolbox.latestCompressionStartLine = null;
    state.toolbox.latestCompressionEndLine = null;
    state.toolbox.pendingStorySummary = null;
    state.toolbox.pendingSummaryBatch = null;
    state.toolbox.wasCompressionPrompted = false;
    state.toolbox.wasSecondOrderCompressionPrompted = false;
  }

  function clearCompressionOutput(message = "Story summary generation returned an empty response. Retry to try again.") {
    resetCompression();
    state.toolbox.inputOccurred = false;
    globalThis.text = `${getBuffer()}📝 ${message}\n\n`;
  }

  function manageDynamicPromptLoadingOutput() {
    if (Settings.getValue("Context", "AI Card Management")) {
      let lines = globalThis.text.split("\n");

      const toLoad = [];
      const loaded = [];
      const toUnload = [];
      const unloaded = [];

      lines.forEach((l, i) => {
        if (l.trim().toLowerCase().startsWith("load:")) {
          toLoad.push(...l.match(AFTER_COLON_REGEX)[0].split(", "));
          lines[i] = "!!!";
          if (i < lines.length - 2 && !lines[i+1]) lines[i+1] = "!!!";
        }
        if (l.trim().toLowerCase().startsWith("unload:")) {
          toUnload.push(...l.match(AFTER_COLON_REGEX)[0].split(", "));
          lines[i] = "!!!";
          if (i < lines.length - 2 && !lines[i+1]) lines[i+1] = "!!!";
        }
      });

      lines = lines.filter(l => l !== "!!!");

      if (toLoad.length > 0 || toUnload.length > 0) {
        let promptSequenceCard = getCard("Prompt Load Order", "Settings");

        if (!promptSequenceCard) promptSequenceCard = newPromptSequenceCard();

        const sequence = promptSequenceCard.entry.split("\n");

        const changeStatus = (requests, from, to, changed) => {
          for (const request of requests) {
            const topic = request.trim();
            for (const [index, line] of sequence.entries()) {
              const { status, title } = parsePromptOrderLine(line);
              if (status !== from) continue;
              const [name,,,owner] = partsFromTitle(deSymbol(title));
              if (name === topic || owner === topic) {
                sequence[index] = to + " - " + title;
                changed.push(title);
              }
            }
          }
        };

        changeStatus(toUnload, "Y", "N", unloaded);
        changeStatus(toLoad, "N", "Y", loaded);
        promptSequenceCard.entry = sequence.join("\n");
      }

      if (Settings.getValue("Context", "Prompt Load/Unload Notifications")){
        if ((loaded.length > 0 || unloaded.length > 0) && lines[0]) lines.unshift("");
        if ((loaded.length > 0 || unloaded.length > 0) && !state.toolbox.wasDynamicPromptLoadingTutorialDelivered) {
          lines.unshift("📝 Prompt cards visible to the AI can be manually changed in the Prompt Load Order story card.");
          state.toolbox.wasDynamicPromptLoadingTutorialDelivered = true;
        }
        if (unloaded.length > 0) lines.unshift("📤 Prompts Unloaded: " + unloaded.join(", "));
        if (loaded.length > 0) lines.unshift("📥 Prompts Loaded: " + loaded.join(", "));
        if (history.at(-1)?.type === "continue" && !history.at(-1).text.endsWith("\n"))
          lines.unshift("");
      }

      globalThis.text = lines.join("\n");
    }
  }

  function getDynamicPromptLoadingTopicList() {
    const activeTopics = {};
    const inactiveTopics = {};

    state.toolbox.dynamicTypes.forEach(t => {
      activeTopics[t] = [];
      inactiveTopics[t] = [];
    });

    const statuses = new Map(getPromptOrder().map(({ id, status }) => [id, status]));

    const protagonist = getProtagonist()?.toLowerCase();

    storyCards.forEach(card => {
      if(isPromptCard(card)) {
        const [name, type, subtype, owner] = partsFromTitle(deSymbol(card.title));

        if (name?.toLowerCase() === protagonist) return;

        if (subtype?.toLowerCase() === "protagonist") return;

        if (owner?.toLowerCase() === protagonist) return;

        const status = statuses.get(card.id);
        const category = type.toLowerCase();
        if (status === "Y") activeTopics[category]?.push(name);
        if (status === "N") inactiveTopics[category]?.push(name);
      }
    });
    
    const topicList = {
      active: [],
      inactive: []
    };

    state.toolbox.dynamicTypes.forEach(t => {
      topicList.active.push(...activeTopics[t]);
      topicList.inactive.push(...inactiveTopics[t]);
    });

    return topicList;
  }

  function getDynamicPromptLoadingInstructions() {
    const topicList = getDynamicPromptLoadingTopicList();

    if (topicList.active.length === 0 && topicList.inactive.length === 0) return "";

    state.toolbox.noInactiveTurns ??= -1;
    if (topicList.inactive.length === 0) state.toolbox.noInactiveTurns++;

    return `
## Only request Load for entries in Available Lore Entries and Unload for entries in Loaded Lore Entries. Locked and Blocked cards can only be changed by the player.
${topicList.inactive.length > 0  
  ? `# Available Lore Entries
${topicList.inactive.join("\n")}

# Entry Loading Instructions
## You are responsible for loading lore entries that are relevant to the current scene.
## You should also load any lore entry that is likely to become relevant to the scene soon.
## Loading is done ad hoc. When a topic from the Available Lore Entries list becomes relevant, such as when a location is mentioned, or when a character enters the scene, create a load request on the next line. 
## Load requests area always on their own line. Start the line with "Load:", followed by the name of the lore entry, e.g., "Load: Westbrook Mall"
## You may only load entries from the Available Lore Entries list.
`
  : ``
}
${topicList.active.length > 0 
  ?`# Loaded Lore Entries
${topicList.active.join("\n")}

${(state.toolbox.noInactiveTurns <= 0 && topicList.inactive.length === 0) 
    ? `# Entry Unloading Instructions
## There are no hidden lore entries eligible for loading.
## You must unload lore entries that are not relevant to the current scene.
## To unload lore entries, create comma-separated list at the top of your output. Start the line with "Unload:", followed by the list of entries, e.g., "Unload: Jane Doe, Greenville Department Store"
## You may only unload entries from the Loaded Lore Entries list.
## Unload regions and locations you are not currently within; unload characters and items not currently in the scene; unload events not currently taking place.`
    : `# Entry Unloading Instructions
## You are responsible for unloading lore entries that aren't relevant to the current scene.
## To unload lore entries, create a separate line at the top of the output. Start the line with "Unload:", followed by the entry to unload, e.g., "Unload: Jane Woods". Multiple entries can be unloaded at once as a comma-separated list.
## Only unload entries when they are no longer required to provide full context.
## For most outputs, no change is required.`}
`
  :``
}`
  }


  function clearTempData(name, checkContinue) {
    const tempDataTools = ["Card", "Update", "Motive", "Reflect"];
    tempDataTools.forEach(t => {
      const key = `temp${t}Data`;
      const data = state.toolbox[key];
      if (checkContinue) {
        const outputWasUndone = data?.outputIndex == null
          ? data?.count === continueCount()
          : totalActionCount() <= data.outputIndex;
        if (outputWasUndone) state.toolbox[key] = null;
      } else if (name !== t) state.toolbox[key] = null;
    });
  }

  function getPerspectiveAndTense() {
    const style = getComponentCard("Style", null, null, true);
    const perspective = getValueFromCard(style, "Perspective").toLowerCase() || "in the same perspective as the rest of the story";
    let tense = getValueFromCard(style, "Tense").toLowerCase();
    tense = tense
      ? tense + " tense"
      : "the same tense as the rest of the story";
    return [perspective, tense];
  }

  function getProtagonist(fallback = "the protagonist") {
    const protagonist = getComponentCard("Character", "Protagonist");
    const name = partsFromTitle(deSymbol(protagonist?.title))[0]?.trim() || fallback;
    return name;
  }

  function latestContinue() {
      for (let i = history.length - 1; i >= 0; i--){
        if (history[i].type === "continue") return history[i];
      }
  }

  function totalActionCount() {
    return Number.isInteger(info.actionCount) ? info.actionCount : history.length;
  }

  function actionSignature(action) {
    return action.type + "\n" + action.text.trim().slice(-128);
  }

  function latestToolOutput(saved) {
    const latest = latestContinue();
    if (!latest || !saved) return null;
    const index = totalActionCount() - (history.length - history.lastIndexOf(latest));
    const matches = saved.outputIndex == null ? saved.count + 1 === continueCount() : saved.outputIndex === index;
    return matches ? latest.text : null;
  }

  function deSymbol(text) {
    if(typeof text !== "string") return text;

    text = text.trim();
    return text.replace(/^[\p{Extended_Pictographic}\p{Regional_Indicator}]\S*\s+/u, "");
  }

  function getSymbolFromTitle(text) {
    if(typeof text !== "string") return;

    if (text === deSymbol(text)) return null;

    return text.slice(0, text.indexOf(deSymbol(text)[0])).trim();
  }

  function aAn(nextWord){
    return ["a","e","i","o","u"].some(l=>nextWord.toLowerCase().startsWith(l)) ? "an" :"a"
  }
  
  function parsePlaceholderCards(){
    const main = getCard("placeholder - main", "placeholder");
    const protag = getCard("placeholder - protagonist", "placeholder");
    const background = getCard("placeholder - background", "placeholder");
    
    if (background) {
      if (background.entry.trim().length > 0)
        createCardsFromPlaceholder(background, "Background");

      if (protag) storyCards.forEach(c => {
        c.title = c.title.replace("(Protagonist)", "(Supporting Character)");
      })

      removeCard(background.title, background.type);  
    }

    if (main) {
      if (main.entry.trim().length > 0)
        createCardsFromPlaceholder(main, "Main");

      removeCard(main.title, main.type);
    }

    if (protag) {
      if (protag.entry.trim().length > 0)
        handleProtagonistPlaceholder(protag);

      removeCard(protag.title, protag.type);
    }

    PROTAGONIST = getProtagonist();

    storyCards.forEach(c => {
      c.entry = c.entry.replace(/!{protagonist}/gi, PROTAGONIST);
      c.title = c.title.replace(/!{protagonist}/gi, PROTAGONIST);
    });
  };

  function handleProtagonistPlaceholder(placeholderCard){
      const modules = parseJSONStringToCardTemplate(placeholderCard.entry.trim());
      if (!modules?.length) return;

      const protagonist = modules.find(m => {
        const [, type, subtype] = partsFromTitle(m.component);
        return type?.toLowerCase() === "character" && subtype?.toLowerCase() === "protagonist"
      })
        || modules.find(m => {
        const [, type] = partsFromTitle(m.component);
        return type?.toLowerCase() === "character";
      })

      if (!protagonist) return;

      if (partsFromTitle(protagonist.component)[2].toLowerCase() !== "protagonist") {
        protagonist.component = protagonist.component.split(" - ")[0] + " - Character (Protagonist)";
      }

      const protagonistName = partsFromTitle(deSymbol(protagonist.component))[0];

      const protagonistModules = [
        protagonist,
        ...modules.filter(m => {
          const [,,, owner] = partsFromTitle(deSymbol(m.component));
          return owner?.toLowerCase() === protagonistName?.toLowerCase();
        })
      ];

      const existingProtagonist = storyCards.find(c =>{
          const [, type, subtype] = partsFromTitle(c.title);
          return type?.toLowerCase() === "character" && subtype?.toLowerCase() === "protagonist";
      });
      let existingProtagonistName;
      if (existingProtagonist) {
        const typesToRemove = ["appearance", "personality", "speech"];
        existingProtagonistName = partsFromTitle(deSymbol(existingProtagonist.title))[0];

        storyCards = storyCards.filter(c => {
          const [, type, subtype, owner] = partsFromTitle(deSymbol(c.title));
          return !(
            (
              type.toLowerCase() === "character"
              && subtype.toLowerCase() === "protagonist"
            )
            || (
              typesToRemove.includes(type.toLowerCase()) 
              && owner?.toLowerCase() === existingProtagonistName.toLowerCase()
            )
            || protagonistModules.some(m => {
                const [, moduleType,, moduleOwner] = partsFromTitle(deSymbol(m.component))
                return moduleType?.toLowerCase() === type?.toLowerCase() 
                  && owner?.toLowerCase() === existingProtagonistName.toLowerCase()
                  && moduleOwner?.toLowerCase() === protagonistName.toLowerCase();
            })
          );
        });
        if (existingProtagonistName && protagonistName) {
          const noLastNameWords = ["of", "from", "the"];
          const existingParts = existingProtagonistName.split(" ").map(p => p.trim());
          const parts = protagonistName.split(" ").map(p => p.trim());
          const existingFirstName = existingParts.find(p => /^[A-Z]/.test(p));
          const firstName = parts.find(p => /^[A-Z]/.test(p));
          let existingLastName;
          if (!noLastNameWords.some(w => existingParts.some(p => p.toLowerCase() === w))) {
            existingLastName = existingParts.reverse().find(p => /^[A-Z]/.test(p));
          }
          let lastName;
          if (!noLastNameWords.some(w => parts.some(p => p.toLowerCase() === w))) {
            lastName = parts.reverse().find(p => /^[A-Z]/.test(p));
          }
          storyCards.forEach(c => {
            c.entry = c.entry.replaceAll(existingProtagonistName, protagonistName);
            c.title = c.title.replaceAll(existingProtagonistName, protagonistName);
            if (existingFirstName && firstName) {
              c.entry = c.entry.replaceAll(existingFirstName, firstName);
              c.title = c.title.replaceAll(existingFirstName, firstName);
            };
            if (existingLastName) {
              c.entry = c.entry.replaceAll(existingLastName, lastName || protagonistName);
              c.title = c.title.replaceAll(existingLastName, lastName || protagonistName);  
            };
          });
        };
      };
      
      createCardsFromPlaceholder(protagonistModules, "Protagonist");
  }

  function createCardsFromPlaceholder(placeholder, type) {
    try {
      if(!Array.isArray(placeholder) && (!placeholder.entry.trim().startsWith("[") || !placeholder.entry.trim().endsWith("]"))) throw new Error();
      
      const modules = Array.isArray(placeholder) 
        ? placeholder
        : parseJSONStringToCardTemplate(placeholder.entry.trim()) || [];
      modules.forEach(m => {
          if (m.keys && state.toolbox.defaultCardTypes.includes(m.componentType?.toLowerCase()))
            m.componentType = m.componentType.toLowerCase();
          newCard(
              m.component || "Background",
              `${m.keys ? "" : "Prompt - "}${m.componentType ? `${m.componentType}` : `${type}`}` || "class",
              m.keys ? `{\n${deSymbol(m.component)}\n${m.entry}\n}`: m.entry,
              m.keys ? "" : state.toolbox.promptDescription,
              m.keys || ""
          );
      });
    } catch {
      newCard(
        "Background",
        `Prompt - ${type}`,
        `> Background: ${placeholder.entry}`,
        state.toolbox.promptDescription
      );
    };
  }

  function setSpeed() {
    const command = Command.getActive();

    if (command.request === "reset") {
      Settings.setSetting("Tool", "Story Speed Instructions", false) 
      return;
    }

    const idx = findNearestFloat(state.toolbox.speeds, parseFloat(command.request));

    if (idx < 0) {
      return;
    }

    if (!Settings.getValue("Tool", "Story Speed Instructions")) Settings.setSetting("Tool", "Story Speed Instructions", true);

    Settings.setSetting("Tool", "Speed Multiplier", state.toolbox.speeds[idx]);
  }

  function modifySpeedOutput() {
    const command = Command.getActive();

    if (command.request === "reset") {
      globalThis.text = `${getBuffer()}${command.tool.sym} Story Speed has been reset. The AI will no longer receive story speed instructions (unless you use :speed again).\n\n` + globalThis.text;
      return;    
    }

    const idx = findNearestFloat(state.toolbox.speeds, parseFloat(command.request));

    if (idx < 0) {
      globalThis.text = `${getBuffer()}${command.tool.sym} The request for :speed needs to be a number. Story speed was not changed.\n\n` + globalThis.text;
      return;
    }

    globalThis.text = `${getBuffer()}${command.tool.sym} Story speed set to ${state.toolbox.speeds[idx]}x\n\n` + globalThis.text;   
  }

  function findNearestFloat(floatArr, float) {
    if (isActuallyNaN(float)) {
      return -1;
    }
    
    let nearestIndex = 0;
    let smallestDiff = Math.abs(floatArr[0] - float);
    
    for (let i = 1; i < floatArr.length; i++) {
      const diff = Math.abs(floatArr[i] - float);
      if (diff < smallestDiff) {
        smallestDiff = diff;
        nearestIndex = i;
      }
    }
    
    return nearestIndex;
  }
  function hideCard(card) {
    if (!card) return;
    state.toolbox.hiddenCards.push({title: card.title, type: card.type});
  }

  function isCardHidden(card){
    for (let c of state.toolbox.hiddenCards) {
      if (deSymbol(c.title) === deSymbol(card.title) && c.type === card.type) return true;
    };
    return false;
  }

  function unhideCards(){
    state.toolbox.hiddenCards = [];
  }

  function isKeyValue(l) {
    if (typeof l !== "string") return;

    const idx = l.indexOf(":");
    if (idx < 0 || idx > 40) return false;
    return true;
  }

  function assessAvailableContext() {
    if (!Settings.getValue("Misc", "Context Size Warning")) return;
    if (state.toolbox.wasCompressionPrompted || state.toolbox.wasSecondOrderCompressionPrompted) return;
    
    const tokensAvailable = Math.floor(info.maxChars/3.95);
    const tokensPresent = Math.ceil(globalThis.text.length/3.95);
    const actualMargin = tokensAvailable - tokensPresent;
    if (actualMargin < 0) {
      const frequency = Settings.getValue("Misc", "Context Warning Frequency");
      const count = continueCount();
      if (state.toolbox.lastContextWarning === undefined){
        state.toolbox.lastContextWarning = count;

        Message.postFromPool("prepend", "output", `${getBuffer()}⚠️ Context Size Warning - Tokens in Context: ${tokensPresent} / Context Length: ${tokensAvailable} ⚠️
📝 For more details, read the Notes section of the Misc Settings story card.
${Settings.getValue("Context", "Improved Story Summarization") 
    ? state.toolbox.lastForcedCompression && continueCount() - 5 < state.toolbox.lastForcedCompression 
      ? `📝 There wasn't enough story to create a new story summary. You may need to take additional action to avoid some story leaving context.`
      : `📝 A story summary card will be created on your next "continue" action.` 
    : `📝 You can keep more of your story in context by enabling Improved Story Summarization in the Context Settings story card.`}\n\n`);
      } else if (state.toolbox.lastContextWarning + frequency <= count) {
        state.toolbox.lastContextWarning = count;

        Message.postFromPool("prepend", "output", `${getBuffer()}⚠️ Context - ${tokensPresent} / ${tokensAvailable} ⚠️\n`);
      }
    };
  }

  function nearestCardMatch(name, filter, sort, randomOnNoMatch = true) {
    const cardSet = storyCards.filter(c => !isSimpleCalendarCard(c) && (!filter || filter(c)));
    if (sort) cardSet.sort(sort);
    const randomCard = () => randomOnNoMatch ? cardSet[Math.floor(Math.random()*cardSet.length)] : undefined;
    if (!name) return randomCard();

    if (name.toLowerCase() === "random") return randomCard();

    const lower = name.trim().toLowerCase();
    if (!lower || lower === "random") return randomCard();
    let card = cardSet.find(c => deSymbol(c.title.split(" - ")[0].toLowerCase()) === lower)
      || cardSet.find(c => deSymbol(c.title.toLowerCase()) === lower)
      || (() => {
        const words = lower.split(" ").filter(Boolean);
        if (!words.length) return randomCard();
        
        let bestCard = null;
        let maxCount = -1;
        
        for (const c of cardSet) {
          const title = deSymbol(c.title.toLowerCase());
          const count = words.reduce((agg, w) => 
            title.includes(w) ? agg + 1 : agg, 0);
          
          if (count > maxCount) {
            maxCount = count;
            bestCard = c;
          };
        };
        
        return maxCount > 0 ? bestCard : randomCard();
      })();
    return card;
  }

  function characterCardFilter(card) {
    if (!card) return false;
    const [, type] = partsFromTitle(deSymbol(card.title))
    if (type === "character") return true;
    if (card.entry.toLowerCase().includes("gender:") || card.entry.toLowerCase().includes("personality:")) return true;
    return false;
  }

  function ownerlessFilter(card) {
    if (isCardTemplate(card)) return false;
    const [,,,owner] = partsFromTitle(deSymbol(card.title));
    if (!owner) return true;
    return false;
  }

  function ownerlessCharacterFilter(card) {
    if (isCardTemplate(card)) return false;
    const [,type,,owner] = partsFromTitle(deSymbol(card.title));
    if (type.toLowerCase() === "character" && !owner) return true;
    return false;
  }

  function pluralize(word) {
    if (!word) return word;
    
    const lower = word.toLowerCase();
    
    // Uncountable / same form
    if (['sheep', 'deer', 'fish', 'species', 'aircraft', 'moose'].includes(lower)) {
      return word;
    }
    
    // s, x, z, ch, sh → add "es"
    if (lower.endsWith('s') || lower.endsWith('x') || lower.endsWith('z') ||
        lower.endsWith('ch') || lower.endsWith('sh')) {
      return word + 'es';
    }
    
    // consonant + y → ies
    if (lower.endsWith('y') && !'aeiou'.includes(lower[lower.length - 2])) {
      return word.slice(0, -1) + 'ies';
    }
    
    // Default: just add "s"
    return word + 's';
  }

  function setDirect(){
    const command = Command.getActive();
    const latest = history[history.length - 1];
    if (!(latest.type !== "continue" && latest.text.includes("[Scene instructions:"))){
      Message.postFromPool("appendHistory", "context", `${getBuffer()}[Scene instructions: ${command.request}.]\n\n`);
      // history[history.length - 1].text += `\n[Scene instructions: ${command.request}.]\n`;
      Message.postFromPool("prepend", "output", `${getBuffer()}[Scene instructions: ${command.request}.]\n\n`);
    };
  }

  function setRelationships(){
    const hierarchy = ["World", "Region", "Location", "Faction", "Event", "Species", "Character",  "Item"];

    const map = [];
    hierarchy.forEach((h, i) => {
      storyCards.forEach(c => {
        let [name, type] = partsFromTitle(deSymbol(c.title));
        if (!name) name = c.entry.split("Name:")[1]?.split("\n")[0].trim();
        if (!name) return;
        const sym = getSymbolFromTitle(c.title);

        if (type === h){
          map.push(`${sym ? `${sym} ` : ""}${name} (${type})`);
          hierarchy.slice(i).forEach(e => {
            let values = c.entry.split(`${pluralize(e)}:`)[1]?.split("\n")[0]?.trim();
            if(values?.includes(";")){
              values = "\n>> " + values.split(";").join("\n>>");
            }
            if (values) {
              map.push(`> ${pluralize(e)}: ${values}`);
            };
          });
          if (map[map.length - 1].startsWith("> ")) {
            map.push("");
          } else {
            map.pop();
          }
        };
      });
    });

    globalThis.text = `${Tool.get("Relationships").getVisibleLine()}\n${map.length > 0 ? map.join("\n").trim() : "🌐 No Card Relationships Found"}\n\n`;
  }

  function setHelp(options){
    const visibleLine = Tool.get("Help").getVisibleLine();
    const HELP_TEXT = localTool ? `🧰 Toolbox Modified Guide 🧰

Optimized Context is enabled.
> :list or :l — show available Toolbox tools.
> :relationships or :r — show connections recorded in story cards.
> :1, :2, :3, or :4 — select an existing Ideas option.
> Prompt Load Order accepts Y (Loaded), N (Hidden), L (Locked), and B (Blocked). Only the player can change L and B.
> :summary repair — check and repair saved summary boundaries.
> Model-based tools and scheduled commands resume when Optimized Context is off.
` : `🧰 Toolbox Modified Guide 🧰

⚙️ Required Model Settings
> Optimized Context: tools that modify model context pause while it is enabled.
> Context Length: 4000+  (Gameplay -> Story Generator -> Memory System)

🧩 Smart Context - Cards
> AI Card Management lets the AI select which prompt cards are in context after each output by creating Load and Unload statements in its outputs.
 >> The AI can unload Y cards and load N cards. Only the player can change L (Locked) and B (Blocked).
 >> Only Prompt story cards of specific types are managed by the AI
 >> Managed types: World, Region, Location, Faction, Species, Character, Event, Lore, Quest, Item, Recipe
 >> There is a one-turn delay to information visibility. If the AI requests a card, it will only see that card on its next output, after that request has been processed.

🧩 Smart Context - Summaries
> Improved Story Summarization creates summary cards from the oldest parts of the story when they overflow context.
> Use :summary repair to check and repair saved summary boundaries without a model call.
 >> Portions of the story that have been summarized are hidden from the AI and replaced with their summaries in order to save space in context.
 >> Summaries use a full output from your current AI model, and only happen on "continue" actions when you are over your context limit.
 >> Improved Story Summarization works best for context sizes of 6000+, and should NOT be used alongside AI Dungeon's native Auto Summarization feature. 

🛠️ Tools
> Tools are special scripted functions that offer a wide range of utility
> Tools can be activated by entering colon commands into Do or Say, e.g., ":card"
> You can include a request when entering your command, e.g., ":card Deepwater Station"
> For a brief overview of each tool command and what it does, enter ":list"
> Narration follows the full name on the Character (Protagonist) card. Use :protagonist to change the viewpoint on the next generated response.
> For a more detailed look at the specifics of how each tool works, go to:
https://github.com/FaraC-scripts/Toolbox
> Use :ideas to generate four choices. Enter :1, :2, :3, or :4 to select one.

${state.toolbox.visibilitySym} Visibility
> The visibility switch "${state.toolbox.visibilitySym} Visible to AI? (Y/N)" comes just before the generated text.
> You can swap the Y/N at any time by editing the output's text.
> If set to Y, the AI will be instructed to treat that output as side text and continue the story.
> If set to N, the entire output will be excluded from context and not seen by the AI.

🔗 Compound Requests
> The Card, Update, Motive, and Reflect tools accept compound requests.
> Compound requests have two parts, an identifier and instructions, separated by a semicolon.
> The identifier is always required. The instructions are always optional.
> E.g., ":update James's Background; include what he shared about his childhood"
> In this case, the identifier, "James's Background", determines the card to update.
> The instructions, "include what he shared...", determine what sort of updates to make.

🎴 Card Generation
> :card -p Topic creates a Prompt Card. :card -s Topic creates a Story Card.
> :card -t=character Name uses the Character template. Quote multi-word types, e.g., :card -s -t="Trade Route" Amber Road.
> The Character template assigns Protagonist or Supporting Character in the title. The first generated character becomes the protagonist if there are no Character Prompt Cards and no current protagonist. Use :protagonist to switch characters.
> Without -t, the original free-form generator runs. Types without a template can also be generated.
> Edit or create templates in Story Cards with the custom type Template. Leave Triggers empty and use one > Field: instruction line per field.
> Set Prompt Category: Character, World, or Story in Notes to choose the generated Prompt Card type. The default is World.

📅 Tool Scheduling and Automation
> Tools can be scheduled to happen automatically, repeating every # turns
> To do this, include the "-s#" option in your input after a colon command and before the request, e.g., ":card -s20 a new character".
> The number after the "-s" determines how often the tool activates. The tool also activates on the turn you schedule it.
> Scheduling a command creates a 📅 Tool Schedule story card or adds a new line if one already exists. You can adjust or remove scheduled tools here.

🗂️ Context Elements
> Toolbox adds a number of elements to the context sent to the AI every action
> Each element can be turned on or off in the Context Settings story card
${Settings.getValue("Context", "Default Instructions") ? "🟢" : "🔴"} Default Instructions: a large set of generic writing guidelines - Tokens: ${Settings.SIZES.default_instructions}
${Settings.getValue("Context", "Prompt Cards") ? "🟢" : "🔴"} Prompt Cards: the contents of story cards with the "Prompt" type - Tokens: ${Settings.SIZES.prompt_cards}
${Settings.getValue("Context", "Basic Personification") ? "🟢" : "🔴"} Basic Personification: instructions encouraging complex characters - Tokens: ${Settings.SIZES.basic_personification}
${Settings.getValue("Context", "Advanced Personification") ? "🟢" : "🔴"} Advanced Personification: more extensive instructions - Tokens: ${Settings.SIZES.advanced_personification} per character
${Settings.getValue("Context", "Echo Ban") ? "🟢" : "🔴"} Echo Ban: a strong instruction aimed at preventing repetitive outputs - Tokens: ${Settings.SIZES.echo_ban}
${Settings.getValue("Context", "Imperative") ? "🟢" : "🔴"} Imperative: a very strong instruction to move the story forward - Tokens: ${Settings.SIZES.imperative}
${Settings.getValue("Context", "Boundary Markers") ? "🟢" : "🔴"} Boundary Markers: small notations that help separate context elements - Tokens: ${Settings.SIZES.boundary_markers}

⚙️ Toolbox Settings
> Settings for Toolbox can be found and edited in your Story Cards, near the bottom
> Settings are broken up into three Settings cards
 >> Tool Settings: manages how tools function, with both general and tool-specific settings
 >> Context Settings: manages the various elements Toolbox adds to context every turn
 >> Misc Settings: manages warning messages and output processing${storyCards.some(c => isPromptCard(c)) ? `

📋️ Prompt Load Order
> Your Prompt Load Order can be found and edited in your Story Cards, under Settings
${PROMPT_ORDER_DESCRIPTION}` : ""}
`

    globalThis.text = `${getBuffer()}${visibleLine}\n${HELP_TEXT}\n${WorldCalendar("help", "", Boolean(localTool))}\n\n`;
  }

  function setList(options){
    const visibleLine = Tool.get("List").getVisibleLine();

    globalThis.text = `${getBuffer()}${visibleLine}\n${Tool.list()}`;
  }


  function getValueFromCard(card, key){
    if(!card || !key) return "";
    key += ":";
    return card.entry
      .split("\n")
      ?.find(l => l.includes(key))
      ?.split(key)[1]
      ?.trim()
      || "";
  }

  function getDynamicOpening() {
    const narrative = getComponentCard("Narrative", null, null, true);
    const scenario = getComponentCard("Scenario", null, null, true);
    const style = getComponentCard("Style", null, null, true);
    let perspective = getValueFromCard(style, "Perspective");
    if (perspective) perspective = perspective[0].toLowerCase() + perspective.slice(1);
    let tense = getValueFromCard(style, "Tense");
    if (tense) tense = tense[0].toLowerCase() + tense.slice(1);
    const backstory = getComponentCard("Backstory", null, null, true);
    const openingCircumstances = getValueFromCard(backstory, "Opening Circumstances");
    if (backstory?.entry.trim().length === 0) 
      storyCards.splice(
        storyCards.findIndex(c => deSymbol(c.title) === deSymbol(backstory.title) && c.type === backstory.type),
        1
      );

    const work = narrative
      ? "the story" 
      : scenario
        ? "the scenario"
        : "writing";
    
    const opening = backstory
      ? openingCircumstances
        ? openingCircumstances
        : "Open with the most recent events described in the backstory."
      : narrative
        ? "Open with the first events described in the synopsis."
        : scenario
          ? "Open as the scenario begins to play out."
          : "Open somewhere that makes sense.";

    return `[Start ${work}. ${opening} Address ${PROTAGONIST} in ${perspective || "second-person"}, ${tense || "present"} tense.]\n\n`
  }

  function isPromptCard(card) {
    const type = typeof card === "string"
      ? card
      : card?.type;
    if (!type || typeof type !== "string") return;
    return type.trim().toLowerCase().startsWith("prompt");
  }

  function trimEntry(entry){
    const trimmed = [];
    const mind = [];
    entry
      .replace(/^> |^{\n|\n}/gm,"")
      .trim()
      .split("\n")
      .forEach(l => {
        if (l.trim().startsWith("Reflection:") || l.trim().startsWith("Prior Motive:") || l.trim().startsWith("Current Motive:")) {
          mind.push(l);
        } else {
          trimmed.push(l);
        };
      });

    return [trimmed.join("\n"), mind.join("\n")];
  }
  
  function partsFromTitle (title) {
    if (typeof title !== "string") return ["","","",""];
    const character = title.match(/^(.+?) - (Character)(?: \((.*)\))?$/i);
    if (character) return [character[1].trim(), character[2], character[3]?.trim() || "", undefined];
    const parts = title
      .split(" - ")
      .reduce((agg, p) => {
        agg.push(...p.split("("));
        return agg;
      }, []);
    if (!title.includes(" - ")) parts.unshift("");
    const name = parts[0].trim() || "";
    let type = parts[1].trim() || "";
    const closure = Math.max(parts.slice(2).join("(").lastIndexOf(")") || 0, 0);
    const subtype = parts.slice(2).join("(").slice(0, closure).trim() || "";
    let owner;
    if (type.includes("'s ")) {
      owner = type.split("'s")[0].trim();
      type = type.split("'s").slice(1).join("'s").trim() || "";
    }
    return [name, type, subtype, owner];
  }

  function getComponentCard(type, subtype, name, promptOnly) {
    for (const card of storyCards) {
      if (promptOnly && !isPromptCard(card)) continue;
      const [cardName, cardType, cardSubtype] = partsFromTitle(deSymbol(card.title));

      if (name && cardName?.toLowerCase() !== name.toLowerCase()) continue;
      if (type && cardType?.toLowerCase() !== type.toLowerCase()) continue;
      if (subtype && cardSubtype?.toLowerCase() !== subtype.toLowerCase()) continue;

      return card;
    }
    return null;
  }

  function parsePromptOrderLine(line) {
    const trimmed = line.trim();
    const match = trimmed.match(/^([YNLB])\s+-\s+(.+)$/i);
    return match ? { status: match[1].toUpperCase(), title: match[2].trim() }
      : { status: "Y", title: trimmed };
  }

  function promptCardsById() {
    return new Map(storyCards.filter(card => isPromptCard(card)).map(card => [card.id, card]));
  }

  function previousPromptOrder(cards) {
    return state.toolbox.promptSequenceCards ?? (state.toolbox.promptSequenceIds ?? [])
      .map(id => [id, cards.get(id)?.title]);
  }

  function newPromptSequenceCard(cards = promptCardsById()) {
    const rows = Array.from(cards, ([id, card]) => [id, card.title.trim()]);
    const isFirstOrder = state.toolbox.promptSequenceCards == null && state.toolbox.promptSequenceIds == null;
    const locked = isFirstOrder && ToolboxSettings.LockedPromptCards.length && Settings.getValue("Context", "AI Card Management")
      ? new Set(ToolboxSettings.LockedPromptCards.map(title => resolveTitlePlaceholders(title).trim()))
      : new Set();
    const card = newCard(
      "📋️ Prompt Load Order",
      "Settings",
      rows.map(([, title]) => `${locked.has(title) ? "L" : "Y"} - ${title}`).join("\n"),
      PROMPT_ORDER_DESCRIPTION
    );
    state.toolbox.promptSequenceCards = rows;
    return card;
  }

  function resolvePromptOrder(entry, cards, previous) {
    const remaining = new Set(cards.keys());
    const rows = [];
    for (const [lineIndex, line] of entry.split("\n").entries()) {
      const { status, title } = parsePromptOrderLine(line);
      if (!title) continue;
      const name = deSymbol(title);
      // Keep a status attached to the same card when a title is renamed or reused.
      const id = previous.find(([key, oldTitle]) => remaining.has(key) && deSymbol(oldTitle) === name)?.[0]
        ?? [...remaining].find(key => deSymbol(cards.get(key).title) === name);
      if (id == null) continue;
      remaining.delete(id);
      rows.push({ id, status, lineIndex });
    }
    return rows;
  }

  function getPromptOrder(createIfMissing = !localTool) {
    const cards = promptCardsById();
    const card = getCard("Prompt Load Order", "Settings");
    if (!card && !createIfMissing) return Array.from(cards.keys(), id => ({ id, status: "Y" }));
    return resolvePromptOrder((card ?? newPromptSequenceCard(cards)).entry, cards, previousPromptOrder(cards));
  }

  function getPromptSequence(createIfMissing) {
    return getPromptOrder(createIfMissing).filter(({ status }) => status === "Y" || status === "L").map(({ id }) => id);
  }

  function updateQuestSchedule() {
    if (!questCalendar) return;
    const orderCard = getCard("Prompt Load Order", "Settings");
    if (!orderCard) return;

    const cards = promptCardsById();
    const previous = new Map(state.toolbox.questSchedule ?? []);
    const scheduled = new Map();
    for (const [id, card] of cards) {
      if (!/^Prompt\s*-\s*Quest$/i.test(card.type.trim())) continue;
      const notes = card.description ?? "";
      if (!/^[ \t]*Track:[ \t]*(Main|Secondary)[ \t]*$/im.test(notes)) continue;
      const start = notes.match(/^[ \t]*Starts:[ \t]*([^,\r\n]+)/im)?.[1];
      const end = notes.match(/^[ \t]*Last active day:[ \t]*([^\r\n]*)/im)?.[1];
      const startDay = questCalendar.parseDay(start);
      const endDay = end === undefined ? Infinity : questCalendar.parseDay(end);
      if (startDay === null || endDay === null || endDay < startDay) continue;
      const active = questCalendar.day >= startDay && questCalendar.day <= endDay;
      scheduled.set(id, active ? "L" : "B");
    }

    const tracked = [];
    if (scheduled.size) {
      const lines = orderCard.entry.split("\n");
      for (const { id, status, lineIndex } of resolvePromptOrder(orderCard.entry, cards, previousPromptOrder(cards))) {
        const desired = scheduled.get(id);
        if (!desired) continue;

        const lastStatus = previous.get(id);
        // A different letter in the row is a player override. Keep it across date changes.
        if (lastStatus === null || (lastStatus !== undefined && lastStatus !== status)) {
          tracked.push([id, null]);
          continue;
        }
        if (status !== desired) lines[lineIndex] = `${desired} - ${cards.get(id).title.trim()}`;
        tracked.push([id, desired]);
      }
      const entry = lines.join("\n");
      if (entry !== orderCard.entry) orderCard.entry = entry;
    }
    if (tracked.length) state.toolbox.questSchedule = tracked;
    else delete state.toolbox.questSchedule;
  }

  function preservePromptRestrictionOnRetry(oldId, newId) {
    const { status } = getPromptOrder().find(row => row.id === oldId) ?? {};
    if (status === "L" || status === "B") {
      const previous = previousPromptOrder(promptCardsById());
      state.toolbox.promptSequenceCards = previous.map(([id, title]) => [id === oldId ? newId : id, title]);
    }
    if (state.toolbox.inactivePromptRestrictions) {
      state.toolbox.inactivePromptRestrictions = state.toolbox.inactivePromptRestrictions
        .map(([id, value]) => [id === oldId ? newId : id, value]);
    }
  }

  function updatePromptSequenceCard() {
    const cards = promptCardsById();
    const contextSettings = getCard("Context Settings", "Settings");
    const settingsAnchor = " >> All changes will be reflected in the Prompt Load Order story card.";
    if (contextSettings?.description?.includes(settingsAnchor)
        && !contextSettings.description.includes(PROMPT_ORDER_MANAGEMENT_NOTE)) {
      contextSettings.description = contextSettings.description.replace(settingsAnchor, settingsAnchor + "\n" + PROMPT_ORDER_MANAGEMENT_NOTE);
    }
    const orderCard = getCard("Prompt Load Order", "Settings");
    if (!orderCard) {
      newPromptSequenceCard(cards);
      return;
    }

    if (!orderCard.description?.includes(PROMPT_ORDER_DESCRIPTION)) {
      const oldGuide = '> Prompt Cards with "Y - " in front of their name will be inserted into context in the order shown above.\n> Prompt Cards with "N - " in front of their name will be hidden.\n> You may change the order here, and change Y/N';
      const notes = (orderCard.description ?? "").replace(oldGuide, "").trim();
      orderCard.description = notes ? PROMPT_ORDER_DESCRIPTION + "\n\n" + notes : PROMPT_ORDER_DESCRIPTION;
    }

    const allCards = new Map(storyCards.map(card => [card.id, card]));
    const previous = previousPromptOrder(cards);
    const known = new Set(previous.map(([id]) => id));
    // Preserve manual restrictions while the same card is temporarily a different type.
    const dormant = new Map(state.toolbox.inactivePromptRestrictions ?? []);
    const matchedCards = new Map(cards);
    for (const [id] of previous) {
      if (!cards.has(id) && allCards.has(id)) matchedCards.set(id, allCards.get(id));
    }
    const listed = new Map();
    for (const { id, status } of resolvePromptOrder(orderCard.entry, matchedCards, previous)) {
      if (cards.has(id)) listed.set(id, status);
      else if (status === "L" || status === "B") dormant.set(id, status);
    }

    for (const [id, status] of dormant) {
      if (cards.has(id) && !listed.has(id)) listed.set(id, status);
      if (cards.has(id) || !allCards.has(id)) dormant.delete(id);
    }
    if (dormant.size) state.toolbox.inactivePromptRestrictions = [...dormant];
    else delete state.toolbox.inactivePromptRestrictions;

    for (const id of cards.keys()) {
      if (!listed.has(id) && !known.has(id)) listed.set(id, "Y");
    }
    orderCard.entry = Array.from(listed, ([id, status]) => status + " - " + cards.get(id).title.trim()).join("\n");
    // Keep the row order when identical titles need to be matched on the next hook.
    const orderedIds = new Set([...listed.keys(), ...cards.keys()]);
    state.toolbox.promptSequenceCards = Array.from(orderedIds, id => [id, cards.get(id).title.trim()]);
    delete state.toolbox.promptSequenceIds;
  }

  function isPromptCardsInSequence(sequence) {
    const visible = new Set(sequence);
    const current = storyCards.filter(card => visible.has(card.id));
    return current.length === sequence.length && current.every((card, index) => card.id === sequence[index]);
  }

  function sequencePromptCards(sequence) {
    const visible = new Set(sequence);
    const cards = promptCardsById();
    storyCards = storyCards.filter(card => !visible.has(card.id)).concat(sequence.map(id => cards.get(id)));
    updatePromptSequenceCard();
  }

  function getParagraphIndex(lines, count) {
    if (!Array.isArray(lines)) return null;

    if (count === 0) return 0;

    if (!count) return null;

    let current = 0;
    if (count > 0) {
      for (let i = 0; i < lines.length - 1; i++) {
        if (lines[i]?.trim()) current++;
        if (current === count) return i;
      };
    }

    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i]?.trim()) current--;
      if (current === count) return i;
    };
    return count < 0 ? 0 : lines.length;
  }

  function getBuffer(){
    const latest = history[history.length - 1];
    return ((latest?.type === "continue" || latest?.type === "story") && !latest.text.endsWith("\n\n"))
      ? latest.text.endsWith("\n")
        ? "\n"
        : "\n\n"
      : "";
  }

  function getNormalStoryCards(personification, freshScene = false) {
    const source = globalThis.text;
    const recentIndex = source.indexOf("Recent Story:");
    const persistentEnd = recentIndex >= 0 ? recentIndex : freshScene ? Math.max(0, info.memoryLength || 0) : source.length;
    const storyCardPrefix = source.slice(0, persistentEnd) + (state.toolbox.tempCard || "");
    const nonCards = storyCardPrefix.split("World Lore:\n")[0].trim();
    const cards = storyCardPrefix
      .split("World Lore:\n")[1]
      ?.split("\n}\n")
      .map(c=>c.trim())
      .filter(Boolean)
      .map(c => {
        if (c.includes(" - Character")){
          const name = c.split("\n").find(l=>l.includes(" - Character")).split(" - ")[0].trim();
          return `${c}\n}${personification ? "\n" + actorText(name) : ""}\n`;
        }
        return `${c}\n${c.startsWith("{") ? "}\n" : ""}`;
      })
      || [];
    state.toolbox.tempCard = null;
    return [cards, nonCards];
  }

  function getCharacterNames(){
    const cards = getNormalStoryCards()[0];
    const names = new Set();

    storyCards.forEach(c => {
      if (
        c.type.toLowerCase() === "prompt - character"
      ){
        names.add(c.entry.split("\n").find(l => l.includes("Name:"))?.match(AFTER_COLON_REGEX)[0]?.trim() || deSymbol(c.title.split(" - ")[0]) || "");
      }
    });

    cards.forEach(c => {
      const lines = c.split("\n");
      const character = lines.find(l => l.trim().startsWith("Character:"))?.split[1]?.trim();
      if (character) names.add(character);
    })

    return Array.from(names).filter(Boolean);
  }

  function actorText(name){
    return `# ${name} Instructions
## Write ${name} as a fully-realized individual with layered internal motivations that drive their actions. Their motivations may pull them in multiple directions.
## ${name} must realistically interact with the environment, story elements, and other characters, even when ${PROTAGONIST} is not directly involved.
## ${name} creates long-term plans and is capable of complex thought.
## ${name} is deep and multi-dimensional.
## ${name} always behaves in a way that is both believable and consistent with their motivations.
## Write dialogue for ${name} consistent with their background and upbringing. Always write authentic dialogue: things the character would actually say out loud.
## It should be clear ${name} is the one speaking, just from how they speak, even if they are not named.`
  }

  function promptSort(cardA, cardB){
    const isPromptA = isPromptCard(cardA);
    const isPromptB = isPromptCard(cardB);
    
    return isPromptA
      ? isPromptB
        ? 0
        : -1
      : isPromptB
        ? 1
        : 0
  }

  function mindSort(cardA, cardB) {
    const isMind = (card) => partsFromTitle(card)[1]?.toLowerCase() === "mind";

    const getPriority = (card) => {
      if (characterCardFilter(card)) return 0;
      if (isMind(card)) return 1;
      if (isPromptCard(card)) return 2;
      return 3;
    };

    const priorityA = getPriority(cardA);
    const priorityB = getPriority(cardB);

    return priorityA - priorityB;
  }

  function decorateMotive(){
    const sym = Tool.getSym("Motive");

    const lines = globalThis.text.split("\n");

    const exclusions = ["Load:", "Loading:", "Unload:", "Unloading:"];

    const motiveIdx = lines.findIndex(l => isKeyValue(l) && !exclusions.some(e => l.startsWith(e)));
    if (motiveIdx < 0) return;

    const motive = lines[motiveIdx].replaceAll("*", "");

    lines.splice(motiveIdx, 1);

    const name = motive?.match(BEFORE_COLON_REGEX)[0]?.replaceAll("*", "");

    let card = state.toolbox.tempMotiveData?.id 
      ? getCard(null, null, state.toolbox.tempMotiveData.id)
      : nearestCardMatch(name, ownerlessCharacterFilter, mindSort, false)
        || nearestCardMatch(name, ownerlessFilter, mindSort, false);

    if (!card) card = newCard(
      `🧠 ${name} - Mind`,
      "Prompt - Mind",
      "",
      state.toolbox.promptDescription
    )
    const cardName = card?.title;

    globalThis.text = (`${getBuffer()}${sym} ${motive?.trim().replaceAll("*", "")} ${Settings.getValue("Tool", "Reminder Text") ? `\n📝 This motive has been recorded in: ${cardName}` : ""}\n\n` + lines.join("\n")).replace(/\n{3,}/g, '\n\n'); 

    if (state.toolbox.tempMotiveData?.count === continueCount())
      removeLatestAddendum("Motive", card.id);
      
    state.toolbox.tempMotiveData = {
      motive: motive,
      id: card.id,
      count: continueCount()
    };

    addAddendumToCards(motive, "Motive", card.id); 
  }

  function motiveContinue(){
    const card = getCard(null, null, state.toolbox.tempMotiveData?.id);
    if (!card) return;

    const sym = Tool.getSym("Motive");
    let text;
    
    if (history[history.length - 1].type === "continue") {
      text = history[history.length - 1].text;
    } else {
      text = history[history.length - 2].text;
    };

    const lines = text.split("\n");

    const motive = lines.find(l => l.trim().startsWith(sym))
    const motiveText = motive?.match(AFTER_COLON_REGEX)?.[0]?.trim();
    if (motiveText === undefined) return;

    const tempMotiveText = state.toolbox.tempMotiveData.motive.match(AFTER_COLON_REGEX)[0]?.trim();

    if (motiveText === tempMotiveText) return;

    removeLatestAddendum("Motive", state.toolbox.tempMotiveData.id);

    addAddendumToCards(motive, "Motive", state.toolbox.tempMotiveData.id, -1);
  }

  function decorateReflect(){
    const sym = Tool.getSym("Reflect");

    const lines = globalThis.text.split("\n");

    const exclusions = ["Load:", "Loading:", "Unload:", "Unloading:"];

    const reflectionIdx = lines.findIndex(l => isKeyValue(l) && !exclusions.some(e => l.startsWith(e)));

    if (reflectionIdx < 0) return;

    const reflection = lines[reflectionIdx].replaceAll("*", "");

    lines.splice(reflectionIdx, 1);

    const name = reflection.match(BEFORE_COLON_REGEX)[0];
    
    let card = state.toolbox.tempReflectData?.id
      ? getCard(null, null, state.toolbox.tempReflectData.id)
      : nearestCardMatch(name, ownerlessCharacterFilter, mindSort, false)
        || nearestCardMatch(name, ownerlessFilter, mindSort, false);

    if (!card) card = newCard(
      `🧠 ${name} - Mind`,
      "Prompt - Mind",
      "",
      state.toolbox.promptDescription
    )
    const cardName = card?.title;

    globalThis.text = (`${getBuffer()}${sym} ${reflection?.trim()} ${Settings.getValue("Tool", "Reminder Text") ? `\n📝 This reflection has been recorded in: ${cardName}` : ""}\n\n` + lines.join("\n")).replace(/\n{3,}/g, '\n\n');

    if (state.toolbox.tempReflectData?.count === continueCount()){
      removeLatestAddendum("Reflect", card.id);
    }

    state.toolbox.tempReflectData = {
      reflection: reflection,
      id: card.id,
      count: continueCount()
    };
    addAddendumToCards(reflection, "Reflect", card.id);
  }

  function reflectContinue(){
    const card = getCard(null, null, state.toolbox.tempReflectData?.id);
    if (!card) return;
    const sym = Tool.getSym("Reflect");
    let text;
    
    if (history[history.length - 1].type === "continue") {
      text = history[history.length - 1].text;
    } else {
      text = history[history.length - 2].text;
    };

    const lines = text.split("\n");

    const reflection = lines.find(l => l.trim().startsWith(sym));

    const reflectionText = reflection?.match(AFTER_COLON_REGEX)?.[0]?.trim();
    if (reflectionText === undefined) return;

    const tempReflectionText = state.toolbox.tempReflectData.reflection.match(AFTER_COLON_REGEX)[0]?.trim();

    if (reflectionText === tempReflectionText) return;
    removeLatestAddendum("Reflect", state.toolbox.tempReflectData.id);
    addAddendumToCards(reflection, "Reflect", state.toolbox.tempReflectData.id, -1);
  }

  function removeLatestAddendum(toolName, cardId) {
    const card = getCard(null, null, cardId);
    if (!card) return;

    const type = toolName.toLowerCase();
    const typeLines = {
      "motive": "Motive",
      "reflect": "Thoughts"
    }
    const typeLine = typeLines[type];

    state.toolbox[type + "Log"]?.[card.id]?.pop();

    const lines = card.entry.split("\n");

    for(let i = lines.length - 1; i >= 0; i--){
      if(lines[i].match(BEFORE_COLON_REGEX)[0].trim().endsWith(typeLine)){
        lines.splice(i, 1);
        break;
      }
    }

    card.entry = lines.join("\n");
  }

  function addAddendumToCards(addendum, toolName, cardId, continueOffset = 0) {
    const type = toolName.toLowerCase();
    const typeLog = type + "Log"
    state.toolbox[typeLog] ??= {};
    const sym = Tool.getSym(toolName);
    
    if (!addendum) return;
    
    const parts = addendum.split(":");

    if(parts.length < 2) return;

    const name = parts[0].trim();
    const addendumText = parts.slice(1).join(":").trim();

    const card = cardId ? getCard(null, null, cardId) : null;

    const isPrompt = isPromptCard(card);
    const typeLines = {
      "motive": "Motive",
      "reflect": "Thoughts"
    }
    const typeLine = typeLines[type];

    if (card) {
      let endingBracket = false;
      if (!isPrompt && card.entry.endsWith("\n}")) {
        endingBracket = true;
        card.entry = card.entry.slice(0, -2);
      };

      if (!card.entry.includes(addendumText)) {
        const addendumLog = state.toolbox[typeLog][card.id] || [];
        addendumLog.push(continueCount() + continueOffset);
        
        card.entry = card.entry.replaceAll(`Current ${typeLine}:`, `Prior ${typeLine}:`);

        const cap = Settings.getValue("Tool", toolName + " Cap");
        if (cap) {
          const lines = card.entry.split("\n");
          let count = 0;
          for (let i = lines.length - 1; i >= 0; i--) {
            if(lines[i].replace("> ", "").trim().startsWith(`Prior ${typeLine}:`)) {
              count++;
              if (count >= cap) {
                 lines[i] = "!!!";
                 addendumLog.shift();
              }
            };
          };
          card.entry = lines.filter(l => l !== "!!!").join("\n");
        };
        
        const addendumLine = `${isPrompt ? "> " : ""}Current ${typeLine}: ${addendumText}`;

        card.entry += `\n${addendumLine}`;

        if (endingBracket) card.entry += "\n}";

        state.toolbox[typeLog][card.id] = addendumLog;
      } 
      return;
    }
  }
 
  function removeFaded(type) {
    const typeLog = type + "Log"
    state.toolbox[typeLog] ??= {};
    const loggedCards = Object.keys(state.toolbox[typeLog]);
    if (loggedCards.length < 1) return;
    const upperType = type[0].toUpperCase() + type.slice(1);
    const fade = Settings.getValue("Tool", upperType + " Fade");

    if (fade < 1) return;
    const typeLines = {
      "motive": "Motive",
      "reflect": "Thoughts"
    }
    loggedCards.forEach(id => {
      const addendumLog = [...state.toolbox[typeLog][id]];
      if (isActuallyNaN(addendumLog[0])) return;

      const card = storyCards.find(c => c.id === id);
      if(!card)return;

      const count = continueCount();
      
      addendumLog.forEach(x => {
        if (x + fade < count) {
          const lines = card.entry.split("\n");
          const typeLine = typeLines[type];
          const idx = lines.findIndex(l => l.match(BEFORE_COLON_REGEX)[0]?.endsWith(typeLine));
          if(idx >= 0)
            card.entry = [...lines.slice(0, idx), ...lines.slice(idx + 1)].join("\n");
          state.toolbox[typeLog][id].shift();
        }
      });
    })
  }

  function getCardTypeOption(options) {
    return [...options].reverse().find(o => o.startsWith("t="))?.slice(2).trim() || "";
  }

  function createsStoryCard(options) {
    const format = [...options].reverse().find(o => o === "s" || o === "p");
    return format ? format === "s" : !Settings.getValue("Tool", "Prompt Cards");
  }

  function isCardTemplate(card) {
    const type = card.type.trim();
    return type.toLowerCase() === "template" || LEGACY_TEMPLATE_TYPE.test(type);
  }

  function migrateCardTemplates() {
    for (const card of storyCards) {
      const category = card.type.trim().match(LEGACY_TEMPLATE_TYPE)?.[1];
      if (!category) continue;
      card.description = [`Prompt Category: ${category}`, card.description].filter(Boolean).join("\n\n");
      card.type = "Template";
    }
  }

  function installCardTemplates() {
    const defaults = [
      ["🧍 Character", "Character", "> Name: This character's name.\n> Location: The region or location this character can typically be found. Use one that has already been generated if it makes sense. Just include the name.\n> Gender: This character's gender identity. Just the identity.\n> Background: Describe the aspects of this person's history that have shaped them, such as profession or upbringing. Size: 20\n> Appearance: Describe what someone sees when they look at this character. Include the character's age (or approximate age if unknown). Size: 60\n> Personality: Describe how this person behaves. Size: 20", "Used to create characters."],
      ["👫 Relationship", "Character", "> Type: Name the type of relationship this is. Just include the name.\n> Between: List the names of the people this relationship is between. Just include the names.\n> Nature: Describe the nature of this relationship: how it is expressed, how it affects those involved. Size: 50\n> History: Describe how this relationship was first formed, and how it has changed over time. Size: 40\n\n> Special Instructions: When possible, create a relationship between named characters that already have components. Ignore this instruction if there is a request for a specific relationship or a relatonship between specific characters.", "How the associated characters relate to one-another."],
      ["🛡️ Class", "World", "> Name: The name of the class. Just include the name.\n> Description: Describe this class and its role in the world. Size: 25\n> Requirements: Describe the prerequisites or conditions for entering this class. Size: 25\n> Passive Features: What benefits does having this class provide, all the time? Size: 50\n> Active Features: What does this class allow one to do? Size: 50\n\n> Special Instructions: Describe the class as an independent element of the world, without assigning it to a specific character.", "Details about a class as an element of the world."],
      ["🧰 Profession", "World", "> Name: The name of the profession. Just include the name.\n> Description: Describe what role this profession serves in the world. Size: 25\n> Responsibilities: Describe the work people in this profession are expected to do. Size: 25\n> Requirements: Describe the training, qualifications, or conditions needed to enter the profession. Size: 20\n> Skills: Describe the practical skills used in this profession. Size: 25\n> Social Status: Describe how the profession is regarded and what influence or privileges it carries. Size: 20", "Details about a profession as an element of the world."],
      ["🗺️ Region", "World", "> Name: The region's proper name, and only the name. \n> Within: The world or region this region is located within. Use one that has already been generated if it makes sense. Just include the name.\n> Description: Describe the look and feel of the place. What is it like to be here?. Size: 50\n> Geography: Describe the terrain, climate, and significant natural features of the region. Size: 25\n> Government: Describe who governs the region and how authority is organized, if applicable. Size: 20\n> Occupants: Describe the people of the region and what makes them unique. This can describe animals or monsters instead if the region is wilderness, or it can be \"None\" if the region is truly uninhabited. Size: 20\n> History: Include one or two significant past events that shape the region today. Size: 30\n\n> Special Instructions: A region can be a continent, country, state, county, city, or district. If the story takes place on Earth, it might be a real place.", "Details about a broader area."],
      ["🏡 Location", "World", "> Name: The location's name, and only the name. \n> Within: The region or location this location is within. Use one that has already been generated if it makes sense. Just include the name.\n> Appearance: Describe what the location looks and sounds like. Size: 50\n> Features: Describe the most significant or interesting features of this location. Include any hazards. Size: 50\n\n> Special Instructions: A location can be a house, a building, a large vehicle, or a natural space. If the story takes place on Earth, it might be a real place.", "Details about a specific place."],
      ["👑 Faction", "World", "> Name: The faction's proper name, and only the name. \n> Where: The world, region, or location this faction is based in. Use an existing component if one makes sense. Just include the name.\n> Identity: How does this faction view itself? How does it sell itself to others? Size: 35\n> Members: Who are the people that comprise this faction? Size: 20\n> Leadership: Identify who leads the faction and how leaders gain or hold authority. Size: 20\n> Goals: Describe the faction's main aims and immediate priorities. Size: 25\n> Structure: Describe its organization and divisions, including how members coordinate. Size: 25\n> Features:  What is special, unique, useful, or interesting about this faction? Size: 35\n\n> Special Instructions: A faction can be any grouping of people with a shared goal and identity. Factions can range in size from a small social group, to a guild, to a political party, to an entire nation.", "Details about a group of people."],
      ["👹 Species", "World", "> Name: The name of this species, and Just include the name. \n> Where: The world, region, or location this species can be predominantly found.  Use one that has already been generated if it makes sense. Just include the name.\n> Appearance: Describe what a typical example of this species looks like, and the range of appearances they can have. Size: 50\n> Behavior: Describe how this species usually behave.s Size: 25\n> Features: Describe what capabilities this species has and what makes them unique. Size: 30\n\n> Special Instructions: A species can be a humanoid species, an animal, a monster, etc.", "Details about a specific species."],
      ["🔮 Magic", "World", "> Name: The name of this magical ability, discipline, or branch of magic.\n> Principles: Describe how this magical ability, discipline, or branch of magic works. Size: 30\n> Capabilities: Describe what it can achieve and how it is typically used. Size: 30\n> Requirements: Describe what is needed to learn, activate, build, or use it, as appropriate. Size: 30\n> Limitations: Describe what it cannot do and what limits its effectiveness. Size: 20", "Details about a specific magical ability, discipline, or branch of magic."],
      ["🤖 Technology", "World", "> Name: The name of this technology.\n> Principles: Describe how this technology works. Size: 30\n> Capabilities: Describe what it can achieve and how it is typically used. Size: 30\n> Requirements: Describe what is needed to learn, activate, build, or use it, as appropriate. Size: 30\n> Limitations: Describe what it cannot do and what limits its effectiveness. Size: 20", "Details about a specific technology."],
      ["📜 Lore", "World", "> Name: The topic of this lore. Just include the name of the topic.\n> Where: The world, region, or location the topic is in. Use one that has already been generated if it makes sense. Just include the name.\n> Details: Describe what is interesting, significant, or plot-relevant about the topic. Who knows this lore? Is it a rumor or a verifiable fact? How does it relate to the world at large? Size: 100\n\n> Special Instructions:  Lore can be any person, place, object, or event that is historically and/or culturally significant enough for people to tell stories about it.", "A specific piece of knowledge tied to the world."],
      ["🎁 Item", "World", "> Name: The name of the item.\n> Where: The character who owns this item or the region or location this item is at. Use one that has already been generated if it makes sense. Just include the name.\n> Appearance: Describe what the item looks like. Size: 30 \n> Details: Describe what makes the item special, useful, or valuable. Size: 30\n> History: Include key details from item's past, whether it has been used for anything significant, owned by someone important, or created in a unique way. Size: 25", "Details about a specific object."],
      ["🎉 Event", "World", "> Name: What is the name of this event? It doesn't need to be a proper name.\n> Where: Where did this event occur? A specific place name. Use an existing Region or Location name if they make sense.\n> When: When did this event occur? A specific date works, but is not necessary.\n> Who: Who was involved in this event? A list of participants or \"None\" if no people were involved.\n> What: What happened? Why is it important? Size: 75", "Details about a specific occurrence."],
      ["🦄 Quest", "World", "> Name: What is the name of this quest? It doesn't need to be a proper name.\n> Location: Where does this quest start? Just include the name.\n> Giver: Who is offering this quest? Just include the name.\n> Reward: What is being offered for completing the quest? Size: 15\n> Task: What must be done to complete this quest? Size: 75", "Details about a task and its rewards."]
    ];
    const existing = new Set(storyCards.filter(isCardTemplate).map(c => deSymbol(c.title).toLowerCase()));
    for (const [title, category, entry, notes] of defaults) {
      if (!existing.has(deSymbol(title).toLowerCase())) {
        newCard(title, "Template", entry, `Prompt Category: ${category}\n\n${notes}`);
      }
    }
  }

  function getCardTemplate(type) {
    const card = storyCards.find(c => isCardTemplate(c) && deSymbol(c.title).toLowerCase() === type);
    if (!card) return null;

    const fields = [];
    const special = [];
    for (const line of card.entry.split("\n")) {
      const field = line.match(/^\s*>?\s*([^:]+):\s*(.*?)\s*$/);
      if (!field) continue;
      const name = field[1].trim();
      if (type === "character" && name.toLowerCase() === "role") continue;
      const instructions = field[2];
      if (/^Special Instructions$/i.test(name)) {
        special.push(instructions);
        continue;
      }
      const size = instructions.match(/(?:^|\s)Size:\s*(\d+)\s*$/i);
      const guidance = size ? instructions.slice(0, size.index).trim() : instructions;
      fields.push({
        name,
        guidance,
        size: size?.[1],
        dynamic: /!\{[^{}]+\}/.test(name)
      });
    }

    if (!fields.length) return null;
    const category = card.description?.match(TEMPLATE_PROMPT_CATEGORY)?.[1] ?? "World";
    return {
      name: deSymbol(card.title),
      symbol: getSymbolFromTitle(card.title),
      category: category[0].toUpperCase() + category.slice(1).toLowerCase(),
      fields,
      special
    };
  }

  function getTemplatedCardPrompt(template, topic, instructions) {
    const fields = template.fields.map(field => {
      const name = field.name.replace(/!\{([^{}]+)\}/g, (_, label) => "${" + label + "}");
      const guidance = field.guidance.replace(/!\{([^{}]+)\}/g, "$1");
      return name + ": ${" + guidance + (field.size ? " Target: about " + field.size + " words." : "") + "}";
    });
    const existing = storyCards.filter(c => !isCardTemplate(c) && !isSimpleCalendarCard(c) && !["Settings", "Schedule"].includes(c.type))
      .map(c => deSymbol(c.title)).join(", ");
    return `# AI Instructions
## Role: Encyclopedia Entry Writer
## Directive: Write a lore entry for the requested topic using the ${template.name} template. Create believable lore that fits the established world. Keep known facts consistent.
## Requested Topic: ${topic}.${instructions ? "\n## Instructions: " + instructions : ""}
## Formatting: Write in third-person, present tense, unless describing past events. Fill in each applicable field as a single Key: Value line. Keep the literal field names. Use a concise title. Do not copy instructions or duplicate keys.
## Word Count: Complete the entry within ${Tool.OUTPUT_SIZE} words. Field word counts are targets within this total.${template.special.length ? "\n## Special Instructions: " + template.special.join(" ") : ""}${template.fields.some(f => f.dynamic) ? "\n## Dynamic fields: Replace each placeholder in a field name with a concrete name. Generate a separate line for each relevant entry with a distinct key." : ""}${existing ? "\n## Already-Existing Entries (BANNED TOPICS): " + existing : ""}
## Template:
Title: \${The name or short title of this topic.}
${fields.join("\n")}`;
  }

  function generatedCharacterStatus(card) {
    const [, , status] = partsFromTitle(deSymbol(card?.title));
    if (status.toLowerCase() === "protagonist") return "Protagonist";
    if (status.toLowerCase() === "supporting character") return "Supporting Character";
    const hasCharacterPromptOrProtagonist = storyCards.some(other => {
      if (other === card) return false;
      const [, type, subtype] = partsFromTitle(deSymbol(other.title));
      return type.toLowerCase() === "character"
        && (isPromptCard(other) || subtype.toLowerCase() === "protagonist");
    });
    return hasCharacterPromptOrProtagonist ? "Supporting Character" : "Protagonist";
  }

  function getCardDataFromText(text, isStoryCard, typed, existingCard, readBareTriggers = !typed?.templated) {
    const lines = text.replaceAll("*", "").split("\n").map(l => l.trim().replace(/^>\s*/, ""))
      .filter(l => l && ![...state.toolbox.basicFilters, Tool.getSym("Card"), "```"].some(f => l.startsWith(f)));
    const take = key => {
      const index = lines.findIndex(l => l.toLowerCase().startsWith(key.toLowerCase() + ":"));
      return index < 0 ? "" : lines.splice(index, 1)[0].slice(key.length + 1).trim();
    };

    const isCharacter = typed?.templated && typed.name.toLowerCase() === "character";
    const titleField = take("Title");
    const baseTitle = isCharacter ? titleField.replace(/\s+-\s+Character(?:\s+\(.*\))?$/i, "").trim() : titleField;
    if (!isCardFieldValue(baseTitle)) return null;
    const category = typed?.category || take("Category") || "Uncategorized";
    const subtype = typed?.name || take("Type");
    const triggers = readBareTriggers ? take("Triggers") : "";
    // Type and Category can be real template fields, such as Relationship's Type.
    if (typed && !typed.templated) take("Type");
    const fields = [];
    let field;
    const saveField = () => {
      if (!field || !isCardFieldValue(field.value)) return;
      fields.push(`${field.label}: ${field.value}`);
    };
    for (const line of lines) {
      const match = line.match(/^([^:]+):\s*(.*)$/);
      if (!match) {
        if (field && !/^[{}]$/.test(line)) field.value = [field.value, line].filter(Boolean).join(" ");
        continue;
      }
      saveField();
      field = null;
      const label = match[1].trim();
      const lower = label.toLowerCase();
      if (lower === "title" || lower === "special instructions" || (isCharacter && lower === "role")) continue;
      if (["category", "type", "triggers"].includes(lower)
          && (!typed?.templated || (typed.loreMetadata && !typed.loreMetadata.includes(lower)))) continue;
      if (readBareTriggers && lower === "triggers") continue;
      if (/[\p{L}\p{N}]/u.test(label) && !/[!$]\{[^{}]*\}/.test(label)) field = {label, value: match[2].trim()};
    }
    saveField();
    if (!fields.length) return null;
    const symbolKey = subtype?.toLowerCase();
    const symbol = typed?.symbol || (Object.hasOwn(state.toolbox.cardSymbols, symbolKey) ? state.toolbox.cardSymbols[symbolKey] : "");
    const characterTitle = isCharacter && `${baseTitle} - Character (${generatedCharacterStatus(existingCard)})`;
    const title = (!typed || !isStoryCard) && subtype
      ? (symbol ? symbol + " " : "") + (characterTitle || baseTitle + " - " + subtype)
      : characterTitle || baseTitle;
    const kind = typed?.name || category;
    const type = isStoryCard
      ? state.toolbox.defaultCardTypes.includes(kind.toLowerCase()) ? kind.toLowerCase() : kind
      : `Prompt - ${category}`;

    let entry;
    if (isStoryCard) {
      const heading = characterTitle || title + " - " + type[0].toUpperCase() + type.slice(1);
      entry = `{\n${heading}\n${fields.join("\n")}\n}`;
    } else {
      entry = fields.map(field => "> " + field).join("\n");
    }

    return {
      title, type, entry, baseTitle, triggers,
      description: isStoryCard ? "" : state.toolbox.promptDescription
    };
  }

  function isCardFieldValue(text) {
    return /[\p{L}\p{N}\p{S}]/u.test(text)
      && !/^(?:[!$]\{[^{}]*\}|<[^<>]*>)$/.test(text.trim());
  }

  function finishCardOutput() {
    const command = Command.getActive();
    const isStoryCard = createsStoryCard(command.options);
    const requestedType = getCardTypeOption(command.options);
    const template = requestedType && getCardTemplate(requestedType);
    const typed = template
      ? {
        name: template.name, category: template.category, symbol: template.symbol, templated: true,
        loreMetadata: ["category", "type", "triggers"].filter(key =>
          template.fields.some(field => field.dynamic || field.name.toLowerCase() === key))
      }
      : requestedType ? {
        name: state.toolbox.cardTypes.find(type => type.toLowerCase() === requestedType)
          || requestedType.replace(/(^|\s)\p{L}/gu, letter => letter.toUpperCase())
      } : null;
    const previous = state.toolbox.tempCardData;
    const flags = JSON.stringify(command.options);
    const sameOutput = previous?.outputIndex == null
      ? previous?.count === continueCount()
      : previous.outputIndex === totalActionCount();
    const replacesCard = sameOutput && previous?.request === command.request
      && (previous.flags === flags || previous.flags === undefined);
    const previousCard = replacesCard ? getCard(null, null, previous.id) : null;
    const data = getCardDataFromText(globalThis.text, isStoryCard, typed, previousCard);

    if (!data) {
      globalThis.text = "⚠️ The model returned an incomplete card. Retry to generate it again.\n" + globalThis.text;
      return;
    }

    const triggers = isStoryCard
      ? data.triggers || getKeys(typed ? data.baseTitle : data.title, Settings.getValue("Tool", "Full-Title Triggers")).trim()
      : "";

    const card = newCard(data.title, data.type, data.entry, data.description, triggers);
    if (replacesCard) {
      preservePromptRestrictionOnRetry(previous.id, card.id);
      removeCard(null, null, previous.id);
    }

    state.toolbox.tempCardData = {id: card.id, outputIndex: totalActionCount(), request: command.request, flags, typed, separateTriggers: true};

    const reminder = Settings.getValue("Tool", "Reminder Text")
      ? "\n📝 Undo keeps the card. Retry replaces it. Edit this output, then take an action to apply your edits."
      : "";
    const body = globalThis.text.split("\n").filter(line =>
      !/^\s*🎴 (?:Story Card or Prompt Card\?|Card Triggers:)/i.test(line)
      && (typed?.templated || !/^\s*(?:>\s*)?(?:\*\*)?Triggers(?:\*\*)?:/i.test(line))
    ).join("\n").trim();
    const keyLine = isStoryCard ? "\n🎴 Card Triggers: " + triggers : "";
    globalThis.text = `🎴 Story Card or Prompt Card? (S/P): ${isStoryCard ? "S" : "P"}${keyLine}${reminder}\n${body}`;
    updatePromptSequenceCard();
  }

  function cardContinue() {
    const saved = state.toolbox.tempCardData;
    const text = latestToolOutput(saved);
    const format = text?.match(/^\s*🎴 Story Card or Prompt Card\? \(S\/P\):\s*([sp])\s*$/im)?.[1];
    if (!format) return;

    const isStoryCard = format.toLowerCase() === "s";
    const legacy = !saved.separateTriggers;
    const card = getCard(null, null, saved.id);
    if (!card) return;
    const data = getCardDataFromText(text, isStoryCard, saved.typed, card, legacy);
    if (!data) return;

    card.title = data.title;
    card.type = data.type;
    card.entry = data.entry;
    card.description = data.description;
    const keys = legacy ? data.triggers : text.match(/^[ \t]*🎴 Card Triggers:[ \t]*(.*)$/im)?.[1].trim();
    card.keys = isStoryCard
      ? keys || getKeys(saved.typed ? data.baseTitle : data.title, Settings.getValue("Tool", "Full-Title Triggers")).trim()
      : "";
    updatePromptSequenceCard();
  }

  function updateToolCard(card, text) {
    if (!card || !text) return;

    const concatLines = (lines) => {
      const fl = [...lines];
      let idx = fl.findIndex(l => isKeyValue(l)) + 1;
      if (idx <= 0) return [`Entry: ${fl.join(" ")}`];

      while (idx < fl.length) {
        if (!isKeyValue(fl[idx])) {
          fl[idx - 1] += " " + fl[idx].trim();
          fl.splice(idx, 1);
          continue;
        };
        idx++;
      };

      return fl.filter(Boolean);
    };
    
    let lines = concatLines(text
      .split("\n")
      .map(l => l.trim())
      .filter(l => l
        && ![...state.toolbox.basicFilters, Tool.getSym("Update")].some(f=>l.trim().startsWith(f))
      ))

    const title = lines.find(l => l.startsWith("Title:"))?.slice(6).trim();
    if (!title) return;

    lines = lines.filter(l => !l.trim().startsWith("Title:"));
    
    const isPrompt = isPromptCard(card);
    const [entry, mind] = trimEntry(card.entry);
    const entryLines = concatLines(entry.split("\n"));
    lines.forEach((l, i) => {
      if (!l.slice(0,40).includes(":")) return;
      const start = l.match(BEFORE_COLON_REGEX)[0];
      const idx = entryLines.findIndex(m => m?.trim().startsWith(start + ":"));
      if (idx < 0) {
        entryLines.push(l);
        return;
      };
      entryLines[idx] = lines[i];
    });
    
    card.entry = wrapEntry(isPrompt, entryLines.join("\n") + "\n" + mind);

    const titleDesymbolIdx = card.title.indexOf(deSymbol(card.title)[0]);
    card.title = card.title.slice(0, titleDesymbolIdx) + title;
  }

  function restoreTempCard(){
    if (!state.toolbox.tempUpdateData) return;

    const card = getCard(null, null, state.toolbox.tempUpdateData.data.id);
    const data = state.toolbox.tempUpdateData.data;
    if (!card) return;

    card.title = data.title;
    card.type = data.type;
    card.entry = data.entry;
  }

  function finishUpdateOutput() {
    const card = getCard(null, null, state.toolbox.updateCardId);
    state.toolbox.updateCardId = null;
    if (!card) {
      globalThis.text = "No matching card to update.";
      return;
    }

    const previous = state.toolbox.tempUpdateData;
    const sameOutput = previous?.outputIndex == null
      ? previous?.count === continueCount()
      : previous.outputIndex === totalActionCount();
    if (sameOutput && previous.data.id === card.id)
      restoreTempCard();

    state.toolbox.tempUpdateData = {
      data: {
        id: card.id,
        title: card.title,
        type: card.type,
        entry: card.entry
      },
      outputIndex: totalActionCount()
    }

    let text = globalThis.text
      .trim()
      .replace(/^\{/, "")
      .replace(/\}$/, "")
      .trim();

    if (text.startsWith(deSymbol(card.title))) text = text.replace(deSymbol(card.title), "");

    text = `\nTitle: ${deSymbol(card.title)}\n` 
      + text
        .split("\n")
        .map(l => l.trim())
        .filter(Boolean)
        .map(l => l.replace(/^"([^"]+)":\s*/, "$1: ").replace(/^([^:]+):\s*"(.*)"\s*,?$/, '$1: $2'))
        .join("\n");
    
    globalThis.text = `${Tool.getSym("update")} Update or Restore? (U/R): U${Settings.getValue("Tool", "Reminder Text") ?`
📝 ${card.title} has been updated with the text below
📝 If you Undo, the updates will be saved
📝 If you Retry, new updates will be generated and applied
📝 If you want to edit the update, change the text below and take a forward action (Do, Say, Continue). The card will be updated with the edited text.
📝 If you want to restore the original card, change U to R on the ${Tool.getSym("update")} line above and take a forward action` :""}
${text}`;

      updateToolCard(card, text);
  }

  function updateContinue() {
    const saved = state.toolbox.tempUpdateData;
    const text = latestToolOutput(saved);
    const mode = text?.match(/^\s*🔄 Update or Restore\? \(U\/R\):\s*([ur])\s*$/im)?.[1]?.toLowerCase();
    if (!mode) return;
    
    restoreTempCard();
    if (mode === "u") updateToolCard(getCard(null, null, saved.data.id), text);
  }

  function wrapEntry(isPrompt, entry) {
    if (isPrompt) return entry.split("\n").map(l => l ? `> ${l}` : "").join("\n");
    return `{\n${entry}\n}`;
  }

  function getNewProtagonist(output) {
    if (!output) return null;
    const marker = output.text.match(/^\s*(?:📅 )?👤 (?:New )?Protagonist: (.+)$/im)?.[1];
    if (marker) return marker.trim().toLowerCase();
    if (!output.text.includes(state.toolbox.visibilitySym)) return null;
    const offset = history.length - history.lastIndexOf(output);
    const command = Command.fromHistory(offset);
    return command?.tool.name === "Protagonist" ? command.request.toLowerCase() : null;
  }

  function getCharacterCardName(card) {
    const title = deSymbol(card.title);
    return partsFromTitle(title)[0] || title.split(" - ")[0].trim();
  }

  function findProtagonistCard(request) {
    const matches = card => {
      const type = partsFromTitle(deSymbol(card.title))[1].toLowerCase();
      return type === "character" || type === request;
    };
    if (request === "random") return nearestCardMatch(request, matches);
    return storyCards.find(card => !isSimpleCalendarCard(card) && matches(card)
      && getCharacterCardName(card).toLowerCase() === request)
      ?? nearestCardMatch(request, matches);
  }

  function selectProtagonist(request) {
    const key = request.toLowerCase();
    const outputIndex = totalActionCount();
    const pending = state.toolbox.pendingProtagonistSwitch;
    const saved = pending?.request === key && pending.outputIndex === outputIndex
      && pending.cardId != null ? getCard(null, null, pending.cardId) : null;
    const card = saved ?? findProtagonistCard(key);
    // Retry can run after a later Context hook has already applied the new protagonist.
    const previousName = saved && Object.hasOwn(pending, "previousName") ? pending.previousName : getProtagonist(null);
    const cardName = card ? getCharacterCardName(card) : null;
    const name = cardName || request;
    const changed = name.toLowerCase() !== previousName?.toLowerCase();
    const notice = changed && previousName && cardName
      ? `[The protagonist has changed from ${previousName} to ${cardName}. Continue the story from ${cardName}'s perspective.]`
      : "";
    state.toolbox.pendingProtagonistSwitch = { request: key, outputIndex, cardId: card?.id, previousName, notice };
    return { name, cardName, changed, notice };
  }

  function setProtagonist(){
    const latest = latestContinue();
    const newProtagonist = getNewProtagonist(latest);
    const lastSwitch = state.toolbox.lastProtagonistSwitch;
    const selected = lastSwitch?.request === newProtagonist && latestToolOutput(lastSwitch)
      && lastSwitch.cardId != null ? getCard(null, null, lastSwitch.cardId) : null;
    const newProtagCard = selected ?? findProtagonistCard(newProtagonist);
    
    for (let c of storyCards){
      const [name, type, subtype] = partsFromTitle(deSymbol(c.title));
      if (type.toLowerCase() === "character" && subtype.toLowerCase() === "protagonist"){
        const oldTitle = c.title;
        c.title = c.title.replace(/\(protagonist\)\s*$/i, "(Supporting Character)");
        if (isPromptCard(c)) {
          c.entry = c.entry.replace(/\(protagonist\)/gi, "(Supporting Character)");
        } else {
          const lines = c.entry.split("\n");
          if (deSymbol(lines[1]) === deSymbol(oldTitle)) {
            lines[1] = deSymbol(c.title);
            c.entry = lines.join("\n");
          }
        }
      };
    };

    if (newProtagCard) {
      const name = getCharacterCardName(newProtagCard);
      const symbol = getSymbolFromTitle(newProtagCard.title);
      const heading = name + " - Character (Protagonist)";
      newProtagCard.title = symbol ? symbol + " " + heading : heading;
      if (!isPromptCard(newProtagCard)) {
        const lines = newProtagCard.entry.split("\n");
        if (
          lines[1]?.trim().toLowerCase() === newProtagonist
          || lines[1]?.toLowerCase().includes(" - character")
        ) {
          lines[1] = heading;
          newProtagCard.entry = lines.join("\n");
        }
      }
    }

    PROTAGONIST = getProtagonist();
    updatePromptSequenceCard();
  }

  function parseJSONStringToCardTemplate(string){
    const templates = [];
    const lines = string.replaceAll('\\"', "&^%" ).replaceAll('",', "").replaceAll('"', "").replaceAll("&^%", '"').split("   ").map(l => l.trim());
    const finishTemplate = (template) => {
      if(template.entry.length > 0) {
        if (template.keys) {
          template.entry = template.entry.join("\n");
        } else {
          template.entry = template.entry.map(l => `> ${l}`).join("\n");
        }
        templates.push(template);
      }
    }

    let template = { entry: [] };

    lines.forEach((l,i) => {
      if (l === "},"){
        finishTemplate(template);
        template = { entry: [] };
        return;
      };

      const parts = l.split(":");
      if (parts.length < 2) return;

      if (parts[0].toLowerCase() === "component") {
        template.component = parts.slice(1).join(":").trim();
        return;
      };

      if (parts[0].toLowerCase() === "component type") {
        template.componentType = parts.slice(1).join(":").trim();
        return;
      };

      if (parts[0].toLowerCase() === "triggers") {
        template.keys = parts.slice(1).join(":").trim();
        return;
      };

      template.entry.push(`${parts[0]}: ${parts.slice(1).join(":").trim()}`);
    });

    finishTemplate(template);
    return templates;
  }

  function getKeys(str, isNarrow){
    if(isNarrow) {
      if (!str || typeof str !== "string") return;
      return `${str} , ${str}, ${str} ,${str}`
    } else {
      const shortWords = [
        "a", "an", "and", "are", "as", "at", "be", "by", "for", "from",
        "has", "he", "in", "is", "it", "its", "of", "on", "that", "the",
        "to", "was", "were", "with"
      ]

      return str
          .toLowerCase()
          .split(" ")
          .filter(Boolean)
          .filter(w => !shortWords.some(s=>s === w))
          .reduce((agg, w) => {
            agg.push(w + " ");
            agg.push(" " + w);
            agg.push(" " + w + " ");
            agg.push(w);
            return agg;
          },[])
          .join(",");
    }
  }

  function replaceDoubleLineBreaks(text){
    return text.replaceAll("\n\n", "\n");
  }

  function unPunc(str){
    if (!str) return str;
    return str.replace(/[.,!?;:\-]$/, '');
  }

  function setIdeasChoice() {
    const choice = Command.fromInput(globalThis.text)?.input.match(/^:([1-4])/)?.[1];
    globalThis.text = toolboxIdeaChoice(choice);
  }

  function updateSchedule(reset){
    const card = getCard("Tool Schedule", "Schedule");

    if (!card) return;

    const lines = card.entry.split("\n");

    const firstTool = lines.findIndex(l => l.includes("Tool:"));
    if (firstTool < 0) return;

    const count = continueCount();

    const commands = lines
    .slice(firstTool)
    .filter(l=>l.includes("Tool:"))
    .map(l => {
      let rate = parseInt(l.match(/Rate:\s*(-?\d+)/)?.[1]);
      if (isActuallyNaN(rate) || rate <= 0) rate = 20;

      let start = parseInt(l.match(/Start:\s*(-?\d+)/)?.[1]);
      
      if (isActuallyNaN(start)) start = 0;

      if (!l.includes("Timer:")) l = [l.split(" - ")[0], `Timer: ${rate}`, ...l.split(" - ").slice(1)].join(" - ");

      let timer = parseInt(l.match(/Timer:\s*(-?\d+)/)?.[1]);

      if (reset) start = 0;

      timer = timer < 0
        ? rate
        : (count <= start)
          ? start - count
          : (rate - ((count - start) % rate)) % rate;

      return l.replace(/Rate:\s*-?\d+/i, "Rate: " + rate).replace(/Timer:\s*-?\d+/i, "Timer: " + timer).replace(/Start:\s*-?\d+/, "Start: " + start);
    })
    .sort((a, b) => {
      let aTimer = parseInt(a.match(/Timer:\s*(-?\d+)/)?.[1]);
      if (isActuallyNaN(aTimer)) aTimer = 999;

      let bTimer = parseInt(b.match(/Timer:\s*(-?\d+)/)?.[1]);
      if (isActuallyNaN(bTimer)) bTimer = 999; 

      return aTimer - bTimer;
    });
    card.entry = [...lines.slice(0, firstTool), ...commands].join("\n");
  }

  function estimatePromptSize(){
    const visible = new Set(getPromptSequence(false));
    return storyCards.filter(c => visible.has(c.id)).reduce((acc, c) => acc + c.title.length + c.entry.length, 0);
  }

  function assembleFloatingPrompt(sequence = getPromptSequence()) {
    const includePersonfication = Settings.getValue("Context", "Advanced Personification");
    const hideOpening = Settings.getValue("Hidden", "Dynamic Opening");
    const visible = new Set(sequence);
    return `# Prompt Components
${storyCards
    .filter(c => visible.has(c.id) && !isCardHidden(c))
    .map(c => {
      let added = "";
      if (c.type.toLowerCase().includes(" - character") && c.title.toLowerCase().includes(" - character")) {
        const name = c.entry
          .split("\n")
          .find(l=>l.includes("Name:"))
          ?.match(AFTER_COLON_REGEX)[0]
          ?.trim()
          || deSymbol(c.title
            .split(" - ")[0])
          || "this character";
        
        if (includePersonfication) added = "\n" + actorText(name);
      };
      return `"${deSymbol(c.title)}": {\n${c.entry
        .split("\n")
        .map(l=> l.trim().startsWith("> ") ? l.trim().slice(2) : l.trim())
        .filter(l => {
          if (!isKeyValue(l)) return false;
          
          const firstPart = l.match(BEFORE_COLON_REGEX)[0];
          if (hideOpening && firstPart.toLowerCase() === "opening circumstances") {
            return false;
          }
          
          return true;
        })
        .map(l=>{
          const parts = l.split(":");
          if (parts.length < 2) return "";  
          return `"${parts[0].trim()}": "${parts.slice(1).join(":").trim()}"`}).join(",\n")}\n}${added}`;
        }).join("\n\n")}`
  }

  function getFilters() {
    const filters = ["⛔", "🧰"];
    Tool.TOOLS.forEach(t => filters.push(t.sym));
    return filters;
  }

  function getBreakPoint(lines, startingLineCount) {
    const difference = Math.max(lines.length - startingLineCount, 0);
    const target = Math.max(Settings.getValue("Context", "Prompt Depth"), 0) + difference;
    let point = 0;
    let count = 0;
    let canEnd = true;
    let primed = false;
    for (let i = lines.length - 1; i >= 0; i--) {
      if (count >= target && canEnd) break;
      point++;
      const trim = lines[i].trim();
      if (trim === "---" && primed) canEnd = true;
      if (trim === "[A brief aside:]") primed = true;
      if (trim === "[Resume the story using the same narrative perspective and tense it was using before the aside.]") canEnd = false;
      if (trim) count++;
    };

    return Math.max(lines.length - 1 - point, 0);
  }

  function getFilteredLinesFromHistory(filterBySum, positions) {
    let start = 0;
    let idx = 0;
    let sum = 0;
    if (filterBySum) {
      for (let i = history.length - 1; i >= 0; i--){
        if (sum >= state.toolbox.maxChars) break;
        sum += history[i].text.length;
        idx = i;
      };
    }
    start = Math.max(start, idx - 10);

    const filters = [...state.toolbox.basicFilters, "Recent Story:", ...getFilters()];
    const sceneInstructionFadeDistance = Settings.getValue("Tool", "Scene Instruction Fade");

    let sceneInstructionFadePoint = history.length - 1;
    if (sceneInstructionFadeDistance >= 1) {
      let continueCount = 0;
      for (let i = history.length - 1; i >= 0; i--){
        if (history[i].type === "continue"){
          sceneInstructionFadePoint = i;
          continueCount++;
          if (continueCount > sceneInstructionFadeDistance) break;
        }
      }
  }
    const firstAction = Math.max(0, totalActionCount() - history.length);
    return history.slice(start)
      .map((h, i) => {
        const previous = h.type === "continue" ? history[start + i - 1]?.text : "";
        const storyText = calendarStoryText(h.text, previous);
        const sourceLength = storyText.split("\n").length;
        const lines = storyText.split("\n").map(l => l.trim()).filter(Boolean);
        if (
          h.type === "continue"
          && lines.length >= 2
          && lines.some(l =>l.startsWith(state.toolbox.visibilitySym))
        ) {
          if (
            lines.find(l => l.startsWith(state.toolbox.visibilitySym))
              .match(AFTER_COLON_REGEX)?.[0]
              ?.toLowerCase()
              .trim()
              .startsWith("y")
          ) {
            return { text: `---\n[A brief aside:]\n${storyText}\n---\n${start + i >= history.length - 1 ? `${visibleAsideEnder()}\n` : ""}`, sourceStart: 2, sourceLength };
          } else {
            return { text: "", sourceStart: 0, sourceLength: 0 };
          }
        }
        return { text: storyText, sourceStart: 0, sourceLength };
      })
      .flatMap(({ text, sourceStart, sourceLength }, i) => {
        const action = start + i;
        return text.split("\n").filter((line, offset) => {
          const trimmed = line.trim();
          if (action < sceneInstructionFadePoint && trimmed.startsWith("[Scene instructions:")) return false;
          if (filters.some(prefix => trimmed.startsWith(prefix))) return false;
          const sourceOffset = offset - sourceStart;
          const sourceLine = sourceOffset >= 0 && sourceOffset < sourceLength ? sourceOffset : null;
          positions?.push([firstAction + action, sourceLine]);
          return true;
        });
      });
  }

  function continueCount() {
    let count = 0;
    history.forEach(h=>{
      if (h.type === "continue" || h.type === "start") count++;
    })
    return count;
  }

  function isActuallyNaN(n){
    if (typeof n !== "number") return true;
    if (n !== n) return true;
    return false;
  }

  function newCard(title, type, entry, description = "", keys = "") {
    // The API rejects duplicate keys. Use a temporary unique key so several
    // prompt, settings or template cards can have empty final triggers.
    let temporaryKey = "!!!";
    for (let i = 1; storyCards.some(c => c.keys === temporaryKey); i++) {
      temporaryKey = `!!!${i}`;
    }
    addStoryCard(temporaryKey, entry, type, title, description);
    const card = storyCards.find(c => c.keys === temporaryKey);
    if (!card) throw new Error(`Toolbox Modified could not create the story card "${title}".`);
    card.title = title;
    card.type = type;
    card.entry = entry;
    card.description = description;
    card.keys = keys;
    return card;
  }

  function getCard(title, type, id){
    let card;
    if (id != null) {
      card = storyCards.find(c => c.id === id);
    } else {
      for (const c of storyCards) {
        if (type && title){
          if (c.type.toLowerCase() === type.toLowerCase() && deSymbol(c.title.toLowerCase()) === deSymbol(title.toLowerCase())){
            card = c;
            break;
          };
        } else if (title) {
          if (deSymbol(c.title.toLowerCase()) === deSymbol(title.toLowerCase())){
            card = c;
            break;
          };       
        };
      };
    }
    return card;
  }

  function removeCard(title, type, id){
    let idx;
    if (id != null) {
      idx = storyCards.findIndex(c => c.id === id);
      if (idx < 0) return;
    } else {
      for (let i = 0; i < storyCards.length; i++) {
        const c = storyCards[i];
        if (type){
          if (c.type === type && deSymbol(c.title) === deSymbol(title)){
            idx = i;
            break;
          };
        } else {
          if (deSymbol(c.title) === deSymbol(title)){
            idx = i;
            break;
          };       
        };
      };
    }

    if (idx >= 0) removeStoryCard(idx);
  }

  function isAbbreviationPeriod(text, periodIndex) {
      let start = periodIndex - 1;
      while (start >= 0 && /[a-zA-Z.]/.test(text[start])) {
          start--;
      }
      start++;
      const token = text.substring(start, periodIndex + 1);
      return state.toolbox.abbreviations.includes(token.toLowerCase());
  }

  function isDecimalPeriod(text, idx) {
      return (
          idx > 0 &&
          idx < text.length - 1 &&
          /\d/.test(text[idx - 1]) &&
          /\d/.test(text[idx + 1])
      );
  }

  function isShortFieldValue(line) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1 || colonIdx >= 40) return false;

      for (let i = 0; i < colonIdx; i++) {
          const ch = line[i];
          if (ch === '.' || ch === ',' || ch === ';' || ch === '!' || ch === '?') {
              return false;
          }
      }

      const value = line.substring(colonIdx + 1).trim();
      return value.length < 50;
  }

  function isCommaSeparatedList(line) {
      const trimmed = line.trimEnd();
      return (
          isKeyValue(trimmed) &&
          trimmed.includes(',') &&
          !/[.!?]/.test(trimmed)
      );
  }

  function trimToLastEnding(text) {
    if (text.length === 0) return text;

    // ---- Handle special final-line cases ----
    const lastNewline = text.lastIndexOf('\n');
    const finalLine = lastNewline === -1 ? text : text.substring(lastNewline + 1);

    // ---- Early exit if text already ends with a valid sentence terminator ----
    const lastChar = text[text.length - 1];
    if (lastChar === '\n') return text;
    if (lastChar === '!' || lastChar === '?' || lastChar === ']' || lastChar === '}' || lastChar === ')') return text;
    if (lastChar === '.' && !isDecimalPeriod(text, text.length - 1)) {
        return text;
    }
    if (isShortFieldValue(finalLine)) return text;
    if (isCommaSeparatedList(finalLine)) return text;

    // ---- Find the last valid sentence‑ending punctuation ----
    let bestPunctuationIdx = -1;
    for (let i = text.length - 1; i >= 0; i--) {
        const ch = text[i];
        if (ch === '!' || ch === '?'  || ch === ']' || ch === '}' || ch === ')') {
            bestPunctuationIdx = i;
            break;
        }
        if (ch === '.' && !isAbbreviationPeriod(text, i) && !isDecimalPeriod(text, i)) {
            bestPunctuationIdx = i;
            break;
        }
    }

    // ---- Process based on whether we found punctuation ----
    if (bestPunctuationIdx !== -1) {
        const maxIndex = Math.max(
            bestPunctuationIdx,
            text.lastIndexOf('\n'),
            text.lastIndexOf('"'),
            text.lastIndexOf('”')
        );

        const trimStr = text.substring(0, maxIndex + 1);
        const trimStrExclusive = text.substring(0, maxIndex);
        const lines = trimStr.split('\n');
        const lastLineQuotes = lines[lines.length - 1];
        const evenQuotes =
            (
                (lastLineQuotes.split('"').length - 1) +
                (lastLineQuotes.split('”').length - 1) +
                (lastLineQuotes.split('“').length - 1)
            ) % 2 === 0;

        if (evenQuotes) return trimStr;
        return trimToLastEnding(trimStrExclusive);
    }

    // ---- No sentence punctuation found, handle newlines/quotes ----
    const maxIndex = Math.max(
        text.lastIndexOf('\n'),
        text.lastIndexOf('"'),
        text.lastIndexOf('”')
    );

    if (maxIndex !== -1) {
        const trimStr = text.substring(0, maxIndex + 1);
        const trimStrExclusive = text.substring(0, maxIndex);
        const lines = trimStr.split('\n');
        const lastLineQuotes = lines[lines.length - 1];
        const evenQuotes =
            (
                (lastLineQuotes.split('"').length - 1) +
                (lastLineQuotes.split('”').length - 1) +
                (lastLineQuotes.split('“').length - 1)
            ) % 2 === 0;

        if (evenQuotes) return trimStr;
        return trimToLastEnding(trimStrExclusive);
    }

    // Absolutely no natural stopping point could be found.
    return text;
  }

  function addParagraphBreak(text){
    const breakPoint = Settings.getValue("Misc", "Paragraph Break Length");

    if (isActuallyNaN(breakPoint) || breakPoint < 0) return text;

    if (text.endsWith("\n")) return text;

    const lines = text.split("\n");

    if (estimateSentenceCount(lines[lines.length - 1]) >= breakPoint) text += "\n\n";

    return text;
  }

  function estimateSentenceCount(text) {
    if (!text || typeof text !== 'string') return 0;
    let str = text.trim();
    if (str.length === 0) return 0;

    // 1. Protect known abbreviation periods
    const abbreviations = [
      "Mr.", "Mrs.", "Ms.", "Dr.", "Prof.", "Sr.", "Jr.", "Capt.",
      "Lt.", "Rev.", "Hon.", "St.", "Gen.", "Col.", "Maj.", "Sgt.",
      "Gov.", "Sen.", "Rep.", "Jan.", "Feb.", "Mar.", "Apr.", "Jun.",
      "Jul.", "Aug.", "Sep.", "Oct.", "Nov.", "Dec.", "vs.", "etc.",
      "i.e.", "e.g.", "a.m.", "p.m.", "U.S.", "U.K.", "U.N.", "Ph.D.",
      "M.D.", "B.A.", "M.A.", "D.C.", "N.Y.", "L.A.", "approx.", "dept.",
      "est.", "no.", "fig.", "eq."
    ];
    // Build a regex that matches any abbreviation as a whole word (case‑insensitive)
    const escaped = abbreviations.map(abbr => abbr.replace(/\./g, '\\.'));
    const abbrRegex = new RegExp('\\b(' + escaped.join('|') + ')', 'gi');
    str = str.replace(abbrRegex, match => match.replace(/\./g, '__ABBRDOT__'));

    // 2. Protect decimal numbers (e.g., 3.14)
    str = str.replace(/(\d)\.(\d)/g, '$1__DECIMAL__$2');

    // 3. Find real sentence boundaries
    // Punctuation (! ? .) optionally followed by closing quotes/parentheses/brackets,
    // then whitespace or end of string, then (optional opening quote/parenthesis + capital letter/digit)
    const boundaryRegex = /([!?.]+)[)}\]'"”’]*(?:\s+|$)(?=[(\["'“‘]?[A-Z0-9]|$)/g;
    const matches = str.match(boundaryRegex);
    const count = matches ? matches.length : 0;

    // 4. If no boundaries were found but the text contains characters, assume at least one sentence
    return count > 0 ? count : 1;
  }

  function ensureProperSpacing(str) {
    // Punctuation marks that typically require spaces afterwards.
    const PUNCTUATION = ['.',';',',',':','"','”', "'", '’']
    // If the input string is empty, return it immediately
    if (str.length === 0) return str;
    // Remove leading whitespace characters
    str = str.replace(/^[ \t]/, '');
    // Get the first character of the cleaned input string
    const firstChar = str[0];
    // If the new text already starts with a newline, it won't need a space
    if (firstChar === '\n') return str
    // Get the last character of the most recent text entry
    const latest = history.at(-1)?.text || "";
    const lastChar = latest[latest.length - 1];
    // Check if the last character of previous text is a listed punctuation
    if (PUNCTUATION.includes(lastChar)) {
            return " " + str;
    } 
    // If the last character doesn't have a punctuation on the list, return as-is
    return str;
  }

  function parseRawOutput(text) {
      if (Settings.getValue("Misc", "Output Trimming")) text = trimToLastEnding(ensureProperSpacing(text));
      if (Settings.getValue("Misc", "Paragraph Breaks")) text = addParagraphBreak(text);
      return text;
  }

}


/*
Simple Calendar (World Calendar date-only engine) by wertyqazx (Jubami).
Source: https://github.com/wertyqazx/ai-dungeon-simple-calendar
Revision: 0ee8c2dc965a23d238b25c8cbf66c393ead0c125

MIT License

Copyright (c) 2026 wertyqazx

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
const SIMPLE_CALENDAR_CARD_KEY = "%WC_CALENDAR_V1%";
const SIMPLE_CALENDAR_TRANSACTION = /\u200B\u200D[\u200B-\u200D]+\u200C\u200B/g;
const SIMPLE_CALENDAR_RECEIPT = /^\s*>>> (?:World Calendar(?: Commands)?|Simple Calendar(?: Commands)?|Confirm Time Skip|Time Skip Cancelled|Undo Complete|Undo|Calendar Command Error)[ \t]*(?:\n|$)/;

function isSimpleCalendarCard(card) {
  return typeof card.keys === "string" && card.keys.includes(SIMPLE_CALENDAR_CARD_KEY);
}

function calendarStoryText(text, precedingInput) {
  if (precedingInput?.search(SIMPLE_CALENDAR_TRANSACTION) >= 0 && SIMPLE_CALENDAR_RECEIPT.test(text)) return "";
  return text.replace(SIMPLE_CALENDAR_TRANSACTION, "");
}

function isSummaryRepairCommand(text) {
  const command = matchToolboxInput(text);
  return command?.[1].toLowerCase() === "summary" && /^repair[.!?]?$/i.test(command.input.slice(command[0].length).trim());
}

function runSummaryRepair() {
  const saved = state.toolbox;
  state.toolbox = { ...saved };
  try {
    toolbox("input", null, "", { localTool: "Summary Repair" });
  } finally {
    if (saved === undefined) delete state.toolbox;
    else state.toolbox = saved;
  }
}

function runOptimizedToolboxHook(hook, inputText) {
  if (hook === "context") return inputText;
  if (hook === "input") {
    const command = matchToolboxInput(inputText)?.[1].toLowerCase();
    if (TOOLBOX_IDEA_CHOICES.includes(command)) return toolboxIdeaChoice(command);
    for (const [name, tool] of Object.entries(TOOLBOX_LOCAL_TOOLS)) {
      if (tool.commands.includes(command)) return tool.symbol + " " + name + "\n\n";
    }
    return WorldCalendar(hook, inputText, true);
  }

  const action = history.at(-1);
  if (!action || action.type === "continue") return inputText;
  const line = action.text.trim();
  for (const [name, tool] of Object.entries(TOOLBOX_LOCAL_TOOLS)) {
    const heading = tool.symbol + " " + name;
    if (line === heading || line.startsWith(heading + ": ")) {
      // Render against saved settings without initializing or processing a Toolbox turn.
      const saved = state.toolbox;
      state.toolbox = { ...saved };
      try {
        return toolbox("output", null, "", { localTool: name });
      } finally {
        if (saved === undefined) delete state.toolbox;
        else state.toolbox = saved;
      }
    }
  }

  const active = state.WorldCalendar?.active;
  if (active?.marker && active.kind !== "skip" && line.includes(active.marker)) {
    return WorldCalendar(hook, inputText, true);
  }
  return inputText;
}

function toolboxWithCalendar(hook, inputText) {
  // A hook without the field uses the last confirmed mode.
  const useCacheEfficient = globalThis.info?.useCacheEfficient;
  const resuming = useCacheEfficient === false && state.toolboxOptimizedContextPaused === true;
  if (useCacheEfficient === true) state.toolboxOptimizedContextPaused = true;
  else if (useCacheEfficient === false) delete state.toolboxOptimizedContextPaused;
  if (state.toolboxOptimizedContextPaused === true) return runOptimizedToolboxHook(hook, inputText);

  if (hook === "output") {
    return WorldCalendar(hook, toolbox(hook, state.WorldCalendar?.active, "", { resuming }));
  }
  let questCalendar = null;
  const calendarText = WorldCalendar(hook, inputText, false, (day, parseDay) => {
    questCalendar = { day, parseDay };
  });
  if (hook === "input") globalThis.text = calendarText;
  return toolbox(hook, state.WorldCalendar?.active, hook === "context" ? calendarText : "", { resuming, questCalendar });
}

// ——— World Calendar date-only engine ———

function parseCalendarCommand(source) {
  const lines = source.trimEnd().split("\n");
  const candidate = lines[lines.length - 1].trim()
    .replace(/^>\s*/, "")
    .replace(/^You\s+/i, "")
    .replace(/^(?:say\b,?\s*|(?:try\s+to|attempt\s+to|do)\s+)/i, "")
    .replace(/^["'“”‘’]+\s*/, "")
    .replace(/[\s.!?"'“”‘’]+$/, "");
  const match = candidate.match(/^([:/])(date|calendar|time|help|skip|yes|no|undo)\b([\s\S]*)$/i);
  return match ? { prefix: match[1], name: match[2].toLowerCase(), args: match[3].trim() } : null;
}

function calendarCardIsEnabled(card) {
  if (!card) return false;
  const match = String(card.description || "").match(/^\s*Enabled\s*:\s*(true|false)\s*$/mi);
  return !match || match[1].toLowerCase() !== "false";
}

function WorldCalendar(hook, inputText, localOnly, reportDate) {
  "use strict";

  const ZERO_WIDTH_SPACE = "\u200B";
  const CALENDAR_MARKER = SIMPLE_CALENDAR_CARD_KEY;
  const CALENDAR_KEY = CALENDAR_MARKER;
  const SETTINGS = globalThis.WorldCalendarSettings || {};
  const cardTitle = String(SETTINGS.CALENDAR_CARD_TITLE || "⏳ Simple Calendar");
  const UNDO_WINDOW_ACTIONS = 3;
  const MAX_YEAR = Math.floor(Number.MAX_SAFE_INTEGER / 366);
  const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  const text = typeof inputText === "string" ? inputText : "";
  const localInput = localOnly && hook === "input";
  const command = localInput ? parseCalendarCommand(text) : null;
  if (localInput && (!command || command.name === "skip" || command.name === "yes")) return text;
  if (
    !globalThis.state || typeof state !== "object" || Array.isArray(state) ||
    !globalThis.info || typeof info !== "object" || Array.isArray(info) ||
    !Array.isArray(globalThis.history) || !Array.isArray(globalThis.storyCards)
  ) {
    if (typeof log === "function") log("AI Dungeon World Calendar: required globals are unavailable.");
    return text || ZERO_WIDTH_SPACE;
  }
  if (localInput && !calendarCardIsEnabled(storyCards.find(card => card && isSimpleCalendarCard(card)))) return text;

  const isLeapYear = (year) => (
    (year % 4 === 0) && ((year % 100 !== 0) || (year % 400 === 0))
  );

  const daysInMonth = (year, month) => {
    if (month === 2) return isLeapYear(year) ? 29 : 28;
    return [4, 6, 9, 11].includes(month) ? 30 : 31;
  };

  const isValidDate = (date) => (
    date && Number.isSafeInteger(date.year) && date.year >= 1 && date.year <= MAX_YEAR &&
    Number.isInteger(date.month) && date.month >= 1 && date.month <= 12 &&
    Number.isInteger(date.day) && date.day >= 1 &&
    date.day <= daysInMonth(date.year, date.month)
  );

  const daysBeforeYear = (year) => {
    const y = year - 1;
    return (365 * y) + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
  };

  const dateToOrdinal = (date) => {
    if (!isValidDate(date)) throw new Error("Invalid calendar date.");
    let ordinal = daysBeforeYear(date.year);
    for (let month = 1; month < date.month; month++) {
      ordinal += daysInMonth(date.year, month);
    }
    return ordinal + date.day - 1;
  };

  const ordinalToDate = (ordinal) => {
    ordinal = Math.max(0, Math.floor(Number(ordinal) || 0));
    let low = 1;
    let high = Math.max(2, Math.floor(ordinal / 365) + 2);
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (daysBeforeYear(middle) <= ordinal) low = middle;
      else high = middle - 1;
    }
    const year = low;
    let remaining = ordinal - daysBeforeYear(year);
    let month = 1;
    while (remaining >= daysInMonth(year, month)) {
      remaining -= daysInMonth(year, month);
      month++;
    }
    return { year, month, day: remaining + 1 };
  };

  const formatDate = (dateOrOrdinal) => {
    const date = (typeof dateOrOrdinal === "number")
      ? ordinalToDate(dateOrOrdinal)
      : dateOrOrdinal;
    return `${date.day} ${MONTHS[date.month - 1]} ${date.year} ${clock.era}`;
  };

  const formatSeason = (ordinal, hemisphere) => {
    const { month } = ordinalToDate(ordinal);
    // Meteorological seasons start in December, March, June and September.
    const northernSeason = Math.floor((month % 12) / 3);
    const offset = hemisphere === "South" ? 2 : 0;
    return ["Winter", "Spring", "Summer", "Autumn"][(northernSeason + offset) % 4];
  };

  const startDate = isValidDate(SETTINGS.START_DATE)
    ? SETTINGS.START_DATE
    : { year: 2000, month: 1, day: 1 };
  const startOrdinal = dateToOrdinal(startDate);
  const maxYears = Number.isSafeInteger(SETTINGS.MAX_SKIP_YEARS)
    ? Math.max(1, Math.min(SETTINGS.MAX_SKIP_YEARS, MAX_YEAR))
    : 1000;
  const defaultAutoSkipLimit = Number.isSafeInteger(SETTINGS.AUTO_SKIP_LIMIT_DAYS)
    ? Math.max(0, SETTINGS.AUTO_SKIP_LIMIT_DAYS)
    : 7;
  const isOrdinal = (ordinal) => (
    Number.isSafeInteger(ordinal) && ordinal >= 0 && ordinal < daysBeforeYear(MAX_YEAR + 1)
  );

  const readOnlyHelp = localOnly && hook === "help";
  const keepPending = localInput && ["date", "calendar", "time", "help"].includes(command.name);
  const saved = state.WorldCalendar || {};
  const isUpgrade = saved.version !== 10;
  const clock = isUpgrade ? {
    version: 10,
    absoluteDay: saved.absoluteDay,
    nextTransactionId: saved.nextTransactionId,
    inputTurnSerial: saved.inputTurnSerial,
    autoSkipLimitDays: saved.autoSkipLimitDays,
    era: saved.era,
    lastRenderedDateText: saved.lastRenderedDateText,
    pending: saved.pending?.kind === "skip" ? saved.pending : null,
    active: saved.active?.kind === "skip" ? saved.active : null,
    journal: []
  } : readOnlyHelp ? { ...saved } : saved;
  if (isUpgrade && Array.isArray(saved.journal)) {
    // An older journey can also change the date. Keep only skips after it.
    const lastJourney = saved.journal.map((item) => item?.kind).lastIndexOf("travel");
    clock.journal = saved.journal.slice(lastJourney + 1)
      .filter((item) => item?.kind === "skip" && isOrdinal(item.beforeDay))
      .map(({ id, marker, kind, beforeDay, afterDay, commitActionCount, commitTurnSerial, undoEligible }) => ({
        id, marker, kind, beforeDay, afterDay, commitActionCount, commitTurnSerial, undoEligible
      }));
  }
  if (!readOnlyHelp) state.WorldCalendar = clock;

  if (!isOrdinal(clock.absoluteDay)) clock.absoluteDay = startOrdinal;
  const defaultEra = String(SETTINGS.ERA || "AD").trim() || "AD";
  if (typeof clock.era !== "string" || !clock.era.trim()) clock.era = defaultEra;
  if (!Number.isSafeInteger(clock.nextTransactionId) || clock.nextTransactionId < 1) {
    clock.nextTransactionId = 1;
  }
  if (!Number.isSafeInteger(clock.inputTurnSerial) || clock.inputTurnSerial < 0) {
    clock.inputTurnSerial = 0;
  }
  if (hook === "input" && !keepPending) clock.inputTurnSerial++;
  if (!Number.isSafeInteger(clock.autoSkipLimitDays) || clock.autoSkipLimitDays < 0) {
    clock.autoSkipLimitDays = defaultAutoSkipLimit;
  }
  if (!Array.isArray(clock.journal)) clock.journal = [];

  const safeActionCount = () => (
    Number.isInteger(info.actionCount) ? Math.max(0, info.actionCount) : history.length
  );

  const makeMarker = (id) => {
    const digits = Math.max(1, id).toString(3);
    const encoded = [...digits].map((digit) => (
      digit === "0" ? "\u200B" : digit === "1" ? "\u200C" : "\u200D"
    )).join("");
    return `\u200B\u200D${encoded}\u200C\u200B`;
  };

  const historyContains = (marker) => history.some((action) => (
    typeof (action && (action.text ?? action.rawText)) === "string" &&
    (action.text ?? action.rawText).includes(marker)
  ));

  const hasMeaningfulActionAfterMarker = (marker) => {
    let markerIndex = -1;
    for (let index = history.length - 1; index >= 0; index--) {
      const actionText = history[index] && (history[index].text ?? history[index].rawText);
      if (typeof actionText === "string" && actionText.includes(marker)) {
        markerIndex = index;
        break;
      }
    }
    if (markerIndex < 0) return true;
    return history.slice(markerIndex + 1).some((action) => {
      const actionText = String(action && (action.text ?? action.rawText) || "")
        .replace(/[\u200B-\u200D]+/g, "")
        .trim();
      return actionText !== "";
    });
  };

  const findCardIndex = (keys, marker = null) => storyCards.findIndex((card) => (
    card && typeof card === "object" && typeof card.keys === "string" &&
    (card.keys === keys || (marker && card.keys.includes(marker)))
  ));

  const upsertCard = ({ keys, entry, type, title, notes, marker = null }) => {
    let index = findCardIndex(keys, marker);
    let created = false;

    if (index < 0 && typeof addStoryCard === "function") {
      try {
        // AI Dungeon accepts title and notes as the fourth and fifth arguments.
        const result = addStoryCard(keys, entry, type, title, notes);
        if (result && typeof result === "object") index = storyCards.indexOf(result);
        else if (Number.isInteger(result)) index = result;
        if (index < 0 || !storyCards[index] || storyCards[index].keys !== keys) {
          index = findCardIndex(keys, marker);
        }
        created = index >= 0;
      } catch (error) {
        if (typeof log === "function") {
          log(`AI Dungeon World Calendar: could not create Story Card '${title}': ${error.message}`);
        }
      }
    }

    if (index < 0 || !storyCards[index]) {
      if (typeof log === "function" && clock.lastCardErrorAction !== safeActionCount()) {
        clock.lastCardErrorAction = safeActionCount();
        log(`AI Dungeon World Calendar: Story Card '${title}' is missing and could not be created.`);
      }
      return { index: -1, created: false };
    }

    if (typeof updateStoryCard === "function") {
      try {
        updateStoryCard(index, keys, entry, type);
      } catch (error) {
        storyCards[index].keys = keys;
        storyCards[index].entry = entry;
        storyCards[index].type = type;
      }
    } else {
      storyCards[index].keys = keys;
      storyCards[index].entry = entry;
      storyCards[index].type = type;
    }

    const card = storyCards[index];
    card.title = title;
    card.description = notes;
    return { index, created };
  };

  const readCalendarEnabled = () => {
    const index = findCardIndex(CALENDAR_KEY, CALENDAR_MARKER);
    return calendarCardIsEnabled(storyCards[index]);
  };

  const readAutoSkipLimit = () => {
    const index = findCardIndex(CALENDAR_KEY, CALENDAR_MARKER);
    if (index < 0 || !storyCards[index]) return clock.autoSkipLimitDays;
    const description = String(storyCards[index].description || "");
    const match = description.match(/^\s*Auto-Skip Limit\s*:\s*(\d+)\s*(?:days?)?\s*$/mi);
    if (!match) return clock.autoSkipLimitDays;
    const value = Number.parseInt(match[1], 10);
    const maxDays = Math.max(1, (Number.isInteger(SETTINGS.MAX_SKIP_YEARS) ? SETTINGS.MAX_SKIP_YEARS : 1000) * 366);
    if (!Number.isSafeInteger(value) || value < 0 || value > maxDays) return clock.autoSkipLimitDays;
    clock.autoSkipLimitDays = value;
    return value;
  };

  const calendarDescription = String(storyCards[findCardIndex(CALENDAR_KEY, CALENDAR_MARKER)]?.description || "");
  const hemisphere = /^[ \t]*Hemisphere[ \t]*:[ \t]*South[ \t]*$/mi.test(calendarDescription) ? "South" : "North";
  const seasonSetting = calendarDescription.match(/^[ \t]*Seasons[ \t]*:[ \t]*(true|false)[ \t]*$/mi);
  const seasonsEnabled = seasonSetting
    ? seasonSetting[1].toLowerCase() === "true"
    : SETTINGS.SEASONS_ENABLED !== false;
  const currentSeason = () => seasonsEnabled ? formatSeason(clock.absoluteDay, hemisphere) : "";

  const parseEditableDate = (source) => {
    const value = String(source || "").trim();
    const named = value.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d+)(?:[ \t]+(.+))?$/i);
    const numeric = value.match(/^(\d+)-(\d{1,2})-(\d{1,2})(?:[ \t]+(.+))?$/);
    let date;
    let era;
    if (named) {
      const month = MONTHS.findIndex((name) => name.toLowerCase() === named[2].toLowerCase()) + 1;
      date = { day: Number(named[1]), month, year: Number(named[3]) };
      era = named[4];
    } else if (numeric) {
      date = { year: Number(numeric[1]), month: Number(numeric[2]), day: Number(numeric[3]) };
      era = numeric[4];
    } else {
      return null;
    }
    if (!isValidDate(date)) return null;
    return { date, era: era?.trim() || null };
  };

  const readDateOverride = () => {
    const index = findCardIndex(CALENDAR_KEY, CALENDAR_MARKER);
    if (index < 0 || typeof storyCards[index].entry !== "string") return;
    const entry = storyCards[index].entry;
    if (!entry.includes("[EDITABLE]") && !entry.includes("=== EDITABLE STATE ===")) return;
    const dateText = entry.match(/^Date:[ \t]*(.+?)[ \t]*$/mi)?.[1]?.trim();
    if (dateText === (clock.lastRenderedDateText || formatDate(clock.absoluteDay))) return;

    const parsed = parseEditableDate(dateText);
    clock.lastCardEditError = parsed ? "" : (
      dateText ? "Invalid date '" + dateText + "'." : "The Date line is missing."
    );
    if (!parsed) return;
    const ordinal = dateToOrdinal(parsed.date);
    if (parsed.era !== null) clock.era = parsed.era;

    // A label-only edit must not alter the date or discard undo history.
    if (ordinal === clock.absoluteDay) {
      if (clock.active?.kind === "skip") {
        const transaction = clock.journal.find((item) => item.id === clock.active.id);
        if (transaction) {
          clock.active.beforeLabel = formatDate(transaction.beforeDay);
          clock.active.afterLabel = formatDate(transaction.afterDay);
        }
      }
      return;
    }

    clock.absoluteDay = ordinal;
    clock.journal = [];
    clock.active = null;
    clock.pending = null;
  };

  const updateCalendarCard = (enabled = true) => {
    const date = formatDate(clock.absoluteDay);
    const season = currentSeason();
    const notes = [
      "=== SIMPLE CALENDAR SETTINGS ===",
      `Enabled: ${enabled}`,
      `Auto-Skip Limit: ${readAutoSkipLimit()} days`,
      `Hemisphere: ${hemisphere}`,
      `Seasons: ${seasonsEnabled}`,
      "=== END SETTINGS ===",
      "",
      "Edit the Date line in the Entry to set the current date and era.",
      "Set Hemisphere to North or South. Set Seasons to false to turn off season tracking.",
      "Example: Date: 29 February 2000 AE",
      "You can use a multi-word era name. If you omit the era, the current era is kept.",
      "Enter calendar commands as Story, Do, or Say actions. Type :help for examples.",
      "Normal story actions leave the date unchanged.",
      ...(clock.lastCardEditError ? [`Last edit error: ${clock.lastCardEditError}`] : [])
    ].join("\n");
    const result = upsertCard({
      keys: CALENDAR_KEY,
      entry: `=== EDITABLE STATE ===\nDate: ${date}\n=== END EDITABLE STATE ===` + (season ? `\nSeason: ${season}` : ""),
      type: "Settings",
      title: cardTitle,
      notes,
      marker: CALENDAR_MARKER
    });
    if (result.index >= 0) clock.lastRenderedDateText = date;
  };

  if (isUpgrade && !readOnlyHelp) {
    // Keep old event cards accessible without their narrative triggers.
    for (const card of storyCards) {
      const marker = typeof card?.keys === "string" && card.keys.match(/(?:^|,\s*)(%WC_EVENT_[A-Za-z0-9_-]+%)(?=\s*(?:,|$))/);
      if (marker) card.keys = marker[1];
    }
  }

  const rollbackTransaction = (transaction) => {
    clock.absoluteDay = transaction.beforeDay;
    if (clock.active?.id === transaction.id) clock.active = null;
  };

  const reconcileJournal = () => {
    const actionCount = safeActionCount();
    while (clock.journal.length) {
      const transaction = clock.journal[clock.journal.length - 1];
      if (!Number.isInteger(transaction.commitActionCount)) break;
      if (historyContains(transaction.marker) || actionCount >= transaction.commitActionCount) break;
      rollbackTransaction(transaction);
      clock.journal.pop();
    }
    if (
      clock.pending?.marker && !historyContains(clock.pending.marker) &&
      Number.isInteger(clock.pending.previewActionCount) && actionCount < clock.pending.previewActionCount
    ) clock.pending = null;
    if (
      clock.active?.completed &&
      (!historyContains(clock.active.marker) || hasMeaningfulActionAfterMarker(clock.active.marker))
    ) clock.active = null;
  };

  const settlePreviousActiveCommand = () => {
    const active = clock.active;
    clock.active = null;
    if (active?.kind !== "skip") return;
    const transaction = clock.journal.find((item) => item.id === active.id);
    if (!transaction || Number.isInteger(transaction.commitActionCount)) return;
    if (historyContains(transaction.marker)) {
      transaction.commitActionCount = safeActionCount();
      transaction.commitTurnSerial = clock.inputTurnSerial - 1;
    } else {
      rollbackTransaction(transaction);
      clock.journal = clock.journal.filter((item) => item.id !== transaction.id);
    }
  };

  const parseDuration = (source) => {
    const values = { years: 0, months: 0, days: 0 };
    let matched = false;
    const normalized = String(source || "").toLowerCase().replace(/\band\b/g, " ");
    const pattern = /(\d+)\s*(years?|yrs?|yr|y|months?|mons?|mos?|mo|weeks?|wks?|wk|w|days?|d)\b/g;
    const remainder = normalized.replace(pattern, (_, amountText, unit) => {
      matched = true;
      const amount = Number.parseInt(amountText, 10);
      if (!Number.isSafeInteger(amount)) return " INVALID ";
      if (/^y/.test(unit)) values.years += amount;
      else if (/^mo/.test(unit)) values.months += amount;
      else if (/^w/.test(unit)) values.days += amount * 7;
      else values.days += amount;
      return " ";
    }).replace(/[\s,+;&]+/g, "");

    if (!matched || remainder !== "") {
      return { error: "Use a duration such as ':skip 10 days', ':skip 3 months', or ':skip 1 year'." };
    }
    if ((values.years + values.months + values.days) <= 0) {
      return { error: "The time skip must be greater than zero." };
    }
    return { values };
  };

  const addDuration = (ordinal, duration) => {
    const original = ordinalToDate(ordinal);
    const totalMonths = ((original.year - 1) * 12) + (original.month - 1) +
      (duration.years * 12) + duration.months;
    const year = Math.floor(totalMonths / 12) + 1;
    const month = (totalMonths % 12) + 1;
    const day = Math.min(original.day, daysInMonth(year, month));
    if (year > MAX_YEAR) return null;
    const result = dateToOrdinal({ year, month, day }) + duration.days;
    return result <= daysBeforeYear(MAX_YEAR + 1) - 1 ? result : null;
  };

  const describeDuration = (duration) => {
    const pieces = [];
    const add = (amount, singular) => {
      if (amount) pieces.push(`${amount} ${singular}${amount === 1 ? "" : "s"}`);
    };
    add(duration.years, "year");
    add(duration.months, "month");
    add(duration.days, "day");
    return pieces.join(", ");
  };

  const rememberTransaction = (transaction) => {
    clock.journal.push({ ...transaction, undoEligible: true });
    if (clock.journal.length > 50) clock.journal.splice(0, clock.journal.length - 50);
  };

  const prepareSkip = (command) => {
    const isNightSkip = /^(?:the\s+)?night$/i.test(command.args);
    const parsed = isNightSkip
      ? { values: { years: 0, months: 0, days: 1 } }
      : parseDuration(command.args);
    if (parsed.error) return parsed;

    const { years, months, days } = parsed.values;
    const roughDays = years * 366 + months * 31 + days;
    if (!Number.isSafeInteger(roughDays) || roughDays > maxYears * 366) {
      return { error: `One time skip cannot exceed approximately ${maxYears} years.` };
    }
    const beforeDay = clock.absoluteDay;
    const afterDay = addDuration(beforeDay, parsed.values);
    if (!isOrdinal(afterDay) || afterDay <= beforeDay) {
      return { error: "This time skip exceeds the calendar range." };
    }
    return {
      kind: "skip",
      beforeDay,
      afterDay,
      durationLabel: isNightSkip ? "one night" : describeDuration(parsed.values),
      isNightSkip
    };
  };

  const executeSkip = (request, id, marker) => {
    const { beforeDay, afterDay, durationLabel, isNightSkip } = request;
    clock.absoluteDay = afterDay;
    rememberTransaction({ id, marker, kind: "skip", beforeDay, afterDay, commitActionCount: null });
    const afterLabel = formatDate(afterDay);
    clock.active = {
      id, marker, kind: "skip",
      skipStyle: isNightSkip ? "night" : "duration",
      durationLabel,
      beforeLabel: formatDate(beforeDay),
      afterLabel,
      completed: false
    };
    return isNightSkip
      ? `\n> The night passes. The story resumes on the morning of ${afterLabel}.${marker}`
      : `\n> Time passes (${durationLabel}). The story resumes on ${afterLabel}.${marker}`;
  };

  const onInput = (command) => {
    settlePreviousActiveCommand();
    const pending = clock.pending;
    if (!keepPending) clock.pending = null;
    if (!command) return text;
    if (command.name === "help" && command.prefix === ":") return ":help";

    const id = clock.nextTransactionId++;
    const marker = makeMarker(id);
    const respond = (kind, message) => {
      clock.active = { id, marker, kind, message, completed: false };
      return marker;
    };

    switch (command.name) {
      case "yes":
        if (!pending) return respond("error", "There is no pending time skip to confirm.");
        if (pending.beforeDay !== clock.absoluteDay || !isOrdinal(pending.afterDay)) {
          return respond("error", "The pending time skip expired. Enter the original command again.");
        }
        return executeSkip(pending, id, marker);
      case "no":
        return pending
          ? respond("message", ">>> Time Skip Cancelled\nThe date stays the same.")
          : respond("error", "There is no pending time skip to cancel.");
      case "undo": {
        const transaction = clock.journal[clock.journal.length - 1];
        if (!transaction?.undoEligible || !Number.isInteger(transaction.commitTurnSerial) ||
          clock.inputTurnSerial - transaction.commitTurnSerial > UNDO_WINDOW_ACTIONS) {
          return respond("message", ">>> Undo\nNothing to undo.");
        }
        const fromDate = formatDate(clock.absoluteDay);
        rollbackTransaction(transaction);
        clock.journal.pop();
        return respond("message", `>>> Undo Complete\nDate restored: ${fromDate} → ${formatDate(clock.absoluteDay)}`);
      }
      case "help":
        return respond("help");
      case "time":
        if (/^(?:help|commands?)$/i.test(command.args)) return respond("help");
        return respond("date");
      case "date":
      case "calendar":
        return respond("date");
      case "skip": {
        const request = prepareSkip(command);
        if (request.error) return respond("error", request.error);
        const elapsed = request.afterDay - request.beforeDay;
        if (request.isNightSkip || elapsed <= readAutoSkipLimit()) {
          return executeSkip(request, id, marker);
        }
        clock.pending = { ...request, id, marker };
        const dates = `${formatDate(request.beforeDay)} → ${formatDate(request.afterDay)}`;
        return respond("message", `>>> Confirm Time Skip\nDuration: ${request.durationLabel} (${elapsed} days)\n${dates}\n\nContinue? (:yes/:no)`);
      }
    }
  };

  const helpText = () => [
    ">>> Simple Calendar Commands",
    "",
    "Enter commands as Story, Do, or Say actions.",
    `Set Enabled: true in the ${cardTitle} Story Card Description to activate the calendar.`,
    ...(localOnly ? [] : [
      ":skip 3 days — advance the date",
      ":skip 1 year 2 months 3 days — combine units",
      ":skip night — advance to the next morning"
    ]),
    ":date — show the current date and the season when enabled",
    `To edit the date or era, change the Date line in the ${cardTitle} Story Card Entry.`,
    "Example: Date: 29 February 2000 AE (omit the era to keep the current one).",
    `In the ${cardTitle} Story Card Description, set Hemisphere: South for the Southern Hemisphere (default: North).`,
    "Set Seasons: false to omit the season from the card Entry, date display, and AI context. Set Seasons: true to restore it.",
    "Set SEASONS_ENABLED in the Library script to choose the default when the card has no Seasons setting.",
    localOnly ? ":no — cancel a pending skip" : ":yes / :no — confirm or cancel a pending skip",
    ":undo — revert the latest time skip within 3 actions",
    "",
    localOnly
      ? "Time skips and confirmations resume when Optimized Context is off."
      : `Skips of ${readAutoSkipLimit()} days or fewer run immediately. Edit Auto-Skip Limit in the ${cardTitle} card to change this.`
  ].join("\n");

  const onContext = () => {
    const active = clock.active;
    const lines = [
      "-----", "<SYSTEM>", "# WORLD TIME — AUTHORITATIVE STATE",
      `Current date: ${formatDate(clock.absoluteDay)}.`
    ];
    const season = currentSeason();
    if (season) lines.push(`Current season: ${season}.`);
    if (active?.kind === "skip") {
      lines.push(`The player advanced time from ${active.beforeLabel} to ${active.afterLabel}.`);
      if (active.skipStyle === "night") {
        lines.push("Write a short overnight transition and continue the following morning.");
      } else {
        lines.push(
          `Elapsed time: ${active.durationLabel}.`,
          "Begin a fresh scene on the new date. Briefly establish what changed during the elapsed time."
        );
      }
    }
    lines.push("</SYSTEM>");
    return lines.join("\n");
  };

  const onOutput = () => {
    const active = clock.active;
    if (!active) return text;

    let output = active.message;
    switch (active.kind) {
      case "date": {
        const season = currentSeason();
        output = `>>> Simple Calendar\nDate: ${formatDate(clock.absoluteDay)}` + (season ? `\nSeason: ${season}` : "");
        break;
      }
      case "help":
        output = helpText();
        break;
      case "error":
        output = `>>> Calendar Command Error\n${active.message}\nType :help for examples.`;
        break;
      case "skip": {
        const atNight = active.skipStyle === "night";
        const header = atNight
          ? `[Night Skip: ${active.beforeLabel} → Morning of ${active.afterLabel}]`
          : `[Time Skip: ${active.beforeLabel} → ${active.afterLabel}]`;
        const body = text.replace(/[\u200B-\u200D]+/g, "").trim() || (atNight
          ? `The night passes. The story resumes on the morning of ${active.afterLabel}.`
          : `Time passes. The story resumes on ${active.afterLabel}.`);
        output = `${header}\n\n${body}`;
        const transaction = clock.journal.find((item) => item.id === active.id);
        if (transaction && !Number.isInteger(transaction.commitActionCount)) {
          transaction.commitActionCount = safeActionCount();
          transaction.commitTurnSerial = clock.inputTurnSerial;
        }
        break;
      }
    }
    if (clock.pending?.id === active.id && !Number.isInteger(clock.pending.previewActionCount)) {
      clock.pending.previewActionCount = safeActionCount();
    }
    active.completed = true;
    return `\n\n${output}\n\n`;
  };

  if (hook === "help") return helpText();
  if (hook === "input" || hook === "context") readDateOverride();
  reconcileJournal();
  if (!readCalendarEnabled()) {
    clock.active = null;
    clock.pending = null;
    updateCalendarCard(false);
    return hook === "context" ? "" : text || ZERO_WIDTH_SPACE;
  }

  const output = hook === "input"
    ? onInput(localInput ? command : parseCalendarCommand(text))
    : hook === "context" ? onContext() : onOutput();
  updateCalendarCard();
  reportDate?.(clock.absoluteDay, (dateText) => {
    const parsed = parseEditableDate(dateText);
    return parsed ? dateToOrdinal(parsed.date) : null;
  });
  return output || ZERO_WIDTH_SPACE;
}
