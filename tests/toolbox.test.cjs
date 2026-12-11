const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = process.env.TOOLBOX_SCRIPTS_DIR
  ? path.resolve(process.env.TOOLBOX_SCRIPTS_DIR) : path.join(__dirname, '..', 'scripts');
const upstream = path.join(__dirname, 'upstream-v3.34');
const programs = new Map();
const inputJSON = require('./universal-generator-templates.json');
const modelCard = 'Title: Mara\nName: Mara\nAppearance: Mid-twenties, with grey eyes.\nPersonality: Direct';
const settingsType = 'Settings';
const visibility = '👁️‍🗨️ Visible to AI? (Y/N): ';
const initialHistory = [{ type: 'start', text: 'A bell rings at the harbor.\n' }];
const clone = data => JSON.parse(JSON.stringify(data));

function scriptPath(folder, name) {
  const lowercase = path.join(folder, name.toLowerCase());
  return fs.existsSync(lowercase) ? lowercase : path.join(folder, name);
}

function makeGame({ state = {}, history = initialHistory, storyCards = [], maxChars = 24000, folder = source, historyWindow = Infinity, memoryLength = 0, configureLibrary = '' } = {}) {
  let cards = clone(storyCards);
  let persistent = clone(state);
  let actions = clone(history);
  let id = Math.max(-1, ...cards.map(c => c.id)) + 1;
  const logs = [];
  let cacheEfficiency = {};
  let scripts = configureLibrary ? null : programs.get(folder);
  if (!scripts) {
    const library = fs.readFileSync(scriptPath(folder, 'Library.js'), 'utf8');
    scripts = Object.fromEntries(['Input', 'Context', 'Output'].map(phase => [
      phase,
      new vm.Script((folder === upstream ? '' : '"use strict";\n') + library + '\n' + configureLibrary + '\n' +
        fs.readFileSync(scriptPath(folder, phase + '.js'), 'utf8'), { filename: phase + '.js' })
    ]));
    if (!configureLibrary) programs.set(folder, scripts);
  }
  function hook(phase, text, returnResult = false) {
    const info = { actionCount: actions.length, maxChars, memoryLength };
    if (Object.hasOwn(cacheEfficiency, phase)) info.useCacheEfficient = cacheEfficiency[phase];
    const sandbox = {
      text, history: clone(actions.slice(-historyWindow)), storyCards: clone(cards), state: clone(persistent),
      info, log: message => logs.push(message),
      addStoryCard(keys, entry = '', type = 'custom', title = keys, description = '') {
        if (sandbox.storyCards.some(c => c.keys === keys)) return false;
        return sandbox.storyCards.push({ id: id++, keys, entry, type, title, description }) - 1;
      },
      updateStoryCard(index, keys, entry, type, title, description) {
        assert(sandbox.storyCards[index], 'invalid updateStoryCard index');
        const card = sandbox.storyCards[index];
        Object.assign(card, {keys, entry, type});
        if (title !== undefined) card.title = title;
        if (description !== undefined) card.description = description;
      },
      removeStoryCard(index) {
        assert(index >= 0 && index < sandbox.storyCards.length, 'invalid removeStoryCard index');
        sandbox.storyCards.splice(index, 1);
      }
    };
    const result = scripts[phase].runInNewContext(sandbox, {timeout: 2000});
    assert.equal(typeof result.text, 'string');
    cards = clone(sandbox.storyCards);
    persistent = clone(sandbox.state);
    return returnResult ? result : result.text;
  }
  const g = {
    hook,
    get cards() { return cards; },
    get state() { return persistent; },
    get history() { return actions; },
    setCacheEfficiency(flags) { cacheEfficiency = flags; },
    name(title) { return cards.find(c => c.title === title); },
    settings(type) { return cards.find(c => c.type === settingsType && c.title.includes(type + ' Settings')); },
    init() { hook('Input', 'A bell rings.'); return this; },
    input(text, type = 'do') {
      const line = hook('Input', text);
      actions.push({ type, text: line });
      return line;
    },
    context(text = 'Memory: Harbor\nRecent Story:\n') { return hook('Context', text); },
    output(text) {
      const line = hook('Output', text);
      actions.push({type: 'continue', text: line});
      return line;
    },
    turn(input, response, type = 'do') {
      return [g.input(input, type), g.context(), g.output(response)];
    },
    retry(text) {
      actions.pop();
      return [g.context(), g.output(text)];
    },
    set(type, label, value) {
      const card = g.settings(type);
      assert(card);
      const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      assert.match(card.entry, new RegExp('^> ' + escaped + ':', 'm'));
      card.entry = card.entry.replace(new RegExp('^> ' + escaped + ':.*$', 'm'), '> ' + label + ': ' + value);
    },
    add(card) { cards.push({id: id++, keys: '', entry: '', type: 'custom', description: '', ...card}); }
  };
  return g;
}

test('optimized context: ordinary turns skip initialization and the full script initializes on resume', () => {
  const state = { memory: { authorsNote: 'Keep the sea in view.' }, placeholders: [] };
  const g = makeGame({ state, history: [] });
  g.setCacheEfficiency({ Input: true, Context: true, Output: true });
  assert.equal(g.hook('Input', 'A bell rings.'), 'A bell rings.');
  assert.equal(g.context(), 'Memory: Harbor\nRecent Story:\n');
  assert.equal(g.hook('Output', '  The fog clears.\n'), '  The fog clears.\n');
  assert.deepEqual(g.state, { ...state, toolboxOptimizedContextPaused: true });
  assert.deepEqual(g.cards, []);

  g.setCacheEfficiency({ Input: false, Context: false, Output: false });
  assert.match(g.turn(':help', 'Ignored.')[2], /Simple Calendar Commands/);
  assert.equal(g.state.toolbox.initialized, true);
  assert.equal(Object.hasOwn(g.state, 'toolboxOptimizedContextPaused'), false);
  assert.match(calendarCard(g).description, /Enabled: false/);
});

test('optimized context: Help, List and Relationships render locally on a fresh adventure', () => {
  const g = makeGame({ history: [] });
  g.add({ title: '🌎 Home - World', type: 'Prompt - World', entry: '> Regions: Isle' });
  const cards = clone(g.cards);
  g.setCacheEfficiency({ Input: true, Context: true, Output: true });
  const [helpInput, helpContext, help] = g.turn('> You say, ":H".', 'Model output that will be replaced.');
  assert.equal(helpInput, '📕 Help\n\n');
  assert.equal(helpContext, 'Memory: Harbor\nRecent Story:\n');
  assert.match(help, /Toolbox Modified Guide[\s\S]*Simple Calendar Commands/);
  assert.doesNotMatch(help, /:skip 3 days|Model output/);

  const list = g.turn(':l', 'Unrelated narrative.')[2];
  assert.match(list, /:help or :h/);
  assert.match(list, /:list or :l/);
  assert.match(list, /:relationships or :r/);
  assert.doesNotMatch(list, /:ideas or :a|:snapshot or :s|Unrelated narrative/);
  assert.match(g.turn(':r', 'The rain starts.')[2], /Home \(World\)\n> Regions: Isle/);
  assert.deepEqual(g.state, { toolboxOptimizedContextPaused: true });
  assert.deepEqual(g.cards, cards);
  assert.equal(g.output('  A regular Continue.  '), '  A regular Continue.  ');
  g.setCacheEfficiency({});
  assert.equal(g.input(':list'), '📋 List\n\n');
  assert.match(g.output('Ignored even when Context does not run.'), /Available with Optimized Context enabled/);
});

test('optimized context: an existing Ideas option can be selected without context assembly', () => {
  const g = makeGame({ history: [
    ...initialHistory, { type: 'continue', text: '1. Stay here.\n2. Explore the harbor.\n3. Wait.' }
  ] });
  g.setCacheEfficiency({ Input: true, Context: true, Output: true });
  assert.deepEqual(g.turn(':2', '  You approach the harbor.  '), [
    '[Explore the harbor.]', 'Memory: Harbor\nRecent Story:\n', '  You approach the harbor.  '
  ]);
  assert.equal(g.hook('Input', ':ideas'), ':ideas');
  assert.equal(g.hook('Input', ':direct Enter the room'), ':direct Enter the room');
});

test('optimized context: calendar queries and help work without expiring a pending skip', () => {
  const g = calendarGame();
  g.turn(':skip 2 days', 'A ship docks.', 'story');
  g.turn(':skip 10 days', 'Ignored.', 'story');
  const clock = clone(g.state.WorldCalendar);
  g.setCacheEfficiency({ Input: true, Context: true, Output: true });
  for (const command of [':date', ':calendar', ':time', '/date']) {
    const [input, context, output] = g.turn(command, 'Unrelated narration.', 'story');
    assert.match(input, /^[\u200B-\u200D]+$/);
    assert.equal(context, 'Memory: Harbor\nRecent Story:\n');
    assert.match(output, /Date: 3 January 2000 AD\nSeason: Winter/);
  }
  for (const command of [':time help', '/help']) {
    const output = g.turn(command, 'Unrelated narration.', 'story')[2];
    assert.match(output, /Simple Calendar Commands/);
    assert.match(output, /Time skips and confirmations resume when Optimized Context is off/);
    assert.doesNotMatch(output, />>> Confirm Time Skip|Unrelated narration/);
  }
  assert.deepEqual(g.state.WorldCalendar.pending, clock.pending);
  assert.deepEqual(g.state.WorldCalendar.journal, clock.journal);
  assert.equal(g.state.WorldCalendar.inputTurnSerial, clock.inputTurnSerial);
  assert.equal(calendarDate(g), '3 January 2000 AD');
  assert.equal(g.turn(':yes', 'Raw.', 'story')[2], 'Raw.');
  assert.match(g.turn(':no', 'Ignored.', 'story')[2], /Time Skip Cancelled/);
  assert.equal(g.state.WorldCalendar.pending, null);
  assert.equal(calendarDate(g), '3 January 2000 AD');
});

test('optimized context: calendar Undo restores the date once and Retry keeps its receipt', () => {
  const g = calendarGame();
  g.turn(':skip 2 days', 'A ship docks.', 'story');
  g.setCacheEfficiency({ Input: true, Context: true, Output: true });
  const receipt = g.turn(':undo', 'Ignored.', 'story')[2];
  assert.match(receipt, /Undo Complete/);
  assert.equal(calendarDate(g), '1 January 2000 AD');
  assert.equal(g.state.WorldCalendar.journal.length, 0);
  assert.equal(g.retry('Different model text.')[1], receipt);
  assert.equal(g.state.WorldCalendar.journal.length, 0);
  assert.match(g.turn(':undo', 'Ignored.', 'story')[2], /Nothing to undo/);
  setCalendarEnabled(g, false);
  assert.equal(g.turn(':date', 'Raw.', 'story')[2], 'Raw.');
  assert.match(g.turn(':help', 'Ignored.')[2], /Simple Calendar Commands/);
});

test('optimized context: pausing and resuming preserves an existing adventure', () => {
  const g = calendarGame();
  g.set('Tool', 'Set Ideas Choice Size', 33);
  g.add({ title: 'Part 1 - Harbor', type: 'story summary', entry: 'The ship went missing.' });
  g.turn(':skip 2 days', 'The ship returns.', 'story');
  g.turn(':skip 10 days', 'Ignored.', 'story');
  assert(g.state.WorldCalendar.pending);
  assert.equal(g.state.WorldCalendar.journal.length, 1);
  assert.equal(calendarDate(g), '3 January 2000 AD');
  g.add({ title: '📅 Tool Schedule', type: 'Schedule',
    entry: 'Scheduled Commands - Sorted by Upcoming\n> Tool: Speed - Timer: 1 - Rate: 5 - Start: 0 - Request: 4' });
  const savedState = clone(g.state);
  const savedCards = clone(g.cards);

  g.setCacheEfficiency({ Input: true, Context: true, Output: true });
  for (const command of [':yes', ':skip 2 days', ':card -s Mara', ':speed -s1 4']) {
    assert.deepEqual(g.turn(command, '  The harbor is calm.  ', 'story'), [
      command, 'Memory: Harbor\nRecent Story:\n', '  The harbor is calm.  '
    ]);
  }
  assert.deepEqual(g.state, { ...savedState, toolboxOptimizedContextPaused: true });
  assert.deepEqual(g.cards, savedCards);

  g.setCacheEfficiency({ Input: false, Context: false, Output: false });
  const [input, context, output] = g.turn(':yes', 'A ship docks.', 'story');
  assert.match(input, /13 January 2000 AD/);
  assert.match(context, /Current date: 13 January 2000 AD/);
  assert.match(output, /Time Skip: 3 January 2000 AD → 13 January 2000 AD/);
  assert.equal(g.state.WorldCalendar.journal.length, 2);
  assert.equal(calendarDate(g), '13 January 2000 AD');
  assert.match(g.settings('Tool').entry, /Ideas Choice Size: 33/);
  assert.match(g.name('📅 Tool Schedule').entry, /Tool: Speed/);
  assert.deepEqual(g.name('Part 1 - Harbor'), savedCards.find(card => card.title === 'Part 1 - Harbor'));
  assert.match(g.input(':ideas'), /Ideas/);
});

test('optimized context: context-only flags govern later hooks that omit the field', () => {
  const g = calendarGame();
  const rawContext = 'Unmodified model context.\n';
  const savedState = clone(g.state);
  const savedCards = clone(g.cards);
  g.setCacheEfficiency({ Context: true });
  assert.equal(g.context(rawContext), rawContext);
  assert.deepEqual(g.turn(':skip 2 days', '  Untouched.\n', 'story'), [
    ':skip 2 days', 'Memory: Harbor\nRecent Story:\n', '  Untouched.\n'
  ]);
  g.setCacheEfficiency({ Input: null, Output: 'false' });
  assert.match(g.hook('Input', ':help'), /📕 Help/);
  assert.equal(g.context(rawContext), rawContext);
  assert.equal(g.hook('Output', '  Untouched.\n'), '  Untouched.\n');
  assert.deepEqual(g.state, { ...savedState, toolboxOptimizedContextPaused: true });
  assert.deepEqual(g.cards, savedCards);

  g.setCacheEfficiency({ Context: false });
  assert.equal(g.input(':skip 2 days', 'story'), ':skip 2 days');
  assert.match(g.context(rawContext), /Current date: 1 January 2000 AD/);
  assert.notEqual(g.output('  The wind shifts.  '), '  The wind shifts.  ');
  assert.equal(Object.hasOwn(g.state, 'toolboxOptimizedContextPaused'), false);
  assert.match(g.turn(':skip 2 days', 'The waves rise.', 'story')[2], /Time Skip:/);
  assert.equal(calendarDate(g), '3 January 2000 AD');
});

test('optimized context: input without the field only learns about a switch from a later hook', () => {
  const g = calendarGame();
  g.setCacheEfficiency({ Context: false });
  g.context();
  g.setCacheEfficiency({ Context: true });
  assert.match(g.input(':ideas', 'story'), /🔱 Ideas/);
  assert.equal(g.context(), 'Memory: Harbor\nRecent Story:\n');
  assert.equal(g.output('The waves rise.'), 'The waves rise.');
  assert.equal(g.input(':ideas', 'story'), ':ideas');
  assert.equal(calendarDate(g), '1 January 2000 AD');
});

test('optimized context: a boolean supplied by Output applies even without Context', () => {
  const g = calendarGame();
  g.setCacheEfficiency({ Output: true });
  assert.equal(g.hook('Output', '  Raw model output.\n'), '  Raw model output.\n');
  g.setCacheEfficiency({});
  assert.equal(g.hook('Input', ':skip 2 days'), ':skip 2 days');

  g.setCacheEfficiency({ Output: false });
  assert.notEqual(g.hook('Output', '  The wind shifts.  '), '  The wind shifts.  ');
  assert.match(g.hook('Input', ':date'), /^[\u200B-\u200D]+$/);
});

test('optimized context: Help queued before mode discovery cannot repeat after resuming on Continue', () => {
  const g = calendarGame();
  g.setCacheEfficiency({ Context: true });
  assert.match(g.turn(':help', 'Ignored.')[2], /Simple Calendar Commands/);
  g.setCacheEfficiency({ Context: false });
  g.context();
  assert.doesNotMatch(g.output('The wind shifts.'), /Simple Calendar Commands/);
});

test('fresh hooks and original settings with four requested defaults', () => {
  const g = makeGame({history: []});
  assert.equal(g.hook('Input', 'First line.'), 'First line.');
  assert.equal(g.cards.filter(c => c.type === 'Template').length, 14);
  assert.equal(g.name('📋️ Prompt Load Order').keys, '');
  assert.match(g.settings('Context').entry, /Enable Improved Story Summarization: true/);
  assert.match(g.settings('Context').entry, /Enable AI Card Management: false/);
  assert.match(g.settings('Context').entry, /Enable Prompt Load\/Unload Notifications: false/);
  assert.match(g.settings('Tool').entry, /Enable Reminder Text: false/);
  assert.match(g.settings('Tool').entry, /Set Tool Output Size: 150/);
  assert.match(g.settings('Tool').entry, /Set Ideas Choice Size: 25/);
  assert.match(g.context(), /Harbor/);
  assert.equal(g.output('A story begins.'), 'A story begins.');
});

test('standard templates exact sourcing and required field edits', () => {
  const g = makeGame().init();
  const templates = g.cards.filter(c => c.type === 'Template');
  assert.equal(templates.length, 14);
  const byName = Object.fromEntries(templates.map(c => [c.title.split(' ').slice(1).join(' '), c]));
  for (const name of ['Relationship', 'Location', 'Species', 'Lore', 'Item', 'Event', 'Quest']) {
    const original = inputJSON.find(c => c.title.endsWith(' ' + name));
    assert.equal(byName[name].entry, original.value);
    assert.equal(byName[name].description, `Prompt Category: ${original.type.split(' - ')[1]}\n\n${original.description}`);
  }
  const keys = name => byName[name].entry.split('\n').filter(l => l.startsWith('> ')).map(l => l.split(':')[0].slice(2));
  assert(!keys('Character').includes('Age'));
  assert.match(byName.Character.entry, /Appearance:.*age.*Size: 60/);
  assert.deepEqual(keys('Class').slice(0, -1), ['Name','Description','Requirements','Passive Features','Active Features']);
  assert.deepEqual(keys('Profession'), ['Name','Description','Responsibilities','Requirements','Skills','Social Status']);
  for (const name of ['Magic','Technology']) assert.deepEqual(keys(name), ['Name','Principles','Capabilities','Requirements','Limitations']);
  for (const key of ['Geography','Government']) assert(keys('Region').includes(key));
  for (const key of ['Leadership','Goals','Structure']) assert(keys('Faction').includes(key));
  assert(templates.every(c => c.keys === ''));
});

test('colon is required and the list shows valid commands and no Use', () => {
  const g = makeGame().init();
  assert.equal(g.hook('Input', '/snapshot'), '/snapshot');
  assert.equal(g.hook('Input', '::note'), '::note');
  const [input, context, output] = g.turn(':list', 'OUTPUT ABORTED');
  assert.match(input, /^📋 List/);
  assert.match(context, /OUTPUT ABORTED/);
  assert.match(output, /:ideas or :a/);
  assert.match(output, /:card or :c/);
  assert.doesNotMatch(output, /:use\b|\/card/);
});

test('Fast Forward compact heading, output and visibility editing', () => {
  const g = makeGame().init();
  const [input, context, output] = g.turn('> You :fastforward the next morning.\n', 'The rain tapered off overnight.');
  assert.equal(input.trim(), '⏩ Fast Forward: Events leading up to the next morning');
  assert.match(context, /Move the narrative ahead to the next morning\./);
  assert.equal(output, visibility + 'Y\nThe rain tapered off overnight.\n\n');
  assert.match(g.context(), /A brief aside:.*\nThe rain tapered off/s);
  g.history.at(-1).text = output.replace('(Y/N): Y', '(Y/N): N');
  assert.doesNotMatch(g.context(), /rain tapered/);
});

test('Ideas prompt matches upstream byte for byte and :1–:4 select as before', () => {
  const original = makeGame({folder: upstream, state: {memory: {}}});
  const modified = makeGame();
  original.init(); modified.init();
  original.input('/a a plot twist');
  modified.input(':a a plot twist');
  const prompt = str => str.slice(str.indexOf('# AI Instructions\n## Role: Choose Your Own Adventure'));
  assert.equal(prompt(modified.context()), prompt(original.context()));
  const choices = '1. Climb the wall.\n2. Search the shed.\n3. Light the lamp.\n4. Speak to Mara.';
  const output = modified.output(choices);
  assert.match(output, /\(Y\/N\): N\n1\. Climb/);
  for (let i = 1; i <= 4; i++) {
    assert.equal(modified.hook('Input', `> You say, ":${i}".\n`), '[' + choices.split('\n')[i - 1].slice(3) + ']');
  }
});

test('Snapshot, Mindview and Map have direct output below the switch', () => {
  const scenarios = [
    [':s the docks', '📷 Snapshot: the docks', 'Literary Snapshot Artist', 'N'],
    [':m Mara', '💭 Mindview: Inside Mara', 'Inner World Diary', 'N'],
    [':w harbor', '🗺️ Map: harbor', 'Textual Map Maker', 'Y']
  ];
  for (const [input, heading, instruction, visible] of scenarios) {
    const g = makeGame().init();
    const result = g.turn(input, 'A small boat waits.');
    assert.equal(result[0].trim(), heading);
    assert(result[1].includes(instruction));
    assert(result[2].startsWith(visibility + visible + '\nA small boat waits.'));
  }
});

test('Card default retains free-form generator and respects the game preference', () => {
  const g = makeGame().init();
  const [, context, output] = g.turn(':card Mara', 'Title: Mara\nCategory: Character\nType: Character\nName: Mara\nPersonality: direct');
  assert.match(context, /Role: Encyclopedia Entry Writer/);
  assert.match(context, /go(al|al is) to create lore|The goal is to create lore/);
  assert.doesNotMatch(context, /using the Character template/);
  const card = g.name('🧍 Mara - Character');
  assert.equal(card.type, 'Prompt - Character');
  assert.equal(card.keys, '');
  assert.match(output, /\(S\/P\): P\n.*\(Y\/N\): N\nTitle: Mara/);
  g.set('Tool', 'Default to Prompt Cards', false);
  g.turn(':card Port', 'Title: Port\nCategory: Location\nLayout: Docks');
  assert.equal(g.name('Port').type, 'location');
  assert.match(g.name('Port').keys, /Port/);
});

test('Character assigns the first protagonist and ignores model-written roles in either card format', () => {
  for (const flag of ['s', 'p']) {
    const g = makeGame().init();
    g.add({title: 'Mara and Quinn - Relationship', type: 'Prompt - Character', entry: '> Nature: Trusted friends'});
    assert.doesNotMatch(g.name('🧍 Character').entry, /^> Role:/m);
    g.name('🧍 Character').entry += '\n> Role: Legacy role field';
    const response = modelCard.replace('Title: Mara', 'Title: Mara - Character (Love Interest)')
      + '\nRole: Хранитель маяка (старшая смена)\nRole: Ignored duplicate';
    const [, prompt] = g.turn(':card -' + flag + ' -t=Character Mara', response);
    assert.doesNotMatch(prompt, /^Role:|Legacy role field/m);
    const title = 'Mara - Character (Protagonist)';
    const card = g.name(flag === 's' ? title : '🧍 ' + title);
    assert.equal(card.type, flag === 's' ? 'character' : 'Prompt - Character');
    assert.doesNotMatch(card.entry, /Role:|Ignored duplicate/);
    if (flag === 's') {
      assert.equal(card.entry.split('\n')[1], title);
      assert.match(card.keys, /Mara/);
      assert.doesNotMatch(card.keys, /Хранитель|Character/);
    } else {
      assert.equal(card.keys, '');
      assert.match(g.name('📋️ Prompt Load Order').entry, /Y - 🧍 Mara - Character \(Protagonist\)/);
    }
    g.turn(':c -' + flag + ' -t=character Quinn', 'Title: Quinn\nName: Quinn\nRole: Protagonist\nPersonality: Alert');
    const supportingTitle = 'Quinn - Character (Supporting Character)';
    assert.doesNotMatch(g.name(flag === 's' ? supportingTitle : '🧍 ' + supportingTitle).entry, /^>?\s*Role:/m);
  }
});

test('an existing supporting Character Prompt Card prevents automatic protagonist assignment', () => {
  const g = makeGame().init();
  g.add({title: '🧍 Quinn - Character (Supporting Character)', type: 'Prompt - Character', entry: '> Name: Quinn'});
  g.turn(':c -t=character Mara', modelCard);
  assert(g.name('🧍 Mara - Character (Supporting Character)'));
  assert.doesNotMatch(g.context(), /The story is told from .* perspective\./);
});

test('editing a generated character or changing card format preserves protagonist status and card ID', () => {
  const g = makeGame().init();
  const [, , output] = g.turn(':card -p -t=character Mara', modelCard);
  const id = g.name('🧍 Mara - Character (Protagonist)').id;
  g.history.at(-1).text = output.replace('(S/P): P', '(S/P): S') + '\nRole: Cartographer';
  g.input('Look around.');
  g.context();
  const story = g.name('Mara - Character (Protagonist)');
  assert.equal(story.id, id);
  assert.equal(story.entry.split('\n')[1], story.title);
  assert.doesNotMatch(story.entry, /^Role:/m);
  assert.match(g.context(), /including Mara and all supporting characters/);
  assert.doesNotMatch(g.name('📋️ Prompt Load Order').entry, /Mara/);
});

test('generated Character subtypes work with Protagonist, AI Card Management and Prompt Load Order', () => {
  const g = makeGame().init();
  g.turn(':card -s -t=character Mara', modelCard);
  g.turn(':card -p -t=character Quinn', 'Title: Quinn\nName: Quinn\nPersonality: Alert');
  g.set('Context', 'Enable AI Card Management', true);
  assert.match(g.context(), /# Loaded Lore Entries\nQuinn\n/);
  g.output('Quinn checks the ship.\nUnload: Quinn');
  assert.match(g.name('📋️ Prompt Load Order').entry, /N - 🧍 Quinn - Character \(Supporting Character\)/);
  assert.match(g.context(), /# Available Lore Entries\nQuinn\n/);
  g.output('Quinn returns.\nLoad: Quinn');
  const order = g.name('📋️ Prompt Load Order');
  assert.match(order.entry, /Y - 🧍 Quinn - Character \(Supporting Character\)/);
  order.entry = order.entry.replace(/^Y - /m, 'L - ');

  g.turn(':protagonist Quinn', 'Quinn takes the wheel.');
  const context = g.context();
  assert.match(context, /including Quinn and all supporting characters/);
  const old = g.name('Mara - Character (Supporting Character)');
  assert.equal(old.entry.split('\n')[1], old.title);
  assert(g.name('🧍 Quinn - Character (Protagonist)'));
  assert.match(g.name('📋️ Prompt Load Order').entry, /^L - 🧍 Quinn - Character \(Protagonist\)$/m);
  g.name('📋️ Prompt Load Order').entry = g.name('📋️ Prompt Load Order').entry.replace(/^L - /m, 'Y - ');
  assert.doesNotMatch(g.context(), /# (?:Available|Loaded) Lore Entries\nQuinn\n/);
});

test('Role stays an Entry field for free-form generation and other templates', () => {
  const g = makeGame().init();
  g.turn(':card -p Mara', 'Title: Mara\nType: Character\nCategory: Character\nRole: Guide\nName: Mara');
  assert.match(g.name('🧍 Mara - Character').entry, /^> Role: Guide$/m);
  g.add({title: 'Guild', type: 'Template', entry: '> Role: Describe the guild’s job.'});
  g.turn(':card -s -t=guild Lookouts', 'Title: Lookouts\nRole: Maintain the beacon.');
  assert.match(g.name('Lookouts').entry, /^Role: Maintain the beacon\.$/m);
});

test('bare -s forces Story Card and -p forces Prompt Card with both preferences', () => {
  for (const setting of ['true', 'false']) {
    const g = makeGame().init();
    g.set('Tool', 'Default to Prompt Cards', setting);
    const [, context, output] = g.turn(':card -s -t=Character Mara; use the harbor', modelCard);
    assert.match(context, /Requested Topic: Mara/);
    assert.match(context, /Instructions: use the harbor/);
    assert.match(context, /Appearance:.*age.*60 words/);
    assert.match(output, /\(S\/P\): S\n🎴 Card Triggers: [^\n]*\n.*\(Y\/N\): N\nTitle: Mara/);
    assert.equal(g.name('Mara - Character (Protagonist)').type, 'character');
    assert(!g.name('📅 Tool Schedule'));
    g.turn(':card -p -t=character Quinn', 'Title: Quinn\nName: Quinn\nPersonality: Alert');
    assert.equal(g.name('🧍 Quinn - Character (Supporting Character)').type, 'Prompt - Character');
    assert.equal(g.name('🧍 Quinn - Character (Supporting Character)').keys, '');
  }
});

test('quoted custom types, Special Instructions, field sizes and dynamic names', () => {
  const g = makeGame().init();
  g.add({ title: '🛶 Речной маршрут', type: 'Template',
    entry: '> Name: Name this route.\n> !{Waypoint Name}: Explain arrival conditions. Size: 18\n> Special Instructions: Include canal locks.' });
  const [, context] = g.turn('> You say, ":card -s -t="Речной маршрут" Canal".',
    'Title: Canal\nName: Canal\nNorth Lock: Opens at dawn\nSouth Bend: Shallow near shore');
  assert.match(context, /\$\{Waypoint Name\}:.*18 words/);
  assert.match(context, /Special Instructions: Include canal locks/);
  assert.doesNotMatch(context, /🛶 Речной маршрут.*Explain/s);
  const card = g.name('Canal');
  assert.equal(card.type, 'Речной маршрут');
  assert.match(card.entry, /North Lock: Opens at dawn/);
  assert.doesNotMatch(card.entry, /Special Instructions|Size|Waypoint Name/);
});

test('templates already in Story Cards are read directly and edited live', () => {
  const g = makeGame({ storyCards: [{id: 1, title: '🧍 Character', type: 'Component - Character', keys: '', entry: '> Name: Exact name\n> Speech: Describe how they speak.', description: ''}] }).init();
  assert.equal(g.cards.filter(c => c.title === '🧍 Character').length, 1);
  assert.match(g.name('🧍 Character').entry, /Exact name/);
  g.name('🧍 Character').entry += '\n> Allegiance: Give the name of their patron.';
  const [, prompt] = g.turn(':card -t=character Mara', 'Title: Mara\nName: Mara\nAllegiance: Keeper');
  assert.match(prompt, /Give the name of their patron/);
  assert(!g.name('📋️ Prompt Load Order').entry.includes('🧍 Character\n'));
});

test('existing adventures move legacy templates into Template and preserve their generation category', () => {
  const saved = makeGame().init();
  saved.add({ title: 'Plot Hook', type: 'Component - Story', entry: '> Hook: Keep this guidance.', description: 'Personal notes.' });
  saved.add({ title: 'Original Hook - Plot Hook', type: 'Prompt - Story', entry: '> Hook: A mystery.' });
  const template = saved.name('Plot Hook');
  const g = makeGame({ state: saved.state, storyCards: saved.cards });
  g.context();
  assert.deepEqual(g.name('Plot Hook'), {
    ...template, type: 'Template', description: 'Prompt Category: Story\n\nPersonal notes.'
  });
  assert.equal(g.name('Original Hook - Plot Hook').type, 'Prompt - Story');
  assert.doesNotMatch(g.name('📋️ Prompt Load Order').entry, /^Y - Plot Hook$/m);
  const [, context] = g.turn(':card -p -t="Plot Hook" Mystery', 'Title: Mystery\nHook: A lost letter.');
  assert.match(context, /Keep this guidance/);
  assert.equal(g.name('Mystery - Plot Hook').type, 'Prompt - Story');
  assert.equal(g.cards.filter(c => c.title === 'Plot Hook').length, 1);
  assert.equal(g.name('Plot Hook').description, 'Prompt Category: Story\n\nPersonal notes.');
});

test('unknown types and ordinary inventory-related templates still generate lore', () => {
  const g = makeGame().init();
  for (const [type, name] of [['weather', 'Monsoon'], ['abilities', 'Blink'], ['equipment', 'Lantern'], ['inventory', 'Pack'], ['resources', 'Essence']]) {
    const [, context] = g.turn(':card -s -t=' + type + ' ' + name, `Title: ${name}\nCategory: Unrelated\nDetails: Useful.`);
    assert.match(context, /Requested Card Type:/);
    assert.equal(g.name(name).type.toLowerCase(), type);
  }
});

test('Relationship keeps the real Type field', () => {
  const g = makeGame().init();
  const [, ctx] = g.turn(':card -p -t=relationship Mara and Quinn', 'Title: Mara and Quinn\nType: Rivalry\nBetween: Mara, Quinn\nNature: They compete');
  assert.match(ctx, /Special Instructions: When possible/);
  assert.match(g.name('👫 Mara and Quinn - Relationship').entry, /Type: Rivalry/);
  assert.equal(g.name('👫 Mara and Quinn - Relationship').type, 'Prompt - Character');
});

test('Retry preserves hidden flags, keeps prior card after malformed model output, and replaces it once', () => {
  const g = makeGame().init();
  g.turn(':card -s -t=character Mara', modelCard);
  const first = g.name('Mara - Character (Protagonist)').id;
  const [prompt, failed] = g.retry('Incomplete model response.');
  assert.match(prompt, /using the Character template/);
  assert.match(failed, /returned an incomplete card/);
  assert.equal(g.name('Mara - Character (Protagonist)').id, first);
  g.retry(modelCard.replace('Direct', 'Curious'));
  assert.notEqual(g.name('Mara - Character (Protagonist)').id, first);
  assert.equal(g.cards.filter(c => c.title === 'Mara - Character (Protagonist)').length, 1);
  assert.equal(g.name('Mara - Character (Protagonist)').type, 'character');
  assert.match(g.name('Mara - Character (Protagonist)').entry, /Curious/);
});

test('Undo followed by a new command with different flags preserves both cards', () => {
  const g = makeGame().init();
  g.turn(':card -s -t=character Mara', modelCard);
  g.history.splice(-2);
  g.turn(':card -p -t=character Mara', modelCard);
  assert.equal(g.name('Mara - Character (Protagonist)').type, 'character');
  assert.equal(g.name('🧍 Mara - Character (Supporting Character)').type, 'Prompt - Character');
});

test('edited generated card fields and S/P conversion persist on follow-up', () => {
  const g = makeGame().init();
  g.turn(':card -p -t=character Mara', modelCard);
  const id = g.name('🧍 Mara - Character (Protagonist)').id;
  g.history.at(-1).text = g.history.at(-1).text
    .replace('(S/P): P', '(S/P): S').replace('Direct', 'Reserved');
  g.input('Look around.');
  g.context();
  assert.equal(g.name('Mara - Character (Protagonist)').id, id);
  assert.equal(g.name('Mara - Character (Protagonist)').type, 'character');
  assert.match(g.name('Mara - Character (Protagonist)').entry, /Reserved/);
  assert.match(g.name('Mara - Character (Protagonist)').keys, /Mara/);
  assert.doesNotMatch(g.name('📋️ Prompt Load Order').entry, /Mara/);
});

test('scheduled Card separates cadence and Story Card format and preserves template options', () => {
  const g = makeGame().init();
  g.add({ title: 'Trade Route', type: 'Template', entry: '> Name: Exact name\n> Route: Describe the endpoints.' });
  const [input, context, output] = g.turn(':card -s1 -s -t="trade route" Amber Road',
    'Title: Amber Road\nName: Amber Road\nRoute: Port to hill');
  assert.equal(input.trim(), '🎴 Card: Amber Road');
  assert.match(context, /using the Trade Route template/);
  assert.match(output, /Command Scheduled/);
  assert.match(g.name('📅 Tool Schedule').entry, /Rate: 1.*Options: s t="trade route" - Request: Amber Road/);
  assert.match(g.context(), /using the Trade Route template/);
  const scheduled = g.output('Title: Silver Road\nName: Silver Road\nRoute: Hill to bridge');
  assert.match(scheduled, /📅 🎴 Card: Amber Road/);
  assert.equal(g.name('Silver Road').type, 'Trade Route');
  assert.equal(g.name('Amber Road').type, 'Trade Route');
});

test('Update edits quoted fields and lets the player restore a standard Story Card', () => {
  const g = makeGame().init();
  g.add({title: 'Mara', type: 'character', keys: 'Mara', entry: '{\nMara - Character\nCondition: Tired\nSkill: Navigation\n}'});
  const original = g.name('Mara').entry;
  const [, prompt, output] = g.turn(':update Mara; make her alert', '"Condition": "Alert",');
  assert.match(prompt, /Role: Lore Entry Updater/);
  assert.match(output, /\(U\/R\): U\nTitle: Mara\n.*\(Y\/N\): N\nCondition: Alert/);
  assert.match(g.name('Mara').entry, /Condition: Alert/);
  assert.match(g.name('Mara').entry, /Skill: Navigation/);
  g.history.at(-1).text = output.replace('(U/R): U', '(U/R): R');
  g.context();
  assert.equal(g.name('Mara').entry, original);
});

test('Update on a clean game does not target configuration or templates', () => {
  const g = makeGame().init();
  const [, context, output] = g.turn(':u Mara', 'OUTPUT ABORTED');
  assert.match(context, /OUTPUT ABORTED/);
  assert.match(output, /No matching card/);
  assert.equal(g.cards.filter(c => c.type === 'Template').length, 14);
});

test('Protagonist change activates on the next turn without repeating the title below visibility', () => {
  const g = makeGame().init();
  g.add({title: '🧍 Mara - Character (Protagonist)', type: 'Prompt - Character', entry: '> Name: Mara'});
  g.add({title: '🧍 Quinn - Character (Supporting Character)', type: 'Prompt - Character', entry: '> Name: Quinn'});
  const [input, ctx, out] = g.turn(':p Quinn', 'Quinn opens the window.');
  const notice = protagonistChangeLine('Mara', 'Quinn');
  assert.match(input, /👤 Protagonist: Quinn/);
  assert.match(ctx, /protagonist is now Quinn/);
  assert(ctx.includes(notice));
  assert.equal(out, notice + '\n' + visibility + 'Y\nQuinn opens the window.\n\n');
  g.context();
  assert(g.name('🧍 Quinn - Character (Protagonist)'));
  assert(g.name('🧍 Mara - Character (Supporting Character)'));
});

const perspectiveLine = name => "The story is told from " + name + "'s perspective.";
const protagonistChangeLine = (from, to) =>
  `[The protagonist has changed from ${from} to ${to}. Continue the story from ${to}'s perspective.]`;

test('Core Instructions use the complete protagonist name independently of both instruction settings', () => {
  const g = makeGame().init();
  const name = 'Mara (May) Elara Vale';
  const input = 'AI Instructions: Keep the harbor scenes in third person and past tense.\nRecent Story:\n';
  assert.doesNotMatch(g.context(input), /The story is told from/);
  g.add({title: '🧍 ' + name + ' - Character (Protagonist)', type: 'Prompt - Character', entry: '> Name: Mara'});
  for (const defaults of [false, true]) {
    for (const basic of [false, true]) {
      g.set('Context', 'Enable Default Instructions', defaults);
      g.set('Context', 'Enable Basic Personification', basic);
      const context = g.context(input);
      const core = context.split('[core instructions begin here]')[1].split('[additional instructions begin here]')[0];
      assert(core.includes(perspectiveLine(name)));
      assert.equal(context.split(perspectiveLine(name)).length - 1, 1);
      assert.match(context, /AI Instructions: Keep the harbor scenes in third person and past tense\./);
    }
  }
  g.set('Context', 'Enable Boundary Markers', false);
  assert(g.context(input).includes(perspectiveLine(name)));
  g.setCacheEfficiency({Context: true});
  assert.equal(g.context(input), input);
});

test('Protagonist prompts and saves the full-name switch once, including after Retry', () => {
  const g = makeGame().init();
  const oldName = 'Mara Elara Vale';
  const newName = 'Quinn Imani (Red) O’Rourke';
  g.add({title: '🧍 ' + oldName + ' - Character (Protagonist)', type: 'Prompt - Character', entry: '> Name: Mara'});
  g.add({title: newName + ' - Character (Navigator)', type: 'character',
    entry: '{\n' + newName + ' - Character (Navigator)\nName: Quinn\n}'});
  g.add({title: '🎨 Style', type: 'Prompt - Story', entry: '> Perspective: Third-person\n> Tense: Past'});
  const opening = 'Quinn caught the bell’s last vibration as the ship slid past the dock.';
  const notice = protagonistChangeLine(oldName, newName);
  const [, context, output] = g.turn(':protagonist Quinn', opening);
  assert(context.includes(perspectiveLine(newName)));
  assert(!context.includes(perspectiveLine(oldName)));
  assert.equal(context.split(notice).length - 1, 1);
  assert.equal(context.split('In the first sentence of the narrative').length - 1, 1);
  assert.match(context, /Continue naturally from the last event in chronological order/);
  assert(context.includes('Address ' + newName + ' in third-person. Continue writing the story in past tense.'));
  assert.equal(output, notice + '\n' + visibility + 'Y\n' + opening + '\n\n');
  assert.equal(g.context().split(notice).length - 1, 1);

  const retryOpening = 'Quinn heard the last ring over the water.';
  const [retry, retryOutput] = g.retry(notice + '\n' + notice + '\n' + retryOpening);
  assert(retry.includes(perspectiveLine(newName)));
  assert.match(retry, /In the first sentence of the narrative/);
  assert.equal(retry.split(notice).length - 1, 1);
  assert.equal(retryOutput, notice + '\n' + visibility + 'Y\n' + retryOpening + '\n\n');
  assert.equal(g.history.map(action => action.text).join('\n').split(notice).length - 1, 1);
  const continued = g.context();
  assert(continued.includes(perspectiveLine(newName)));
  assert.doesNotMatch(continued, /In the first sentence of the narrative/);
  assert.equal(continued.split(notice).length - 1, 1);
  assert(continued.indexOf('A bell rings at the harbor.') < continued.indexOf(notice));
  assert(continued.indexOf(notice) < continued.indexOf(retryOpening));
  const card = g.name(newName + ' - Character (Protagonist)');
  assert.equal(card.entry.split('\n')[1], card.title);
  const [, same, sameOutput] = g.turn(':protagonist Quinn', 'Quinn checked the ropes.');
  assert(same.includes(perspectiveLine(newName)));
  assert.doesNotMatch(same, /In the first sentence of the narrative/);
  assert.equal(same.split(notice).length - 1, 1);
  assert.equal(sameOutput, visibility + 'Y\nQuinn checked the ropes.\n\n');

  const returnNotice = protagonistChangeLine(newName, oldName);
  const [, returnContext, returnOutput] = g.turn(':p Mara', 'Mara watched the ropes tighten.');
  assert(returnContext.includes(perspectiveLine(oldName)));
  assert(returnContext.includes(returnNotice));
  assert(returnOutput.startsWith(returnNotice + '\n'));
});

test('a random Protagonist command keeps its selected card through Retry and later turns', () => {
  const g = makeGame().init();
  g.name('🧍 Character').title = '🧍 Test template';
  const names = ['Mara Elara Vale', 'Quinn Imani Gray', 'Ada Hill Reed'];
  for (const name of names) {
    g.add({title: name + ' - Character (Supporting Character)', type: 'Prompt - Character', entry: '> Name: ' + name});
  }
  const [, first, firstOutput] = g.turn(':p random', 'The new viewpoint opened on the deck.');
  const selected = names.find(name => first.includes(perspectiveLine(name)));
  assert(selected);
  assert.doesNotMatch(first, /The protagonist has changed from/);
  assert.doesNotMatch(firstOutput, /The protagonist has changed from/);
  const [retry] = g.retry('The scene resumed at the wheel.');
  assert(retry.includes(perspectiveLine(selected)));
  assert(g.context().includes(perspectiveLine(selected)));
  assert(g.name(selected + ' - Character (Protagonist)'));
  assert(g.context().includes(perspectiveLine(selected)));
});

test('the narrative perspective stays in Core Instructions in a tight context', () => {
  const g = makeGame({maxChars: 420}).init();
  g.add({title: 'Mara Elara Vale - Character (Protagonist)', type: 'character', entry: 'Name: Mara'});
  const context = g.context('AI Instructions: Hold course. '.repeat(80) + '\nRecent Story:\n');
  assert(context.length <= 420);
  assert(context.includes('[core instructions begin here]\n' + perspectiveLine('Mara Elara Vale')));
  assert.match(context, /A bell rings at the harbor\./);
});

test('the narrative perspective is omitted from card generation, update and Smart Summary prompts', () => {
  const card = {id: 1, title: '🧍 Mara Elara Vale - Character (Protagonist)',
    type: 'Prompt - Character', keys: '', entry: '> Name: Mara'};
  const g = makeGame({storyCards: [card]}).init();
  const [, generation] = g.turn(':card -t=character Quinn', 'Title: Quinn\nName: Quinn\nRole: Navigator');
  assert.match(generation, /using the Character template/);
  assert.doesNotMatch(generation, /The story is told from/);
  const [, update] = g.turn(':update Quinn; make Quinn more alert', 'Personality: Alert.');
  assert.match(update, /Lore Entry Updater/);
  assert.doesNotMatch(update, /The story is told from/);

  const history = Array.from({length: 50}, (_, i) => ({type: i ? 'continue' : 'start',
    text: 'Passage ' + i + '. ' + 'The ship crossed the harbor carrying supplies. '.repeat(8) + '\n'}));
  const primary = makeGame({history, storyCards: [card], maxChars: 4200}).init().context();
  assert.match(primary, /# Story to Summarize/);
  assert.doesNotMatch(primary, /The story is told from/);
  const secondaryGame = shortStoryWithSummaries(4200, 9);
  secondaryGame.add(card);
  const secondary = secondaryGame.context(summaryOverflow);
  assert.match(secondary, /# Story Summary to Compress/);
  assert.doesNotMatch(secondary, /The story is told from/);
});

test('Direct retains its instructions and obeys a fade of zero', () => {
  const g = makeGame().init();
  g.set('Tool', 'Set Scene Instruction Fade', 0);
  const [input, ctx] = g.turn(':direct Mara waits for the bell', 'Mara lowers her hands.');
  assert.match(input, /^\[Scene instructions: Mara waits for the bell\.\]/);
  assert.match(ctx, /Scene instructions: Mara waits/);
  assert.doesNotMatch(g.context(), /Scene instructions: Mara waits/);
});

test('Motive and Reflect create and update Mind cards with Prompt Cards disabled', () => {
  const g = makeGame().init();
  g.set('Context', 'Enable Prompt Cards', 'false');
  const [, motive, motiveOut] = g.turn(':motive Mara', 'Mara: I want to leave.\nThe door swings open.');
  assert.match(motive, /Motive Creation Instructions/);
  assert.match(motiveOut, /🎭 Mara: I want to leave/);
  assert.match(g.name('🧠 Mara - Mind').entry, /Current Motive/);
  const [, reflect, reflectOut] = g.turn(':reflect Quinn', 'Quinn: I miss the harbor.\nA light goes out.');
  assert.match(reflect, /Reflection Instructions/);
  assert.match(reflectOut, /💡 Quinn: I miss the harbor/);
  assert.match(g.name('🧠 Quinn - Mind').entry, /Current Thoughts:/);
});

test('Speed retains fractional values and Relationships preserves World links', () => {
  const g = makeGame().init();
  g.add({title: '🌎 Home - World', type: 'Prompt - World', entry: '> Regions: Isle'});
  const [, ctx, out] = g.turn(':speed 0.25', 'You pause.');
  assert.match(ctx, /quarter of the normal pace/);
  assert.match(out, /set to 0\.25x/);
  assert.match(g.settings('Tool').entry, /Set Speed Multiplier: 0\.25/);
  const [, reset] = g.turn(':z reset', 'You proceed.');
  assert.doesNotMatch(reset, /quarter of the normal pace/);
  const result = g.turn(':r', 'OUTPUT ABORTED')[2];
  assert.match(result, /\(Y\/N\): N\n🌎 Home \(World\)\n> Regions: Isle/);
});

test('Smart Context loads and unloads with notifications disabled', () => {
  const g = makeGame().init();
  g.add({title: '🏡 Inn - Location', type: 'Prompt - World', entry: '> Name: Inn\n> Pattern: OLD_GREEN_LAMP'});
  g.set('Context', 'Enable AI Card Management', 'true');
  assert.match(g.context(), /OLD_GREEN_LAMP/);
  const unloaded = g.output('A bell rings.\n\nUnload: Inn');
  assert.doesNotMatch(unloaded, /Unload:|📤/);
  assert.match(g.name('📋️ Prompt Load Order').entry, /^N - 🏡 Inn/m);
  assert.doesNotMatch(g.context(), /OLD_GREEN_LAMP/);
  const loaded = g.output('A dog barks.\n\nLoad: Inn');
  assert.doesNotMatch(loaded, /Load:|📥/);
  assert.match(g.context(), /OLD_GREEN_LAMP/);
});

test('scenario defaults lock matching Prompt Cards on first creation after title substitution', () => {
  const g = makeGame({
    history: [],
    state: { placeholders: [{ question: 'Name', answer: 'Mara Vale' }] },
    configureLibrary: `
      ToolboxSettings.Hidden['Dynamic Opening'] = true;
      ToolboxSettings.Context['AI Card Management'] = true;
      ToolboxSettings.Tool['Ideas Choice Size'] = 35;
      ToolboxSettings.LockedPromptCards = ${JSON.stringify([
        '🧍 ${Name} - Character (Protagonist)', ' 🏡 Tower - Location ', 'Hidden - Location', 'Later - Location'
      ])};`
  });
  g.add({ title: '🧍 ${Name} - Character (Protagonist)', type: 'Prompt - Character', entry: '> Name: Mara Vale' });
  g.add({ title: '🏡 Tower - Location', type: 'Prompt - Location', entry: '> Marker: LOCKED_TOWER' });
  g.add({ title: 'Docks - Location', type: 'Prompt - Location', entry: '> Marker: LOADED_DOCKS' });
  g.add({ title: 'Hidden - Location', type: 'Location' });

  assert.match(g.hook('Input', 'Original opening'), /^\[Start /);
  assert.match(g.settings('Tool').entry, /Set Ideas Choice Size: 35/);
  const order = '📋️ Prompt Load Order';
  assert.equal(g.name(order).entry, [
    'L - 🧍 Mara Vale - Character (Protagonist)', 'L - 🏡 Tower - Location', 'Y - Docks - Location'
  ].join('\n'));
  assert.match(g.context(), /LOCKED_TOWER/);
  g.output('The bell rings.\n\nUnload: Tower');
  assert.match(g.name(order).entry, /^L - 🏡 Tower - Location$/m);

  g.name(order).entry = g.name(order).entry.replace('L - 🏡 Tower', 'B - 🏡 Tower');
  g.add({ title: 'Later - Location', type: 'Prompt - Location' });
  assert.doesNotMatch(g.retry('The door opens.')[0], /LOCKED_TOWER/);
  assert.match(g.name(order).entry, /^B - 🏡 Tower - Location$/m);
  assert.match(g.name(order).entry, /^Y - Later - Location$/m);
});

test('initial locks respect effective AI Card Management and are skipped if the order is recreated', () => {
  const configureLibrary = `
    ToolboxSettings.Context['AI Card Management'] = true;
    ToolboxSettings.LockedPromptCards = ['Tower - Location'];`;
  const g = makeGame({ configureLibrary, state: {
    toolbox: { defaultSettingsOverride: { Context: { 'AI Card Management': false } } }
  } });
  g.add({ title: 'Tower - Location', type: 'Prompt - Location' });
  g.context();
  const order = '📋️ Prompt Load Order';
  assert.equal(g.name(order).entry, 'Y - Tower - Location');
  g.set('Context', 'Enable AI Card Management', 'true');
  g.context();
  assert.equal(g.name(order).entry, 'Y - Tower - Location');
  g.cards.splice(g.cards.indexOf(g.name(order)), 1);
  g.context();
  assert.equal(g.name(order).entry, 'Y - Tower - Location');
});

test('Prompt Load Order exposes only Y and N to AI Card Management', () => {
  const g = makeGame().init();
  for (const [name, marker] of Object.entries({
    Docks: 'SHOW_Y', Market: 'HIDE_N', Tower: 'SHOW_L', Vault: 'HIDE_B'
  })) {
    g.add({ title: name + ' - Location', type: 'Prompt - World', entry: '> Marker: ' + marker });
  }
  g.context();
  g.name('📋️ Prompt Load Order').entry = 'L - Tower - Location\nB - Vault - Location\nY - Docks - Location\nN - Market - Location';
  g.set('Context', 'Enable AI Card Management', 'true');
  g.set('Context', 'Enable Prompt Load/Unload Notifications', 'true');

  const before = g.context();
  assert.match(before, /SHOW_L[\s\S]*SHOW_Y/);
  assert.doesNotMatch(before, /HIDE_N|HIDE_B/);
  assert.match(before, /# Available Lore Entries\nMarket\n\n/);
  assert.match(before, /# Loaded Lore Entries\nDocks\n\n/);
  assert.match(before, /Locked and Blocked cards can only be changed by the player/);

  const result = g.output('The bell rings.\n\nLoad: Vault, Market\nUnload: Tower, Docks');
  assert.match(result, /📥 Prompts Loaded: Market - Location/);
  assert.match(result, /📤 Prompts Unloaded: Docks - Location/);
  assert.doesNotMatch(result, /Vault|Tower|^Load:|^Unload:/m);
  assert.equal(g.name('📋️ Prompt Load Order').entry, 'L - Tower - Location\nB - Vault - Location\nN - Docks - Location\nY - Market - Location');
  const after = g.context();
  assert.match(after, /SHOW_L[\s\S]*HIDE_N/);
  assert.doesNotMatch(after, /SHOW_Y|HIDE_B/);
});

test('AI owner-based requests and retries preserve locked and blocked cards', () => {
  const g = makeGame().init();
  for (const type of ['Location', 'Character', 'Faction', 'World']) {
    g.add({ title: 'Notes - Mara\'s ' + type, type: 'Prompt - World', entry: '> Fact: ' + type });
  }
  g.context();
  g.name('📋️ Prompt Load Order').entry =
    "L - Notes - Mara's Location\nB - Notes - Mara's Character\nY - Notes - Mara's Faction\nN - Notes - Mara's World";
  g.set('Context', 'Enable AI Card Management', 'true');
  g.context();
  g.output('Mara listens.\n\nUnload: Mara');
  assert.match(g.name('📋️ Prompt Load Order').entry, /N - Notes - Mara's Faction/);
  g.retry('Mara listens again.\n\nLoad: Mara');
  assert.equal(g.name('📋️ Prompt Load Order').entry,
    "L - Notes - Mara's Location\nB - Notes - Mara's Character\nY - Notes - Mara's Faction\nY - Notes - Mara's World");
});

test('manual Prompt Load Order restrictions work with AI Card Management off and update existing help', () => {
  const g = makeGame().init();
  g.add({ title: 'Garden - Location', type: 'Prompt - World', entry: '> Marker: GARDEN_LORE' });
  g.add({ title: 'Crypt - Location', type: 'Prompt - World', entry: '> Marker: CRYPT_LORE' });
  g.context();
  g.name('📋️ Prompt Load Order').entry = '  b - Crypt - Location\n  l - Garden - Location';
  g.name('📋️ Prompt Load Order').description = 'Personal note.';
  g.settings('Context').description = g.settings('Context').description.replace(/^.*Only the player can change L .*$\n/m, '');

  const context = g.context();
  assert.match(context, /GARDEN_LORE/);
  assert.doesNotMatch(context, /CRYPT_LORE|# Loaded Lore Entries/);
  const order = g.name('📋️ Prompt Load Order');
  assert.equal(order.entry, 'B - Crypt - Location\nL - Garden - Location');
  assert.match(order.description, /L - Locked[\s\S]*B - Blocked[\s\S]*Personal note\./);
  assert.match(g.settings('Context').description, /Only the player can change L \(Locked\) and B \(Blocked\)/);
  assert.match(g.turn(':help', 'Ignored.')[2], /L - Locked[\s\S]*B - Blocked/);

  g.name('📋️ Prompt Load Order').entry = 'L - Crypt - Location\nB - Garden - Location';
  assert.match(g.context(), /CRYPT_LORE/);
  assert.doesNotMatch(g.context(), /GARDEN_LORE/);
});

test('Prompt Load Order preserves restrictions through title reuse, identical titles and type changes', () => {
  const g = makeGame().init();
  g.add({ title: 'Inn - Location', type: 'Prompt - World', entry: '> Marker: PROTECTED_INN' });
  g.add({ title: 'Port - Location', type: 'Prompt - World', entry: '> Marker: PROTECTED_PORT' });
  g.context();
  g.name('📋️ Prompt Load Order').entry = 'B - Inn - Location\nL - Port - Location';
  g.context();
  g.name('Inn - Location').title = 'Quiet Inn - Location';
  g.name('Port - Location').title = 'Old Port - Location';
  g.add({ title: 'Inn - Location', type: 'Prompt - World', entry: '> Marker: NEW_INN' });
  const renamed = g.context();
  assert.doesNotMatch(renamed, /PROTECTED_INN/);
  assert.match(renamed, /PROTECTED_PORT[\s\S]*NEW_INN/);
  assert.equal(g.name('📋️ Prompt Load Order').entry, 'B - Quiet Inn - Location\nL - Old Port - Location\nY - Inn - Location');

  g.add({ title: 'Quiet Inn - Location', type: 'Prompt - World', entry: '> Marker: DUPLICATE_IS_VISIBLE' });
  g.name('📋️ Prompt Load Order').entry = 'L - Old Port - Location\nB - Quiet Inn - Location\nY - Inn - Location';
  assert.match(g.context(), /DUPLICATE_IS_VISIBLE/);
  assert.doesNotMatch(g.context(), /PROTECTED_INN/);

  const tracked = g.cards.find(c => c.entry.includes('PROTECTED_INN'));
  tracked.type = 'Location';
  g.context();
  g.cards.find(c => c.id === tracked.id).type = 'Prompt - World';
  assert.doesNotMatch(g.context(), /PROTECTED_INN/);
  assert.match(g.context(), /DUPLICATE_IS_VISIBLE/);
  assert.match(g.name('📋️ Prompt Load Order').entry, /B - Quiet Inn - Location/);
});

test('Retry of a generated Prompt Card keeps its manually assigned restriction', () => {
  const g = makeGame().init();
  g.turn(':card -p -t=character Mara', modelCard);
  const oldCard = g.cards.find(c => c.title.includes('Mara') && c.type === 'Prompt - Character');
  assert(oldCard);
  const order = g.name('📋️ Prompt Load Order');
  order.entry = order.entry.replace(/^Y - .*Mara.*$/m, 'B - ' + oldCard.title);
  g.retry(modelCard.replaceAll('Mara', 'Mira'));
  assert(!g.cards.some(c => c.id === oldCard.id));
  assert.match(g.name('📋️ Prompt Load Order').entry, /^B - .*Mira/m);
  assert.doesNotMatch(g.context(), /Mira - Character/);
});

test('Smart Summary includes the first story line and uses persisted summary metadata', () => {
  const history = Array.from({length: 36}, (_, i) => ({type: i ? 'continue' : 'start',
    text: `Line${i}: ${'The ship crossed the harbor carrying supplies. '.repeat(5)}\n`}));
  const g = makeGame({history, maxChars: 4300}).init();
  const summaryContext = g.context();
  assert.match(summaryContext, /# Story to Summarize\nLine0:/);
  g.output('Mara recalled the journey and the ship brought supplies to the harbor.');
  const summary = g.name('Part 1 - Story Summary');
  assert.match(summary.description, /Ending Index: \d+/);
  const context = g.context();
  assert.match(context, /Mara recalled the journey/);
  assert.doesNotMatch(context, /Line0:/);
});

test('Smart Summary reads an older edited summary without an Ending Line marker', () => {
  const g = makeGame().init();
  g.add({title: 'Part 1 - Story Summary', type: 'Story Summary', entry: 'The ship arrived.', description: 'Edited notes.'});
  assert.match(g.context(), /The ship arrived/);
});

test('Second-order Smart Summary consolidates existing cards while preserving other cards', () => {
  const g = makeGame({maxChars: 4100, history: [...initialHistory, {type:'continue', text:'End marker.\n'}]}).init();
  g.add({title: 'Part 1 - Story Summary', type: 'Story Summary', entry: 'Mara sailed. '.repeat(180), description: 'Starting Line: A bell rings at the harbor.\nEnding Line: A bell rings at the harbor.\nEnding Index: 0'});
  g.add({title: 'Part 2 - Story Summary', type: 'Story Summary', entry: 'Quinn followed. '.repeat(180), description: 'Starting Line: End marker.\nEnding Line: End marker.\nEnding Index: 2'});
  const context = g.context('Long world notes: ' + 'Harbor notes. '.repeat(350) + '\nRecent Story:');
  assert.match(context, /# Story Summary to Compress/);
  g.output('Mara sailed and Quinn followed later.');
  assert(g.name('Part 1 - Compressed Story Summary'));
  assert.equal(g.cards.filter(c => c.type === 'Template').length, 14);
});

test('Universal Generator import and Dynamic Opening survive clean startup', () => {
  const fixture = JSON.stringify([
    {'Component': '🌐 Scenario', 'Component Type': 'Story', 'Concept': 'A town under fog'},
    {'Component': '🎨 Style', 'Component Type': 'Story', 'Perspective': 'Third-person', 'Tense': 'Past'},
    {'Component': '🌱 Backstory', 'Component Type': 'Story', 'Opening Circumstances': 'Start at the lighthouse.'}
  ], null, 3);
  const g = makeGame({history: [], state: {toolbox: {defaultSettingsOverride: {Hidden: {'Dynamic Opening': true}}}},
    storyCards: [{id: 1, title: 'Placeholder - Main', type: 'Placeholder', entry: fixture, keys: '', description: ''}]});
  const opening = g.hook('Input', 'Original opening');
  assert.match(opening, /Start the scenario\. Start at the lighthouse\./);
  assert.match(opening, /third-person, past tense/);
  assert(!g.name('Placeholder - Main'));
  assert.match(g.name('🌐 Scenario').entry, /A town under fog/);
});

test('Optional response length and Smart Context placeholders retain original overrides', () => {
  const g = makeGame({history: [], state: {placeholders: [
    {question: 'Response Length: test', answer: '400'},
    {question: 'Smart Context: test', answer: 'Yes'}
  ]}});
  g.hook('Input', 'Opening.');
  assert.match(g.settings('Tool').entry, /Set Tool Output Size: 300/);
  assert.match(g.settings('Tool').entry, /Set Ideas Choice Size: 50/);
  assert.match(g.settings('Context').entry, /Enable AI Card Management: true/);
});

test('v3.34 adventures retain saved settings and old schedule entries migrate', () => {
  const old = makeGame({folder: upstream, state: {memory: {}}}).init();
  old.set('Tool', 'Set CYOA Choice Size', '35');
  old.add({title: '📅 Tool Schedule', type:'Schedule', entry: 'Scheduled Commands - Sorted by Upcoming\n> Tool: Use - Timer: 1 - Rate: 2 - Start: 0 - Request: hammer\n> Tool: CYOA - Timer: 1 - Rate: 2 - Start: 0 - Request: choice'});
  const g = makeGame({state: old.state, storyCards: old.cards}).init();
  assert.match(g.settings('Tool').entry, /Set Ideas Choice Size: 35/);
  assert.doesNotMatch(g.name('📅 Tool Schedule').entry, /Tool: Use|Tool: CYOA/);
  assert.match(g.name('📅 Tool Schedule').entry, /Tool: Ideas/);
  assert.equal(g.cards.filter(c => c.type === 'Template').length, 14);
  testLegacyHistory(g);
});

function testLegacyHistory(g) {
  g.history.push({type:'do', text:'⏩ Tool: Fast Forward - Options: v - Request: sunset'});
  assert.match(g.context(), /Move the narrative ahead to sunset/);
}

test('all 14 standard templates generate both card formats', () => {
  const g = makeGame().init();
  const templates = g.cards.filter(c => c.type === 'Template');
  for (const [index, template] of templates.entries()) {
    const name = template.title.slice(template.title.indexOf(' ') + 1);
    const field = template.entry.match(/^> ([^:]+):/m)[1];
    for (const flag of ['s', 'p']) {
      const title = `${flag}-Example-${index}`;
      const [, context] = g.turn(`:card -${flag} -t=${name} ${title}`, `Title: ${title}\n${field}: Contents\nDetails: A sample`);
      assert.match(context, new RegExp('using the ' + name + ' template'));
      const card = g.cards.find(c => c.title.includes(title));
      assert(card);
      assert.equal(card.type.startsWith('Prompt - '), flag === 'p');
      if (flag === 'p') {
        assert.equal(card.type, ['Character', 'Relationship'].includes(name) ? 'Prompt - Character' : 'Prompt - World');
      }
      assert.match(card.entry, new RegExp(field + ': Contents'));
    }
  }
});

test('reminder setting adds Ideas selection instructions above visibility', () => {
  const g = makeGame().init();
  g.set('Tool', 'Enable Reminder Text', 'true');
  const [, , out] = g.turn(':ideas', '1. Stay.\n2. Leave.\n3. Wait.\n4. Hide.');
  assert.match(out, /entering :1, :2, :3, or :4\n.*\(Y\/N\): N\n1\. Stay\./);
});

test('Undo and reissue same command preserves the first generated card', () => {
  const g = makeGame().init();
  g.turn(':card -s -t=character Mara', modelCard);
  const first = g.name('Mara - Character (Protagonist)').id;
  g.history.splice(-2);
  g.turn(':card -s -t=character Mara', modelCard.replace('Direct', 'Cautious'));
  assert(g.cards.some(c => c.id === first));
  assert.equal(g.cards.filter(c => c.title === 'Mara - Character (Protagonist)' && c.type === 'character').length, 1);
  assert.equal(g.name('Mara - Character (Supporting Character)').type, 'character');
});

test('existing summarized ending is respected even inside the recent-story section', () => {
  const history = [...initialHistory, {type: 'continue', text: 'Distinct already summarized line.\n'},
    {type: 'continue', text: 'Following unsummarized line.\n'}];
  const g = makeGame({history}).init();
  g.add({title: 'Part 1 - Story Summary', type: 'Story Summary', entry: 'The bell sounded.', description: 'Ending Line: Distinct already summarized line.\nEnding Index: 2'});
  const context = g.context();
  assert.match(context, /The bell sounded/);
  assert.match(context, /Following unsummarized line/);
  assert.doesNotMatch(context, /Distinct already summarized line/);
});

test('a blank second-order summary does not delete source summaries', () => {
  const g = makeGame({maxChars: 4100, history: [...initialHistory, {type:'continue', text:'End marker.\n'}]}).init();
  const entry = 'Mara sailed. '.repeat(183);
  g.add({title: 'Part 1 - Story Summary', type: 'Story Summary', entry, description: 'Ending Line: End marker.\nEnding Index: 2'});
  assert.match(g.context('Long world notes ' + 'lore. '.repeat(1000) + '\nRecent Story:'), /# Story Summary to Compress/);
  assert.match(g.output('##'), /returned an empty response/);
  assert.equal(g.name('Part 1 - Story Summary').entry, entry);
  assert(!g.name('Part 1 - Compressed Story Summary'));
});

test('manually renamed hidden prompt keeps its load status and order', () => {
  const g = makeGame().init();
  g.add({title: '🏡 Dock - Location', type: 'Prompt - World', entry: '> Marker: SHOW_DOCK'});
  g.add({title: '🏡 Inn - Location', type: 'Prompt - World', entry: '> Marker: HIDE_INN'});
  g.context();
  g.name('📋️ Prompt Load Order').entry = 'N - 🏡 Inn - Location\nY - 🏡 Dock - Location';
  g.context();
  g.name('🏡 Inn - Location').title = '🏡 Quiet Inn - Location';
  assert.doesNotMatch(g.context(), /HIDE_INN/);
  assert.equal(g.name('📋️ Prompt Load Order').entry, 'N - 🏡 Quiet Inn - Location\nY - 🏡 Dock - Location');
});

test('a prompt switched away from Prompt type and back can load again', () => {
  const g = makeGame().init();
  g.add({title: '🏡 Dock - Location', type: 'Prompt - World', entry: '> Marker: SHOW_DOCK'});
  g.add({title: '🏡 Inn - Location', type: 'Prompt - World', entry: '> Marker: SHOW_INN'});
  assert.match(g.context(), /SHOW_INN/);
  g.name('🏡 Inn - Location').type = 'Location';
  assert.doesNotMatch(g.context(), /SHOW_INN/);
  g.name('🏡 Inn - Location').type = 'Prompt - World';
  assert.match(g.context(), /SHOW_INN/);
});

test('ordinary narrative remains usable after utility tools', () => {
  const g = makeGame().init();
  for (const command of [':help', ':r', ':l', ':use hammer']) {
    g.turn(command, 'OUTPUT ABORTED');
    const result = g.turn('You examine the dock.', 'A sailor waits.');
    assert.match(result[1], /You examine the dock/);
    assert.match(result[2], /A sailor waits/);
  }
});

test('Card flags and output edits survive a sliding recent-history window', () => {
  const history = Array.from({length: 20}, (_, i) => ({type: i ? 'continue' : 'start',
    text: 'Story passage ' + i + '.\n'}));
  const g = makeGame({history, historyWindow: 4}).init();
  const [, context] = g.turn(':card -s -t=character Mara', modelCard);
  assert.match(context, /using the Character template/);
  const [retry, out] = g.retry(modelCard.replace('Direct', 'Cautious'));
  assert.match(retry, /using the Character template/);
  assert.equal(g.cards.filter(c => c.title === 'Mara - Character (Protagonist)').length, 1);
  g.history.at(-1).text = out.replace('(S/P): S', '(S/P): P').replace('Cautious','Reserved');
  g.input('I look around.');
  g.context();
  assert.match(g.name('🧍 Mara - Character (Protagonist)').entry, /Reserved/);
});

test('Universal Generator protagonist and background placeholders still work together', () => {
  const protagonist = JSON.stringify([
    {'Component': '🧍 Mara - Character', 'Component Type': 'Character', 'Name': 'Mara', 'Background':'Sailor'},
    {'Component': "💼 Cargo - Mara's Inventory", 'Component Type': 'Character', 'Lantern': 'One'}
  ], null, 3);
  const background = JSON.stringify([
    {'Component': '🧍 Quinn - Character (Protagonist)', 'Component Type': 'Character', 'Name':'Quinn'},
    {'Component': '🏡 Harbor - Location', 'Component Type': 'World', 'Name': 'Harbor', 'Triggers': 'Harbor', 'Features': 'Fog'}
  ], null, 3);
  const g = makeGame({ history: [], storyCards: [
    {id: 1, title: 'Placeholder - Protagonist', type: 'Placeholder', entry: protagonist, keys: '', description: ''},
    {id: 2, title: 'Placeholder - Background', type: 'Placeholder', entry: background, keys: '', description: ''}
  ]});
  g.hook('Input', 'Original opening');
  assert.equal(g.name('🧍 Mara - Character (Protagonist)').type, 'Prompt - Character');
  assert(g.name("💼 Cargo - Mara's Inventory"));
  assert(g.name('🧍 Quinn - Character (Supporting Character)'));
  assert.equal(g.name('🏡 Harbor - Location').keys, 'Harbor');
});

function addSummaryParts(game, count, {compressed = false, repetitions = 28, endingLine} = {}) {
  for (let i = 1; i <= count; i++) {
    const boundary = endingLine ?? game.history[i - 1].text.replace(/\n$/, '');
    game.add({
      title: `Part ${i} - ${compressed ? 'Compressed ' : ''}Story Summary`,
      type: 'Story Summary',
      entry: `SOURCE-${i} ` + 'The ship carried supplies past the harbor. '.repeat(repetitions),
      description: `Starting Line: ${boundary}\nEnding Line: ${boundary}\nEnding Index: ${(i - 1) * 2}`
    });
  }
}

function shortSummaryHistory(count) {
  return [...Array.from({length: count}, (_, i) => ({
    type: i ? 'continue' : 'start', text: 'Earlier passage ' + i + '.\n'
  })), {type: 'continue', text: 'Recent passage.\n'}];
}

function shortStoryWithSummaries(maxChars, count, options) {
  const g = makeGame({maxChars, history: shortSummaryHistory(count)}).init();
  addSummaryParts(g, count, options);
  return g;
}

const summaryOverflow = 'Persistent harbor notes. '.repeat(220) + '\nRecent Story:';

test('Smart Summary does not trigger when only saved summaries overflow', () => {
  const g = shortStoryWithSummaries(4100, 12);
  const result = g.context();
  assert.doesNotMatch(result, /# Story (?:Summary to Compress|to Summarize)/);
  assert(result.length <= 4100);
  assert.equal(g.cards.filter(c => c.type === 'Story Summary').length, 12);
});

test('Smart Summary matches v3.34 primary priority, sources and word limits', () => {
  const history = Array.from({length: 62}, (_, i) => ({type: i ? 'continue' : 'start',
    text: 'Passage-' + i + ': ' + 'Mara led the crew home through thick fog. '.repeat(7) + '\n'}));
  const create = folder => {
    const g = makeGame({folder, state: {memory: {}}, history, maxChars: 15800}).init();
    g.set('Context', 'Enable Improved Story Summarization', true);
    addSummaryParts(g, 4);
    return g;
  };
  const original = create(upstream).context();
  const modified = create(source).context();
  assert.match(original, /# Story to Summarize\n+Passage-4:/);
  assert.doesNotMatch(original, /# Story Summary to Compress/);
  assert.equal(modified, original);
});

test('Smart Summary matches the v3.34 secondary batch including its final whole card', () => {
  const create = folder => {
    const history = shortSummaryHistory(7);
    const g = makeGame({folder, state: {memory: {}}, history, maxChars: 10000}).init();
    g.set('Context', 'Enable Improved Story Summarization', true);
    addSummaryParts(g, 7, {repetitions: 26});
    g.name('Part 1 - Story Summary').title = 'Part 1 - Compressed Story Summary';
    g.name('Part 1 - Compressed Story Summary').entry = 'The crew took ship.';
    return g;
  };
  const notes = 'Persistent harbor notes. '.repeat(440) + '\nRecent Story:';
  const original = create(upstream).context(notes);
  const modified = create(source).context(notes);
  assert.match(original, /# Previous Compressed Summaries\n\nThe crew took ship/);
  assert.match(original, /# Story Summary to Compress\nSOURCE-2/);
  assert.equal(modified, original);
});

test('Smart Summary keeps the original forced-primary reserve and five-Continue cooldown', () => {
  const history = Array.from({length: 14}, (_, i) => ({type: i ? 'continue' : 'start',
    text: 'Turn-' + i + ': The captain checks the log before sunrise.\n'}));
  const create = folder => {
    const g = makeGame({folder, state: {memory: {}}, history, maxChars: 4300}).init();
    g.set('Context', 'Enable Improved Story Summarization', true);
    addSummaryParts(g, 1, {repetitions: 1, endingLine: history[1].text.slice(0, -1)});
    return g;
  };
  const original = create(upstream);
  const modified = create(source);
  const prompt = modified.context(summaryOverflow);
  assert.equal(prompt, original.context(summaryOverflow));
  assert.match(prompt, /# Story to Summarize\n+Turn-2:/);
  assert.match(prompt, /Turn-10:/);
  assert.doesNotMatch(prompt, /Turn-11:/);
  assert.doesNotMatch(modified.context(summaryOverflow), /# Story to Summarize/);
});

test('Smart Summary ignores a repeated ending after the saved action leaves the history window', () => {
  const history = Array.from({length: 12}, (_, i) => ({
    type: i ? 'continue' : 'start', text: 'Event ' + i + '.\nThe lantern flickers.\n'
  }));
  const g = makeGame({history, historyWindow: 4}).init();
  g.add({title: 'Part 1 - Story Summary', type: 'Story Summary', entry: 'The crew began the voyage.',
    description: 'Ending Line: The lantern flickers.\nEnding Index: 4\nEnding Action: 1, Line: 1'});
  const context = g.context();
  for (let i = 8; i < 12; i++) assert.match(context, new RegExp('Event ' + i + '\\.'));
});

function summaryRepairGame() {
  const history = Array.from({length: 40}, (_, i) => ({type: i ? 'continue' : 'start',
    text: 'Event-' + i + ': ' + 'The crew searched the harbor through fog and brought the boats home. '.repeat(4)
      + '\nThe lantern flickers.\n'}));
  const g = makeGame({history, maxChars: 4300}).init();
  assert.match(g.context(), /# Story to Summarize/);
  assert.match(g.output('The crew brought the boats back to the harbor.'), /Story summary created/);
  return g;
}

function savedSummaryRanges(card) {
  return JSON.parse(card.description.match(/^Summary Ranges v1: (.+)$/m)[1]);
}

test('summary repair runs in Input, stops generation and restores shifted metadata', () => {
  const g = summaryRepairGame();
  const before = clone(g.name('Part 1 - Story Summary'));
  const [range] = savedSummaryRanges(before);
  assert.match(range.hash, /^[a-f0-9]{16}$/);
  assert.equal(range.head.length, 3);
  assert.equal(range.tail.length, 3);
  g.history.unshift({type: 'story', text: 'An unrelated prologue was inserted.\n'});
  const summary = g.name(before.title);
  summary.description = summary.description.replace(/^Ending Action: .+$/m, 'Ending Action: 999, Line: 0')
    .replace(/^Ending Index: .+$/m, 'Ending Index: 999');
  g.setCacheEfficiency({Input: true});
  const result = g.hook('Input', '> You say, ":summary repair".', true);
  assert.equal(result.stop, true);
  assert.match(g.state.message, /1 checked, 1 updated/);
  assert.match(g.state.message, /No unresolved boundaries/);
  const saved = g.name(before.title);
  const [repaired] = savedSummaryRanges(saved);
  assert.deepEqual(repaired.start, [range.start[0] + 1, range.start[1]]);
  assert.deepEqual(repaired.end, [range.end[0] + 1, range.end[1]]);
  assert.equal(repaired.hash, range.hash);
  assert.equal(saved.id, before.id);
  assert.equal(saved.entry, before.entry);
  assert.doesNotMatch(saved.description, /(?:Index|Action): 999/);
  assert.equal(g.history.length, 42);
  g.history.shift();
  g.setCacheEfficiency({});
  assert.doesNotMatch(g.context().split('# Story to Summarize').at(-1), /Event-0:/);
  assert.deepEqual(savedSummaryRanges(g.name(before.title))[0].end, range.end);
  g.add({title: 'Imported Summary', type: 'Story Summary', entry: 'Imported text.'});
  g.hook('Input', ':summary repair');
  assert.match(g.state.message, /2 checked.*\n[\s\S]*Imported Summary: missing a valid Part number/);
  assert.equal(g.name('Imported Summary').entry, 'Imported text.');
});

test('summary Retry and Undo preserve coverage without summarizing the same source twice', () => {
  const g = summaryRepairGame();
  const first = g.name('Part 1 - Story Summary');
  const [range] = savedSummaryRanges(first);
  const [retry] = g.retry('The harbor watch continued through the night.');
  const source = retry.split('# Story to Summarize\n')[1]?.split('# Summarization Instructions')[0];
  assert(source);
  assert.doesNotMatch(source, /Event-0:/);
  const prior = g.cards.find(card => card.id === first.id);
  assert.equal(prior.entry, first.entry);
  const next = g.name('Part 2 - Story Summary');
  assert(savedSummaryRanges(next)[0].start[0] > range.end[0]);
  g.history.splice(range.end[0]);
  assert.doesNotMatch(g.context(summaryOverflow), /# Story (?:to Summarize|Summary to Compress)/);
  g.hook('Input', ':summary repair');
  assert.match(g.state.message, /Undo or deletion/);
  assert.equal(g.cards.filter(card => card.type === 'Story Summary').length, 2);
});

test('a source edit between Context and Output discards the pending summary safely', () => {
  const history = Array.from({length: 30}, (_, i) => ({type: i ? 'continue' : 'start',
    text: 'Passage-' + i + ': ' + 'The boat returned through rough water. '.repeat(7) + '\n'}));
  const g = makeGame({history, maxChars: 4100}).init();
  assert.match(g.context(), /# Story to Summarize/);
  g.history[3].text = 'A completely different event happened here.';
  assert.match(g.output('The boat came back.'), /source or boundary changed/);
  assert(!g.cards.some(card => card.type === 'Story Summary'));
});

test('interior edits and deletions are detected even when the saved ending still exists', () => {
  const g = summaryRepairGame();
  const before = clone(g.name('Part 1 - Story Summary'));
  const raw = clone(g.history);
  g.history[4].text = 'The original event was replaced, but the end of the range is intact.';
  assert.doesNotMatch(g.context(summaryOverflow), /# Story (?:to Summarize|Summary to Compress)/);
  assert.match(g.state.message, /source changed or was deleted/);
  g.history.splice(0, g.history.length, ...clone(raw));
  g.history.splice(4, 1);
  g.hook('Input', ':summary repair');
  assert.match(g.state.message, /source changed or was deleted/);
  assert.deepEqual(g.name(before.title), before);
  g.history.splice(0, g.history.length, ...raw);
  assert.match(g.context(), /# Story to Summarize/);
});

test('repeated endings use neighboring summaries and ambiguous legacy rows pause new summaries', () => {
  const history = ['Red watch started.', 'The bell rang.', 'The next watch started.', 'The bell rang.', 'A sailor left.']
    .map((text, i) => ({type: i ? 'continue' : 'start', text: text + '\n'}));
  const g = makeGame({history, maxChars: 4300}).init();
  g.add({title: 'Part 1 - Story Summary', type: 'Story Summary', entry: 'The first watch.',
    description: 'Starting Line: Red watch started.\nEnding Line: The bell rang.\nEnding Index: 2'});
  const before = clone(g.name('Part 1 - Story Summary'));
  assert.doesNotMatch(g.context(summaryOverflow), /# Story to Summarize/);
  assert.match(g.state.message, /more than one matching boundary/);
  assert.deepEqual(g.name(before.title), before);
  g.add({title: 'Part 2 - Story Summary', type: 'Story Summary', entry: 'The next watch.',
    description: 'Starting Line: The next watch started.\nEnding Line: A sailor left.'});
  g.hook('Input', ':summary repair');
  assert.match(g.state.message, /No unresolved boundaries/);
  assert.deepEqual(savedSummaryRanges(g.name(before.title))[0].end, [1, 0]);
});

test('a saved fingerprint uses adjacent lines when an entire source range repeats', () => {
  const g = summaryRepairGame();
  const card = g.name('Part 1 - Story Summary');
  const [original] = savedSummaryRanges(card);
  const segments = clone(g.history.slice(original.start[0], original.end[0] + 1));
  const insertAt = g.history.length - 1;
  g.history.splice(insertAt, 0, ...segments, {type: 'continue', text: 'A different next event happened.'});
  g.hook('Input', ':summary repair');
  assert.match(g.state.message, /No unresolved boundaries/);
  assert.deepEqual(savedSummaryRanges(g.name(card.title))[0].end, original.end);
});

test('a shrinking window distinguishes an archived range from a verified visible suffix', () => {
  const g = summaryRepairGame();
  const original = clone(g.name('Part 1 - Story Summary'));
  const [range] = savedSummaryRanges(original);
  const firstVisible = Math.floor(range.end[0] / 2);
  const window = g.history.length - firstVisible;
  const partial = makeGame({state: g.state, history: g.history, storyCards: g.cards, historyWindow: window}).init();
  partial.hook('Input', ':summary repair');
  assert.match(partial.state.message, /1 with partial source evidence/);
  assert.match(partial.state.message, /No unresolved boundaries/);
  partial.history[firstVisible].text = 'Edited visible source before the saved ending.';
  partial.hook('Input', ':summary repair');
  assert.match(partial.state.message, /source changed or was deleted/);
  const archived = makeGame({state: g.state, history: g.history, storyCards: g.cards, historyWindow: 4}).init();
  archived.hook('Input', ':summary repair');
  assert.match(archived.state.message, /1 outside the history window/);
  assert.match(archived.state.message, /No unresolved boundaries/);
  assert.equal(savedSummaryRanges(archived.name(original.title))[0].hash, range.hash);
});

test('a shifted source can be recovered even when its old action number precedes the window', () => {
  const g = summaryRepairGame();
  const card = g.name('Part 1 - Story Summary');
  const [range] = savedSummaryRanges(card);
  const prefix = Array.from({length: 60}, (_, i) => ({type: 'story', text: 'Earlier inserted note ' + i + '.'}));
  const shifted = makeGame({state: g.state, storyCards: g.cards, history: [...prefix, ...g.history],
    historyWindow: g.history.length}).init();
  shifted.hook('Input', ':summary repair');
  assert.match(shifted.state.message, /No unresolved boundaries/);
  const repaired = savedSummaryRanges(shifted.name(card.title))[0];
  assert.deepEqual(repaired.start, [range.start[0] + prefix.length, range.start[1]]);
  assert.deepEqual(repaired.end, [range.end[0] + prefix.length, range.end[1]]);
  assert.equal(repaired.hash, range.hash);
});

test('secondary compression inherits verified ranges and blocks overlapping legacy summaries', () => {
  const g = shortStoryWithSummaries(4200, 9);
  const second = g.name('Part 2 - Story Summary');
  const original = second.description;
  second.description = g.name('Part 1 - Story Summary').description;
  assert.doesNotMatch(g.context(summaryOverflow), /# Story Summary to Compress/);
  assert.match(g.state.message, /range overlaps/);
  g.name(second.title).description = original;
  g.hook('Input', ':summary repair');
  assert.match(g.state.message, /No unresolved boundaries/);
  assert.match(g.context(summaryOverflow), /# Story Summary to Compress/);
  const selected = g.state.toolbox.pendingSummaryBatch.flatMap(source =>
    savedSummaryRanges(g.cards.find(card => card.id === source.id)));
  assert.match(g.output('The crew delivered the supplies.'), /Story summary created/);
  assert.deepEqual(savedSummaryRanges(g.name('Part 1 - Compressed Story Summary')), selected);
});

test('Smart Summary covers consecutive events over 280 turns with a sliding history window', t => {
  const g = makeGame({history: [], historyWindow: 64, maxChars: 6500}).init();
  const rawEventIds = [];
  let primary = 0;
  let secondary = 0;
  const extractIds = text => [...text.matchAll(/\bEvent-(\d+)\b/g)].map(match => Number(match[1]));
  const eventsInCards = () => g.cards.filter(card => card.type === 'Story Summary')
    .sort((a,b) => Number(a.title.split(' ')[1]) - Number(b.title.split(' ')[1]))
    .flatMap(card => extractIds(card.entry));
  const primaryReply = ids => ids.map(id => 'Event-' + id).join(' ')
    + '. The crew recorded the voyage and listed the events in order. '.repeat(13).trimEnd();
  for (let i = 0; i < 280; i++) {
    g.history.push({type: i ? 'continue' : 'start',
      text: 'Event-' + i + ': ' + 'A change in the harbor sent the crew back to inspect the pier. '.repeat(4)
        + '\nThe lantern flickers.\n'});
    let context = g.context();
    if (!context.includes('# Story to Summarize')) {
      const summaryLength = g.cards.filter(card => /^Part \d+ - Story Summary$/.test(card.title))
        .reduce((length, card) => length + card.entry.length, 0);
      if (summaryLength > 2700 && i % 5 === 0) context = g.context(summaryOverflow);
    }
    const primarySource = context.split('# Story to Summarize\n')[1]?.split('\n\n# Summarization Instructions')[0];
    const secondarySource = context.split('# Story Summary to Compress\n')[1]?.split('\n\n# Summary Compression Instructions')[0];
    if (primarySource) {
      const ids = extractIds(primarySource);
      assert(ids.length >= 8, 'primary chunk is unexpectedly short at turn ' + i);
      assert.deepEqual(ids, Array.from({length: ids.length}, (_, j) => rawEventIds.length + j));
      rawEventIds.push(...ids);
      primary++;
      assert.match(g.output(primaryReply(ids)), /Story summary created/);
    } else if (secondarySource) {
      const batch = g.state.toolbox.pendingSummaryBatch;
      assert(batch.every(source => !g.cards.find(card => card.id === source.id).title.includes('Compressed')));
      const ids = extractIds(secondarySource);
      assert.match(g.output(ids.map(id => 'Event-' + id).join(' ') + '.'), /Story summary created/);
      secondary++;
    }
    assert(context.length <= 6500);
    assert.deepEqual(eventsInCards(), rawEventIds, 'saved coverage after turn ' + i);
  }
  assert(primary > 8);
  assert(secondary >= 2);
  assert(rawEventIds.length >= 250);
  assert(g.cards.some(card => card.title.includes('Compressed') && card.description.includes('Ending Action:')));
  const recent = g.context().split('[story begins here]').at(-1);
  assert.deepEqual(extractIds(recent), Array.from({length: 280 - rawEventIds.length}, (_, i) => rawEventIds.length + i));
  t.diagnostic(primary + ' primary and ' + secondary + ' secondary batches, ' + rawEventIds.length + ' events covered exactly once');
});

test('review: metadata, non-fields, blank values and echoed placeholders cannot create a card', () => {
  const responses = [
    'Title: Mara\nCategory: Character\nType: Character\nTitle: Mara',
    'Title: Mara\nCategory: Character\nType: Character\nThis is unstructured text.',
    'Title: Mara\nAppearance:\nDetails: ...',
    'Title: Mara\nName: ${This character\'s name.}',
    'Title: Mara\nCategory: Character\nType: Character\nSpecial Instructions: Copy the template.'
  ];
  for (const response of responses) {
    const g = makeGame().init();
    const [, , output] = g.turn(':card Mara', response);
    assert.match(output, /returned an incomplete card/);
    assert(!g.cards.some(c => c.title === 'Mara' || c.title === '🧍 Mara - Character'));
  }
});

test('review: template field Triggers survives separately from native keys', () => {
  const g = makeGame().init();
  g.add({title:'Alarm', type:'Component - World', entry:'> Triggers: Explain what sets off the alarm.'});
  const [, ctx, output] = g.turn(':card -s -t=alarm Harbor Bell', 'Title: Harbor Bell\nTriggers: Opens after a flood');
  assert.match(ctx, /Triggers:.*what sets off/);
  const card = g.name('Harbor Bell');
  assert(card);
  assert.match(card.entry, /Triggers: Opens after a flood/);
  assert.match(card.keys, /Harbor Bell/);
  assert.doesNotMatch(card.keys, /flood/);
  assert.match(output, /🎴 Card Triggers: .*Harbor Bell/);
  g.history.at(-1).text = output.replace(/^🎴 Card Triggers:.*$/m, '🎴 Card Triggers: lighthouse alarm')
    .replace('Opens after a flood', 'Opens at low tide');
  g.context();
  assert.equal(g.name('Harbor Bell').keys, 'lighthouse alarm');
  assert.match(g.name('Harbor Bell').entry, /Triggers: Opens at low tide/);
});

test('review: first input command works on an empty history with Dynamic Opening enabled', () => {
  const g = makeGame({history: [], state: {toolbox: {defaultSettingsOverride: {Hidden: {'Dynamic Opening': true}}}}});
  const [input, context, output] = g.turn('> You say ":card -s -t=character Mara".', modelCard, 'start');
  assert.equal(input.trim(), '🎴 Card: Mara');
  assert.match(context, /using the Character template/);
  assert.match(output, /\(S\/P\): S/);
  assert.equal(g.name('Mara - Character (Protagonist)').type, 'character');
});

test('review: raw-story compression fits existing summaries, source and instructions in one budget', () => {
  const history = Array.from({length: 45}, (_, i) => ({type: i ? 'continue' : 'start',
    text: `Passage-${i}: ${'Mara followed the cargo ship past the western breakwater. '.repeat(5)}\n`}));
  const g = makeGame({history, maxChars: 4300}).init();
  for (let i = 1; i <= 3; i++) {
    g.add({title: `Part ${i} - Compressed Story Summary`, type: 'Story Summary',
      entry: 'Past summary. '.repeat(i === 3 ? 9 : 77),
      description: 'Starting Line: Older passages.\nEnding Line: ' + history[i + 1].text.trimEnd()});
  }
  const context = g.context();
  assert.match(context, /# Previous Story Summaries/);
  assert.match(context, /# Story to Summarize\n+Passage-5:/);
  assert.match(context, /## Your highest priority goal/);
  assert(context.length <= 4300);
  assert.doesNotMatch(context.split('# Story to Summarize')[1], /Passage-4:/);
});

test('review: bounded second-order payload contains exactly the complete source cards replaced', () => {
  const g = shortStoryWithSummaries(4200, 10, {repetitions: 22});
  const old = g.cards.filter(c => c.type === 'Story Summary').map(c => ({...c}));
  const context = g.context(summaryOverflow);
  const source = context.split('# Story Summary to Compress\n')[1].split('\n\n# Summary Compression Instructions')[0];
  const ids = g.state.toolbox.pendingSummaryBatch.map(card => card.id);
  assert(ids.length > 1 && ids.length < old.length);
  assert.equal(source, old.filter(c => ids.includes(c.id)).map(c => c.entry).join('\n'));
  assert(context.length <= 4200);
  assert.match(context, /## Your highest priority goal/);
  g.output('Mara and Quinn delivered supplies on their way to the island.');
  for (const card of old) {
    const remaining = g.cards.find(c => c.id === card.id);
    if (ids.includes(card.id)) assert(!remaining);
    else assert.equal(remaining.entry, card.entry);
  }
});

test('Smart Summary never sends an already compressed card for secondary compression', () => {
  const g = shortStoryWithSummaries(4200, 120, {compressed: true, repetitions: 12});
  const original = g.cards.filter(card => card.type === 'Story Summary');
  for (let i = 0; i < 6; i++) {
    const context = g.context(summaryOverflow);
    assert(context.length <= 4200);
    assert.doesNotMatch(context, /# Story Summary to Compress/);
    g.output('The ship remains at anchor.');
  }
  assert.deepEqual(g.cards.filter(card => card.title.endsWith('Compressed Story Summary')).map(({id, title, entry}) => ({id, title, entry})),
    original.map(({id, title, entry}) => ({id, title, entry})));
});

test('Smart Summary preserves an oversized source when its full entry cannot be sent', () => {
  const g = shortStoryWithSummaries(3600, 8, {repetitions: 12});
  g.name('Part 1 - Story Summary').entry = 'Unusually long existing summary. '.repeat(160);
  const original = g.cards.filter(card => card.type === 'Story Summary').map(card => ({...card}));
  const context = g.context(summaryOverflow);
  assert.doesNotMatch(context, /# Story Summary to Compress/);
  assert(context.length <= 3600);
  assert.deepEqual(g.cards.filter(card => card.type === 'Story Summary').map(({id, title, entry}) => ({id, title, entry})),
    original.map(({id, title, entry}) => ({id, title, entry})));
});

test('review: a tiny context keeps recent narration and leaves oversized saved summaries intact', () => {
  const g = shortStoryWithSummaries(420, 1, {compressed: true, endingLine: 'An old unloaded passage.'});
  const original = g.name('Part 1 - Compressed Story Summary').entry;
  const context = g.context();
  assert(context.length <= 420);
  assert.match(context, /Recent passage\./);
  assert.doesNotMatch(context, /# Story Summary to Compress|# Story to Summarize/);
  assert.equal(g.name('Part 1 - Compressed Story Summary').entry, original);
});

test('review: disabled second-order summarization still obeys the budget and preserves all cards', () => {
  const g = shortStoryWithSummaries(2300, 18, {compressed: true, endingLine: 'An older passage.'});
  g.set('Context', 'Enable Summary Summarization', false);
  const ctx = g.context();
  assert(ctx.length <= 2300);
  assert.match(ctx, /Recent passage\./);
  assert.doesNotMatch(ctx, /# Story Summary to Compress/);
  assert.equal(g.cards.filter(c => c.type === 'Story Summary').length, 18);
});

test('review: changed sources or a result without space savings never replace source cards', () => {
  const g = shortStoryWithSummaries(3700, 6);
  assert.match(g.context(summaryOverflow), /# Story Summary to Compress/);
  const firstId = g.state.toolbox.pendingSummaryBatch[0].id;
  g.cards.find(c => c.id === firstId).entry += ' Changed manually.';
  assert.match(g.output('A ship arrived.'), /source summaries changed/);
  assert.equal(g.cards.filter(c => c.type === 'Story Summary').length, 6);
  assert.match(g.cards.find(c => c.id === firstId).entry, /Changed manually/);
  assert.match(g.context(summaryOverflow), /# Story Summary to Compress/);
  const response = 'This is deliberately longer than the selected summaries. '.repeat(100);
  assert.match(g.output(response), /did not shorten/);
  assert.equal(g.cards.filter(c => c.type === 'Story Summary').length, 6);
});

test('review: old relative ending indices do not hide newer lines outside the old history window', () => {
  const history = Array.from({length: 10}, (_, i) => ({type:'continue', text:`Visible passage-${i}.\n`}));
  const g = makeGame({history, historyWindow: 4}).init();
  g.add({ title:'Part 1 - Story Summary', type:'Story Summary', entry:'Earlier voyage.', description:'Ending Line: Vanished old line.\nEnding Index: 3' });
  const context = g.context();
  assert.match(context, /Earlier voyage/);
  assert.match(context, /Visible passage-6/);
  assert.match(context, /Visible passage-9/);
});

test('review: typed metadata stubs fail while a wrapped field and a dynamic Triggers label work', () => {
  const g = makeGame().init();
  const [, , bad] = g.turn(':card -t=character Fake', 'Title: Fake\nCategory: Character\nType: Character\nTriggers: Fake');
  assert.match(bad, /returned an incomplete card/);
  g.add({title:'Alarm', type:'Component - World', entry:'> !{Alarm Field}: Describe when the alarm sounds.'});
  g.turn(':card -p -t=alarm Fog Bell', 'Title: Fog Bell\nTriggers:\nAt low tide.');
  assert.equal(g.name('Fog Bell - Alarm').keys, '');
  assert.match(g.name('Fog Bell - Alarm').entry, /Triggers: At low tide\./);
});

test('review: free-form model triggers remain supported and old control lines can still be edited', () => {
  const g = makeGame().init();
  const [, , out] = g.turn(':card -s Mara', 'Title: Mara\nCategory: Character\nName: Mara\nTriggers: Mara, pilot');
  assert.equal(g.name('Mara').keys, 'Mara, pilot');
  assert.match(out, /🎴 Card Triggers: Mara, pilot/);
  delete g.state.toolbox.tempCardData.separateTriggers;
  g.history.at(-1).text = out.replace(/^🎴 Card Triggers:.*\n/m, '').trimEnd() + '\nTriggers: Blue Pilot\n\n';
  g.context();
  assert.equal(g.name('Mara').keys, 'Blue Pilot');
  assert.doesNotMatch(g.name('Mara').entry, /Triggers/);
});

test('review: abandoned compression cannot intercept the next tool response', () => {
  const g = shortStoryWithSummaries(4200, 9);
  assert.match(g.context(summaryOverflow), /# Story Summary to Compress/);
  const [, context, output] = g.turn(':ideas', '1. Wait.\n2. Leave.\n3. Ask.\n4. Rest.');
  assert.match(context, /Choose Your Own Adventure Choice Writer/);
  assert.match(output, /1\. Wait\./);
  assert.equal(g.cards.filter(c => c.type === 'Story Summary').length, 9);
});

test('review: compression instruction text matches the upstream v3.34 scripts', () => {
  const statements = sourceFile => fs.readFileSync(sourceFile, 'utf8').match(
    /# (?:Summarization|Summary Compression) Instructions\n[\s\S]*?(?=\n\n`)/g);
  assert.deepEqual(statements(scriptPath(source, 'Library.js')), statements(path.join(upstream, 'Library.js')));
});

test('review: first help command and plain Dynamic Opening each use their normal path', () => {
  const options = {history: [], state: {toolbox:{defaultSettingsOverride:{Hidden:{'Dynamic Opening':true}}}}};
  const g = makeGame(options);
  const [input, context, output] = g.turn(':help', 'OUTPUT ABORTED', 'start');
  assert.match(input, /📕 Help/);
  assert.match(context, /OUTPUT ABORTED/);
  assert.match(output, /Toolbox Modified Guide/);
  assert.match(makeGame(options).hook('Input', 'Ordinary opening.'), /^\[Start writing\./);
});

test('review: upgrade from Toolbox Modified 3.34-modified.1 retains settings and templates as edited', () => {
  const g = makeGame().init();
  g.state.toolbox.version = '3.34-modified.1';
  g.set('Tool', 'Set Tool Output Size', 250);
  g.cards.splice(g.cards.indexOf(g.name('🧍 Character')), 1);
  g.context();
  assert.equal(g.state.toolbox.version, '3.34-modified.2');
  assert.match(g.settings('Tool').entry, /Set Tool Output Size: 250/);
  assert(!g.name('🧍 Character'));
});

const calendarUpstream = path.join(__dirname, 'upstream-calendar');
const calendarKey = '%WC_CALENDAR_V1%';
const calendarBlock = '# WORLD TIME — AUTHORITATIVE STATE';

function calendarCard(game) {
  const card = game.cards.find(c => c.keys === calendarKey);
  assert(card, 'missing calendar card');
  return card;
}

function setCalendarEnabled(game, enabled) {
  const card = calendarCard(game);
  card.description = card.description.replace(/^Enabled: (true|false)$/m, 'Enabled: ' + enabled);
}

function setCalendarDate(game, date) {
  const card = calendarCard(game);
  card.entry = card.entry.replace(/^Date: .*$/m, 'Date: ' + date);
}

function calendarDate(game) {
  return calendarCard(game).entry.match(/^Date: (.*)$/m)[1];
}

function calendarGame(options) {
  const g = makeGame(options).init();
  setCalendarEnabled(g, true);
  return g;
}

test('calendar quests follow the inclusive schedule through skips, Retry and undo', () => {
  const g = calendarGame();
  for (const [name, dates, task] of [
    ['Wedding', 'Starts: 6 June 1761\nLast active day: 19 June 1761', 'Discuss the ceremony.'],
    ['Household', 'Starts: 20 June 1761\nLast active day: 30 June 1761', 'Arrange duties.'],
    ['Reception', 'Starts: 1 July 1761\nLast active day: 15 July 1761', 'Host the reception.'],
    ['Open House', 'Starts: 16 July 1761\nEnds: Open-ended', 'Choose what matters.'],
  ]) {
    g.add({ title: `🦄 ${name} - Quest`, type: 'Prompt - Quest',
      description: `Track: Main\n${dates}`, entry: `> Task: ${task}` });
  }
  const order = () => g.name('📋️ Prompt Load Order').entry;
  setCalendarDate(g, '19 June 1761 Era of the Concord');
  assert.match(g.context(), /Discuss the ceremony/);
  assert.match(order(), /^L - 🦄 Wedding - Quest$/m);
  assert.match(order(), /^B - 🦄 Household - Quest$/m);

  const [, nextContext] = g.turn(':skip 1 day', 'The house stirs.');
  assert.match(nextContext, /Arrange duties/);
  assert.doesNotMatch(nextContext, /Discuss the ceremony/);
  assert.match(order(), /^L - 🦄 Household - Quest$/m);
  const afterSkip = order();
  g.retry('The morning begins.');
  assert.equal(order(), afterSkip);
  g.turn(':undo', 'Ignored.');
  assert.match(order(), /^L - 🦄 Wedding - Quest$/m);
  assert.match(order(), /^B - 🦄 Household - Quest$/m);

  g.turn(':skip 1 month', 'Ignored.');
  assert.match(order(), /^L - 🦄 Wedding - Quest$/m);
  const [, julyContext] = g.turn(':yes', 'High summer arrives.');
  assert.equal(calendarDate(g), '19 July 1761 Era of the Concord');
  assert.match(julyContext, /Choose what matters/);
  assert.doesNotMatch(julyContext, /Arrange duties|Host the reception/);
  assert.match(order(), /^L - 🦄 Open House - Quest$/m);
});

test('calendar quests keep manual status changes and independent secondary dates', () => {
  const g = calendarGame();
  g.add({ title: '🦄 Letter - Quest', type: 'Prompt - Quest', entry: '> Task: Answer the letter.',
    description: 'Track: Secondary\nStarts: 8 June 1761, once a letter arrives\nReply due 9 June.' });
  g.add({ title: '🦄 Fair - Quest', type: 'Prompt - Quest', entry: '> Task: Visit the fair.',
    description: 'Track: Secondary\nStarts: 9 June 1761\nLast active day: 10 June 1761' });
  g.add({ title: '🦄 Free - Quest', type: 'Prompt - Quest', description: 'Starts: 9 June 1761' });
  g.add({ title: '🦄 Invalid - Quest', type: 'Prompt - Quest',
    description: 'Track: Secondary\nStarts: 31 June 1761' });
  const order = () => g.name('📋️ Prompt Load Order');
  setCalendarDate(g, '8 June 1761');
  g.context();
  assert.match(order().entry, /^L - 🦄 Letter - Quest$/m);
  assert.match(order().entry, /^B - 🦄 Fair - Quest$/m);
  assert.match(order().entry, /^Y - 🦄 Free - Quest$/m);
  assert.match(order().entry, /^Y - 🦄 Invalid - Quest$/m);

  setCalendarDate(g, '10 June 1761');
  g.context();
  assert.match(order().entry, /^L - 🦄 Letter - Quest$/m);
  assert.match(order().entry, /^L - 🦄 Fair - Quest$/m);
  order().entry = order().entry.replace('L - 🦄 Letter', 'B - 🦄 Letter');
  setCalendarDate(g, '11 June 1761');
  g.context();
  assert.match(order().entry, /^B - 🦄 Letter - Quest$/m);
  assert.match(order().entry, /^B - 🦄 Fair - Quest$/m);

  order().entry = order().entry.replace('B - 🦄 Fair', 'Y - 🦄 Fair');
  setCalendarDate(g, '7 June 1761');
  g.context();
  assert.match(order().entry, /^B - 🦄 Letter - Quest$/m);
  assert.match(order().entry, /^Y - 🦄 Fair - Quest$/m);
});

function timePart(context) {
  const index = context.indexOf('-----\n<SYSTEM>\n' + calendarBlock);
  assert(index >= 0, 'missing calendar context');
  return context.slice(index).trimEnd();
}

test('calendar: fresh and existing adventures get a single disabled Settings card', () => {
  for (const history of [[], initialHistory]) {
    const g = makeGame({history}).init();
    const card = calendarCard(g);
    assert.equal(card.title, '⏳ Simple Calendar');
    assert.equal(card.type, settingsType);
    assert.equal(calendarDate(g), '1 January 2000 AD');
    assert.match(card.entry, /^Season: Winter$/m);
    assert.match(card.description, /^Enabled: false$/m);
    assert.match(card.description, /^Auto-Skip Limit: 7 days$/m);
    assert.match(card.description, /^Hemisphere: North$/m);
    assert.match(card.description, /^Seasons: true$/m);
    assert.doesNotMatch(g.context(), /WORLD TIME|Current date:/);
    g.turn(':skip 5 days', 'A ship waits.', 'story');
    assert.equal(calendarDate(g), '1 January 2000 AD');
    assert.equal(g.cards.filter(c => c.keys === calendarKey).length, 1);
    assert(!Object.hasOwn(g.state, 'InnerSelf'));
    assert(!Object.hasOwn(g.state, 'AutoCards'));
    assert(!g.cards.some(c => /Inner Self|Auto-Cards/.test(c.title)));
  }
});

test('calendar: a saved original card is moved and renamed in place with its settings', () => {
  const upstreamGame = makeGame({folder: calendarUpstream}).init();
  setCalendarDate(upstreamGame, '29 February 2024 Age of Stars');
  const card = calendarCard(upstreamGame);
  card.description = card.description.replace('Auto-Skip Limit: 7 days', 'Auto-Skip Limit: 2 days');
  const game = makeGame({state: upstreamGame.state, storyCards: upstreamGame.cards}).init();
  assert.equal(calendarCard(game).id, card.id);
  assert.equal(calendarCard(game).title, '⏳ Simple Calendar');
  assert.equal(calendarCard(game).type, settingsType);
  assert.equal(game.cards.filter(c => c.keys === calendarKey).length, 1);
  assert.equal(calendarDate(game), '29 February 2024 Age of Stars');
  assert.match(calendarCard(game).description, /^Enabled: true$/m);
  assert.match(calendarCard(game).description, /^Auto-Skip Limit: 2 days$/m);
  assert.match(calendarCard(game).description, /^Hemisphere: North$/m);
  assert.match(calendarCard(game).description, /^Seasons: true$/m);
  const result = game.turn(':skip 3 days', 'The weather clears.', 'story')[2];
  assert.match(result, /Confirm Time Skip/);
  assert.equal(calendarDate(game), '29 February 2024 Age of Stars');
});

test('calendar: ordinary turns do not change the date and enable/disable applies on the next hook', () => {
  const g = calendarGame();
  const [input, ctx, output] = g.turn('The sailor returns.', 'The sail lifts.', 'story');
  assert.equal(input, 'The sailor returns.');
  assert.match(ctx, /Current date: 1 January 2000 AD/);
  assert.match(ctx, /Current season: Winter/);
  assert.equal(output, ' The sail lifts.'); // Toolbox inserts a space after the player's period.
  assert.equal(calendarDate(g), '1 January 2000 AD');
  setCalendarEnabled(g, false);
  assert.doesNotMatch(g.context(), /WORLD TIME/);
  setCalendarDate(g, '20 June 2027 Coastal Era');
  g.context();
  assert.equal(calendarDate(g), '20 June 2027 Coastal Era');
  assert.match(calendarCard(g).description, /^Enabled: false$/m);
  setCalendarEnabled(g, true);
  assert.match(g.context(), /Current season: Summer/);
});

test('calendar: hemisphere selects the opposite season at each meteorological boundary', () => {
  const g = calendarGame();
  const boundaries = [
    ['1 March 2000 AD', 'Spring', 'Autumn'],
    ['1 June 2000 AD', 'Summer', 'Winter'],
    ['1 September 2000 AD', 'Autumn', 'Spring'],
    ['1 December 2000 AD', 'Winter', 'Summer']
  ];
  for (const [date, north, south] of boundaries) {
    for (const [hemisphere, season] of [['North', north], ['South', south]]) {
      const card = calendarCard(g);
      card.description = card.description.replace(/^Hemisphere: .*$/m, `Hemisphere: ${hemisphere}`);
      setCalendarDate(g, date);
      const [, context, output] = g.turn(':date', 'Ignored.', 'story');
      assert(timePart(context).includes(`Current season: ${season}.`));
      assert(output.includes(`Date: ${date}\nSeason: ${season}`));
      assert(calendarCard(g).entry.endsWith(`Season: ${season}`));
    }
  }
});

test('calendar: seasons can be disabled while date tracking and the selected hemisphere persist', () => {
  const g = calendarGame();
  const card = calendarCard(g);
  card.description = card.description.replace('Hemisphere: North', 'Hemisphere: south')
    .replace('Seasons: true', 'Seasons: false');
  const [, context, skip] = g.turn(':skip night', 'The harbor wakes.', 'story');
  assert.match(timePart(context), /Current date: 2 January 2000 AD/);
  assert.doesNotMatch(timePart(context), /Current season:/);
  assert.match(skip, /Night Skip:/);
  assert.doesNotMatch(calendarCard(g).entry, /^Season:/m);

  g.setCacheEfficiency({ Input: true, Context: true, Output: true });
  const date = g.turn(':date', 'Ignored.', 'story')[2];
  assert.match(date, /Date: 2 January 2000 AD/);
  assert.doesNotMatch(date, /Season:/);
  assert.match(calendarCard(g).description, /^Hemisphere: South$/m);
  assert.match(calendarCard(g).description, /^Seasons: false$/m);
  g.setCacheEfficiency({ Input: false, Context: false, Output: false });
  const saved = calendarCard(g);
  saved.description = saved.description.replace('Seasons: false', 'Seasons: true');
  assert.match(g.context(), /Current season: Summer/);
  assert.match(calendarCard(g).entry, /^Season: Summer$/m);
  assert.equal(calendarDate(g), '2 January 2000 AD');
});

test('calendar: combined :help and :h list Toolbox first even with the calendar disabled', () => {
  for (const enabled of [false, true]) {
    const g = makeGame().init();
    setCalendarEnabled(g, enabled);
    for (const command of [':help', ':h', '> You say, ":help".']) {
      const [input, context, output] = g.turn(command, 'OUTPUT ABORTED', 'story');
      assert.match(input, /📕 Help/);
      assert.match(context, /OUTPUT ABORTED/);
      assert.match(output, /Toolbox Modified Guide[\s\S]*>>> Simple Calendar Commands/);
      assert.match(output, /Enter commands as Story, Do, or Say actions/);
      assert.match(output, /Enabled: true in the ⏳ Simple Calendar/);
      assert.match(output, /Hemisphere: South.*default: North/);
      assert.match(output, /Seasons: false.*Seasons: true/);
      assert.equal((output.match(/Simple Calendar Commands/g) || []).length, 1);
    }
  }
});

test('calendar: date, time and calendar aliases and standalone help are preserved', () => {
  const g = calendarGame();
  for (const command of [':date', ':time', ':calendar', '/date', '> You say, ":date".']) {
    const output = g.turn(command, 'Model text should be replaced.', 'story')[2];
    assert.match(output, />>> Simple Calendar\nDate: 1 January 2000 AD\nSeason: Winter/);
    assert.doesNotMatch(output, /should be replaced/);
  }
  for (const command of [':time help', ':time commands', '/help']) {
    const output = g.turn(command, 'No need to show this.', 'story')[2];
    assert.match(output, />>> Simple Calendar Commands/);
    assert.doesNotMatch(output, /Toolbox Modified Guide/);
  }
});

test('calendar: Story, Do and Say support skips, confirmation, cancellation and undo', () => {
  const modes = [
    ['story', command => command],
    ['do', command => `\n> You ${command}.\n`],
    ['say', command => `> You say, "${command}."`]
  ];
  for (const [mode, wrap] of modes) {
    const game = calendarGame();
    const send = command => game.turn(wrap(command), 'The harbor wakes.', mode)[2];
    assert.match(send(':skip 3 days'), /Time Skip: 1 January 2000 AD → 4 January 2000 AD/);
    assert.match(send(':skip 8 days'), /Confirm Time Skip/);
    assert.match(send(':no'), /Time Skip Cancelled/);
    assert.equal(calendarDate(game), '4 January 2000 AD');
    assert.match(send(':skip 8 days'), /Confirm Time Skip/);
    assert.match(send(':yes'), /Time Skip: 4 January 2000 AD → 12 January 2000 AD/);
    assert.match(send(':undo'), /Date restored: 12 January 2000 AD → 4 January 2000 AD/);
    assert.match(send(':time help'), /Simple Calendar Commands/);
  }
});

test('calendar: quoted and bare actions are parsed without consuming prose', () => {
  const game = calendarGame();
  for (const action of [
    '> :skip night.',
    'You :skip night.',
    '> You try to :skip night.',
    '> You say, “:skip night”.'
  ]) {
    assert.match(game.turn(action, 'Dawn breaks.')[2], /Night Skip:/);
  }
  const prose = '> You say, "The note reads :skip 5 days."';
  assert.equal(game.input(prose, 'say'), prose);
  assert.equal(calendarDate(game), '5 January 2000 AD');
});

test('calendar: dates, native skip receipts and model instructions match the upstream date-only engine', () => {
  const game = calendarGame();
  const reference = makeGame({folder: calendarUpstream}).init();
  const script = [
    [':date', 'Ignored.'],
    [':skip night', 'Dawn reaches the harbor.'],
    [':skip 5 days', 'Next morning, the harbor wakes.'],
    [':skip 2 weeks', 'Ignored.'],
    [':no', 'Ignored.'],
    [':skip 1 year 2 months 3 days', 'Ignored.'],
    [':yes', 'The old ferry returns.'],
    [':undo', 'Ignored.'],
    [':skip 0 days', 'Ignored.'],
    [':skip 1001 years', 'Ignored.']
  ];
  for (const [command, response] of script) {
    const actual = game.turn(command, response, 'story');
    const expected = reference.turn(command, response, 'story');
    assert.equal(actual[0], expected[0], command + ' input');
    assert.equal(timePart(actual[1]), timePart(expected[1]), command + ' context block');
    assert.equal(actual[2], expected[2].replace('>>> World Calendar\nDate:', '>>> Simple Calendar\nDate:'), command + ' output');
    assert.equal(calendarDate(game), calendarDate(reference));
  }
});

test('calendar: duration removes old scene and preserves Toolbox memory, Prompt Cards and Author’s Note', () => {
  const history = [{type:'start', text:'OLD_NARRATION_MARKER.\n'}];
  const g = calendarGame({history, state:{memory:{authorsNote:'AUTHORS_NOTE_MARKER'}}});
  g.add({title:'Harbor rules - Lore', type:'Prompt - World', entry:'> Rules: PERSISTENT_LORE_MARKER'});
  const [input, context, output] = g.turn(':skip 5 days', 'The harbor opens again.', 'story');
  assert.match(input, /Time passes \(5 days\)/);
  assert.match(context, /Memory: Harbor/);
  assert.match(context, /PERSISTENT_LORE_MARKER/);
  assert.match(context, /AUTHORS_NOTE_MARKER/);
  assert.doesNotMatch(context, /OLD_NARRATION_MARKER/);
  assert.match(context, /Begin a fresh scene on the new date/);
  assert.match(output, /^\s*\[Time Skip: 1 January 2000 AD → 6 January 2000 AD\]/);
});

test('calendar: duration retains native memory when raw context omits the Recent Story delimiter', () => {
  const memory = 'Persistent native memory.\n';
  const g = calendarGame({memoryLength: memory.length});
  g.input(':skip 2 days', 'story');
  const context = g.context(memory + 'UNLABELLED_OLD_NARRATION'.repeat(20));
  assert.match(context, /Persistent native memory/);
  assert.doesNotMatch(context, /UNLABELLED_OLD_NARRATION/);
  assert.match(context, /Begin a fresh scene on the new date/);
});

test('calendar: overnight retains the old scene and handles leap days', () => {
  const g = calendarGame();
  setCalendarDate(g, '28 February 2024 AE');
  const [, ctx, output] = g.turn(':skip night', 'A cold day begins.', 'story');
  assert.match(ctx, /A bell rings at the harbor/);
  assert.match(ctx, /Write a short overnight transition/);
  assert.match(output, /Night Skip: 28 February 2024 AE → Morning of 29 February 2024 AE/);
  assert.equal(calendarDate(g), '29 February 2024 AE');
  g.turn(':skip night', 'The weather turns.', 'story');
  assert.equal(calendarDate(g), '1 March 2024 AE');
  assert.match(calendarCard(g).entry, /^Season: Spring$/m);
});

test('calendar: automatic threshold, confirmation, cancellation and expiry match original rules', () => {
  const g = calendarGame();
  assert.match(g.turn(':skip 7 days', 'One week passes.', 'story')[2], /Time Skip:/);
  assert.equal(calendarDate(g), '8 January 2000 AD');
  assert.match(g.turn(':skip 8 days', 'Ignored.', 'story')[2], /Confirm Time Skip/);
  assert.match(g.turn(':no', 'Ignored.', 'story')[2], /Time Skip Cancelled/);
  assert.equal(calendarDate(g), '8 January 2000 AD');
  g.turn(':skip 8 days', 'Ignored.', 'story');
  g.turn(':ideas', '1. Wait.\n2. Go.\n3. Talk.\n4. Hide.');
  assert.match(g.turn(':yes', 'Ignored.', 'story')[2], /no pending time skip/);
  assert.equal(calendarDate(g), '8 January 2000 AD');
  g.turn(':skip 8 days', 'Ignored.', 'story');
  assert.match(g.turn(':yes', 'The harbor wakes.', 'story')[2], /Time Skip:/);
  assert.equal(calendarDate(g), '16 January 2000 AD');
});

test('calendar: invalid dates and durations preserve the date, while era-only edits retain undo', () => {
  const g = calendarGame();
  setCalendarDate(g, '31 February 2000 Invalid');
  g.context();
  assert.equal(calendarDate(g), '1 January 2000 AD');
  assert.match(calendarCard(g).description, /Last edit error: Invalid date/);
  assert.match(g.turn(':skip 0 days', 'Ignored.', 'story')[2], /must be greater than zero/);
  g.turn(':skip 3 days', 'The lake freezes.', 'story');
  setCalendarDate(g, '4 January 2000 New Era');
  assert.match(g.turn(':undo', 'Ignored.', 'story')[2], /Date restored: 4 January 2000 New Era → 1 January 2000 New Era/);
  setCalendarDate(g, '2001-02-05');
  g.context();
  assert.equal(calendarDate(g), '5 February 2001 New Era');
});

test('calendar: explicit undo expires after the original three-action window', () => {
  const g = calendarGame();
  g.turn(':skip 2 days', 'Waves break against the shore.', 'story');
  for (let i = 0; i < 3; i++) g.turn('A sailor looks on.', 'The waves rise.', 'story');
  assert.match(g.turn(':undo', 'Ignored.', 'story')[2], /Nothing to undo/);
  assert.equal(calendarDate(g), '3 January 2000 AD');
});

test('calendar: Retry redraws the skip once, and undoing its history restores the date', () => {
  const g = calendarGame();
  g.turn(':skip 5 days', 'The ship returns.', 'story');
  assert.equal(calendarDate(g), '6 January 2000 AD');
  const [context, output] = g.retry('A new ship returns.');
  assert.match(timePart(context), /Current date: 6 January 2000 AD/);
  assert.match(output, /Time Skip: 1 January 2000 AD → 6 January 2000 AD/);
  assert.equal(g.state.WorldCalendar.journal.length, 1);
  assert.equal(calendarDate(g), '6 January 2000 AD');
  g.history.splice(-2);
  assert.match(g.context(), /Current date: 1 January 2000 AD/);
  assert.equal(g.state.WorldCalendar.journal.length, 0);
});

test('calendar: date receipts and transaction markers stay out of later Toolbox narration', () => {
  const g = calendarGame();
  const [marker, , receipt] = g.turn(':date', 'Ignored.', 'story');
  assert.match(marker, /^[\u200B-\u200D]+$/);
  assert.match(receipt, />>> Simple Calendar/);
  assert(g.history.some(h => h.text === marker));
  const context = g.context();
  assert.match(context, /Current date: 1 January 2000 AD/);
  assert.doesNotMatch(context, />>> Simple Calendar|[\u200B-\u200D]/);
  g.history.at(-1).text = receipt.replace('>>> Simple Calendar', '>>> World Calendar');
  assert.doesNotMatch(g.context(), />>> World Calendar/);
  g.turn(':skip night', 'The new morning arrives.', 'story');
  const next = g.context();
  assert.match(next, /The new morning arrives/);
  assert.doesNotMatch(next, /[\u200B-\u200D]/);
});

test('calendar: active skip defers a due Toolbox schedule and next Continue can run it', () => {
  const g = calendarGame();
  g.add({title:'📅 Tool Schedule', type:'Schedule',
    entry:'Scheduled Commands - Sorted by Upcoming\n> Tool: Speed - Timer: 0 - Rate: 1 - Start: 0 - Request: 4'});
  const [ , ctx, output] = g.turn(':skip night', 'The dawn rises.', 'story');
  assert.match(ctx, /short overnight transition/);
  assert.doesNotMatch(ctx, /faster than the normal pace|accelerated rate/);
  assert.match(output, /Night Skip:/);
  assert.doesNotMatch(output, /Story speed set/);
  assert.match(g.name('📅 Tool Schedule').entry, /Timer: 0/);
  assert.match(g.context(), /quadruple the normal pace|4x speed/);
  assert.match(g.output('The ship moves.'), /Story speed set to 4x/);
});

test('calendar: editor changes to a generated Toolbox card apply before a calendar turn', () => {
  const g = calendarGame();
  g.turn(':card -s -t=character Mara', modelCard);
  g.history.at(-1).text = g.history.at(-1).text.replace('Personality: Direct','Personality: Calm');
  g.turn(':skip night', 'Mara gets up.', 'story');
  assert.match(g.name('Mara - Character (Protagonist)').entry, /Personality: Calm/);
  assert.equal(calendarDate(g), '2 January 2000 AD');
});

test('calendar: Simple Calendar is excluded from Toolbox lore prompts and update targets', () => {
  const g = calendarGame();
  const id = calendarCard(g).id;
  const [, context] = g.turn(':card Mara', 'Title: Mara\nCategory: Character\nType: Character\nName: Mara');
  assert.doesNotMatch(context, /BANNED TOPICS:.*Simple Calendar/);
  g.cards.splice(g.cards.indexOf(g.name('🧍 Mara - Character')), 1);
  const [, , output] = g.turn(':update Simple Calendar', 'OUTPUT ABORTED');
  assert.match(output, /No matching card/);
  assert.equal(calendarCard(g).id, id);
  assert.equal(calendarDate(g), '1 January 2000 AD');
});

test('calendar: consumable calendar receipts cannot apply Smart Context model directives', () => {
  const g = calendarGame();
  g.add({title:'🏡 Harbor - Location', type:'Prompt - World', entry:'> Detail: LORE_MARKER'});
  g.set('Context','Enable AI Card Management',true);
  g.turn(':date', 'Unload: Harbor', 'story');
  assert.match(g.context(), /LORE_MARKER/);
  assert.match(g.name('📋️ Prompt Load Order').entry, /^Y - .*Harbor/m);
});

test('calendar: tight ordinary/tool context counts date before trimming and keeps the final block', () => {
  const g = calendarGame({maxChars: 1450});
  g.add({title:'Part 1 - Story Summary', type:'Story Summary', entry:'Heavy summary. '.repeat(250)});
  g.input(':ideas a plot twist');
  const context = g.context('Long memory: ' + 'Lore. '.repeat(280) + '\nRecent Story:');
  assert(context.length <= 1450);
  assert.match(context, /Choose Your Own Adventure Choice Writer/);
  assert.match(timePart(context), /Current date: 1 January 2000 AD/);
  assert.match(context, /<\/SYSTEM>$/);
  assert.match(g.output('1. Wait.\n2. Go.\n3. Talk.\n4. Hide.'), /^.*\(Y\/N\): N\n1\. Wait/s);
});

test('calendar: Smart Summary stays within its budget and its model prompt receives no current-date overlay', () => {
  const g = shortStoryWithSummaries(4200, 15);
  setCalendarEnabled(g, true);
  const ctx = g.context(summaryOverflow);
  assert(ctx.length <= 4200);
  assert.match(ctx, /# Story Summary to Compress/);
  assert.match(ctx, /## Your highest priority goal/);
  assert.doesNotMatch(ctx, /WORLD TIME|Current date:/);
  assert.match(g.output('Mara and Quinn delivered cargo.'), /Story summary created/);
  assert.equal(calendarDate(g), '1 January 2000 AD');
});

test('calendar: a calendar action on genuinely empty history is not replaced by Dynamic Opening', () => {
  const upstreamGame = makeGame({folder: calendarUpstream}).init();
  const g = makeGame({history: [], storyCards: upstreamGame.cards,
    state: {toolbox:{defaultSettingsOverride:{Hidden:{'Dynamic Opening':true}}}}});
  const [input, context, output] = g.turn(':date', 'Discard.', 'start');
  assert.match(input, /^[\u200B-\u200D]+$/);
  assert.match(timePart(context), /1 January 2000 AD/);
  assert.match(output, />>> Simple Calendar/);
});

test('calendar: engine settings and optional-module exclusion are auditable in the delivered source', () => {
  const sourceText = fs.readFileSync(scriptPath(source, 'Library.js'), 'utf8');
  const originalText = fs.readFileSync(path.join(calendarUpstream, 'Library.js'), 'utf8');
  const settings = text => text.match(/globalThis\.WorldCalendarSettings = \{[\s\S]*?\n\};/)?.[0];
  assert.equal(settings(sourceText), settings(originalText)
    .replace('"World Calendar"', '"⏳ Simple Calendar"')
    .replace('AUTO_SKIP_LIMIT_DAYS: 7', 'AUTO_SKIP_LIMIT_DAYS: 7,\n  SEASONS_ENABLED: true'));
  assert.doesNotMatch(sourceText, /function (?:InnerSelf|AutoCards)\b|globalThis\.MainSettings/);
});

test('calendar: Fast Forward retains its original narrative role and leaves the tracked date alone', () => {
  const g = calendarGame();
  const [input, context, output] = g.turn(':f the next morning', 'The harbor lights go out.');
  assert.match(input, /Fast Forward: Events leading up to the next morning/);
  assert.match(context, /Role: Scene Change Summarizer/);
  assert.match(timePart(context), /Current date: 1 January 2000 AD/);
  assert.match(output, /\(Y\/N\): Y\nThe harbor lights go out\./);
  assert.equal(calendarDate(g), '1 January 2000 AD');
});

test('calendar: month-end and Gregorian century rules survive combination and undo', () => {
  const g = calendarGame();
  setCalendarDate(g, '31 January 2100 Distant Era');
  assert.match(g.turn(':skip 1 month 1 day', 'Discard.', 'story')[2], /Confirm Time Skip/);
  g.turn(':yes', 'A new month begins.', 'story');
  assert.equal(calendarDate(g), '1 March 2100 Distant Era');
  g.turn(':undo','Discard.','story');
  assert.equal(calendarDate(g), '31 January 2100 Distant Era');
});
