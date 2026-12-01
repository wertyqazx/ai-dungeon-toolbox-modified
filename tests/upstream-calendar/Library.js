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
// Edit this block before starting a new adventure.
globalThis.WorldCalendarSettings = {
  START_DATE: { year: 2000, month: 1, day: 1 },
  ERA: "AD",
  CALENDAR_CARD_TITLE: "World Calendar",
  MAX_SKIP_YEARS: 1000,
  AUTO_SKIP_LIMIT_DAYS: 7
};

// ——— World Calendar date-only engine ———

function WorldCalendar(hook, inputText) {
  "use strict";

  const ZERO_WIDTH_SPACE = "\u200B";
  const CALENDAR_MARKER = "%WC_CALENDAR_V1%";
  const CALENDAR_KEY = CALENDAR_MARKER;
  const SETTINGS = globalThis.WorldCalendarSettings || {};
  const UNDO_WINDOW_ACTIONS = 3;
  const MAX_YEAR = Math.floor(Number.MAX_SAFE_INTEGER / 366);
  const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  const text = typeof inputText === "string" ? inputText : "";
  if (
    !globalThis.state || typeof state !== "object" || Array.isArray(state) ||
    !globalThis.info || typeof info !== "object" || Array.isArray(info) ||
    !Array.isArray(globalThis.history) || !Array.isArray(globalThis.storyCards)
  ) {
    if (typeof log === "function") log("AI Dungeon World Calendar: required globals are unavailable.");
    return text || ZERO_WIDTH_SPACE;
  }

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

  // Meteorological seasons in the northern hemisphere, derived from the date.
  const formatSeason = (ordinal) => {
    const { month } = ordinalToDate(ordinal);
    if (month >= 3 && month <= 5) return "Spring";
    if (month >= 6 && month <= 8) return "Summer";
    if (month >= 9 && month <= 11) return "Autumn";
    return "Winter";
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
  } : saved;
  if (isUpgrade && Array.isArray(saved.journal)) {
    // An older journey can also change the date. Keep only skips after it.
    const lastJourney = saved.journal.map((item) => item?.kind).lastIndexOf("travel");
    clock.journal = saved.journal.slice(lastJourney + 1)
      .filter((item) => item?.kind === "skip" && isOrdinal(item.beforeDay))
      .map(({ id, marker, kind, beforeDay, afterDay, commitActionCount, commitTurnSerial, undoEligible }) => ({
        id, marker, kind, beforeDay, afterDay, commitActionCount, commitTurnSerial, undoEligible
      }));
  }
  state.WorldCalendar = clock;

  if (!isOrdinal(clock.absoluteDay)) clock.absoluteDay = startOrdinal;
  const defaultEra = String(SETTINGS.ERA || "AD").trim() || "AD";
  if (typeof clock.era !== "string" || !clock.era.trim()) clock.era = defaultEra;
  if (!Number.isSafeInteger(clock.nextTransactionId) || clock.nextTransactionId < 1) {
    clock.nextTransactionId = 1;
  }
  if (!Number.isSafeInteger(clock.inputTurnSerial) || clock.inputTurnSerial < 0) {
    clock.inputTurnSerial = 0;
  }
  if (hook === "input") clock.inputTurnSerial++;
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
        // AI Dungeon's practical API accepts title and notes as the fourth and
        // fifth arguments. Inner Self uses the same extended signature.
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
    if (index < 0 || !storyCards[index]) return true;
    const description = String(storyCards[index].description || "");
    const match = description.match(/^\s*Enabled\s*:\s*(true|false)\s*$/mi);
    return !match || match[1].toLowerCase() !== "false";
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
    const notes = [
      "=== WORLD CALENDAR SETTINGS ===",
      `Enabled: ${enabled}`,
      `Auto-Skip Limit: ${readAutoSkipLimit()} days`,
      "=== END SETTINGS ===",
      "",
      "Edit the Date line in the Entry to set the current date and era.",
      "Season is calculated automatically from the date (northern hemisphere).",
      "Example: Date: 29 February 2000 AE",
      "You can use a multi-word era name. If you omit the era, the current era is kept.",
      "Enter calendar commands as Story actions. Type :help for examples.",
      "Normal story actions leave the date unchanged.",
      ...(clock.lastCardEditError ? [`Last edit error: ${clock.lastCardEditError}`] : [])
    ].join("\n");
    const result = upsertCard({
      keys: CALENDAR_KEY,
      entry: `=== EDITABLE STATE ===\nDate: ${date}\n=== END EDITABLE STATE ===\nSeason: ${formatSeason(clock.absoluteDay)}`,
      type: "class",
      title: String(SETTINGS.CALENDAR_CARD_TITLE || "World Calendar"),
      notes,
      marker: CALENDAR_MARKER
    });
    if (result.index >= 0) clock.lastRenderedDateText = date;
  };

  if (isUpgrade) {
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

  const unwrapCommand = (source) => {
    const lines = source.split("\n").map((line) => line.trim()).filter(Boolean);
    const candidate = (lines[lines.length - 1] || "")
      .replace(/^>\s*you\b/i, "").trim()
      .replace(/^(?:say|try\s+to|attempt\s+to|do)\s+/i, "").trim()
      .replace(/^["'“”]+/, "").replace(/["'“”]+[.!?]?$/, "").trim();
    const match = candidate.match(/^[:/](date|calendar|time|help|skip|yes|no|undo)\b([\s\S]*)$/i);
    return match ? { name: match[1].toLowerCase(), args: match[2].trim() } : null;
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

  const appendContext = (source, block) => {
    const separator = source.endsWith("\n") ? "\n" : "\n\n";
    const addition = `${separator}${block}`;
    const maxChars = Number.isInteger(info.maxChars) ? info.maxChars : null;
    if (!maxChars || source.length + addition.length <= maxChars) return source + addition;
    if (addition.length >= maxChars) return addition.slice(-maxChars);

    const memoryLength = Number.isInteger(info.memoryLength)
      ? Math.max(0, Math.min(source.length, info.memoryLength))
      : 0;
    let memory = source.slice(0, memoryLength);
    const recent = source.slice(memoryLength);
    const available = maxChars - addition.length;
    if (memory.length > available) memory = memory.slice(0, available);
    const recentBudget = Math.max(0, available - memory.length);
    return memory + (recentBudget > 0 ? recent.slice(-recentBudget) : "") + addition;
  };

  const replaceRecentStoryContext = (source, block) => {
    const recentStoryIndex = source.lastIndexOf("Recent Story:");
    const memoryLength = Number.isInteger(info.memoryLength)
      ? Math.max(0, Math.min(source.length, info.memoryLength))
      : 0;
    let persistent = recentStoryIndex >= 0
      ? source.slice(0, recentStoryIndex).trimEnd()
      : source.slice(0, memoryLength).trimEnd();
    const freshRecentStory = `Recent Story:\n\n${block}`;
    const maxChars = Number.isInteger(info.maxChars) ? info.maxChars : null;
    if (!maxChars) return persistent ? `${persistent}\n\n${freshRecentStory}` : freshRecentStory;
    if (freshRecentStory.length >= maxChars) return freshRecentStory.slice(-maxChars);
    const persistentBudget = Math.max(0, maxChars - freshRecentStory.length - 2);
    if (persistent.length > persistentBudget) persistent = persistent.slice(0, persistentBudget).trimEnd();
    return persistent ? `${persistent}\n\n${freshRecentStory}` : freshRecentStory;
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

  const onInput = () => {
    settlePreviousActiveCommand();
    const command = unwrapCommand(text);
    const pending = clock.pending;
    clock.pending = null;
    if (!command) return text;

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
    ">>> World Calendar Commands",
    "",
    "Enter commands as Story actions.",
    ":skip 3 days — advance the date",
    ":skip 1 year 2 months 3 days — combine units",
    ":skip night — advance to the next morning",
    ":date — show the current date and season",
    "To edit the date or era, change the Date line in the World Calendar Story Card Entry.",
    "Example: Date: 29 February 2000 AE (omit the era to keep the current one).",
    ":yes / :no — confirm or cancel a pending skip",
    ":undo — revert the latest time skip within 3 actions",
    "",
    `Skips of ${readAutoSkipLimit()} days or fewer run immediately. Edit Auto-Skip Limit in the World Calendar card to change this.`
  ].join("\n");

  const onContext = () => {
    const active = clock.active;
    const lines = [
      "-----", "<SYSTEM>", "# WORLD TIME — AUTHORITATIVE STATE",
      `Current date: ${formatDate(clock.absoluteDay)}.`,
      `Current season: ${formatSeason(clock.absoluteDay)}.`
    ];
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
    const block = lines.join("\n");
    return active?.kind === "skip" && active.skipStyle === "duration"
      ? replaceRecentStoryContext(text || " ", block)
      : appendContext(text || " ", block);
  };

  const onOutput = () => {
    const active = clock.active;
    if (!active) return text;

    let output = active.message;
    switch (active.kind) {
      case "date":
        output = `>>> World Calendar\nDate: ${formatDate(clock.absoluteDay)}\nSeason: ${formatSeason(clock.absoluteDay)}`;
        break;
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

  if (hook === "input" || hook === "context") readDateOverride();
  reconcileJournal();
  if (!readCalendarEnabled()) {
    clock.active = null;
    clock.pending = null;
    updateCalendarCard(false);
    return text || ZERO_WIDTH_SPACE;
  }

  const output = hook === "input" ? onInput() : hook === "context" ? onContext() : onOutput();
  updateCalendarCard();
  return output || ZERO_WIDTH_SPACE;
}
