// Toolbox Modified, based on Toolbox v3.34 by FaraC (MIT).
// Original source: https://github.com/FaraC-scripts/Toolbox
const modifier = (text) => {
  if (isSummaryRepairCommand(text)) {
    runSummaryRepair();
    return { text, stop: true };
  }
  return { text: toolboxWithCalendar("input", text) };
};

modifier(text);
