function ghEscapeProp(s) {
  return String(s)
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A")
    .replaceAll(":", "%3A")
    .replaceAll(",", "%2C");
}

function ghEscapeVal(s) {
  return String(s)
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A");
}

/**
 * Format a LintReport as "text", "json", or "github" workflow annotations.
 */
export function formatReport(report, format = "text") {
  const mode = String(format).toLowerCase();
  if (mode === "json") {
    return JSON.stringify(report, null, 2);
  }
  if (mode === "github") {
    const file = ghEscapeProp(report.source);
    return report.findings
      .map((f) => {
        const level = f.severity === "info" ? "notice" : f.severity;
        return `::${level} file=${file},line=${f.line}::${ghEscapeVal(`[${f.rule}] ${f.message} — ${f.fix}`)}`;
      })
      .join("\n");
  }

  const status = report.valid ? "PASS" : "FAIL";
  const lines = [
    `${status} ${report.source} — score ${report.score}/100 (${report.grade}) | ${report.errors} error(s), ${report.warnings} warning(s), ${report.info} info`,
  ];
  for (const f of report.findings) {
    lines.push(`  ${f.severity.padEnd(7)} L${String(f.line).padEnd(4)} ${f.message} [${f.rule}]`);
    lines.push(`               fix: ${f.fix}`);
  }
  return lines.join("\n");
}
