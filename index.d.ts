export type Severity = "error" | "warning" | "info";

export interface ParsedTag {
  name: string;
  attrs: Record<string, string | true>;
  line: number;
  inHead: boolean;
}

export interface FontFaceBlock {
  body: string;
  line: number;
}

export interface ParsedDocument {
  links: ParsedTag[];
  scripts: ParsedTag[];
  images: ParsedTag[];
  fontFaces: FontFaceBlock[];
}

export interface Finding {
  rule: string;
  severity: Severity;
  line: number;
  message: string;
  fix: string;
  impact: number;
}

export interface LintOptions {
  source?: string;
  origin?: string;
  strict?: boolean;
  maxPreloads?: number;
  maxPreconnects?: number;
}

export interface LintStats {
  preloads: number;
  preconnects: number;
  dnsPrefetches: number;
  modulePreloads: number;
  images: number;
  headScripts: number;
  fontFaces: number;
}

export interface LintReport {
  source: string;
  score: number;
  grade: "A+" | "A" | "B" | "C" | "D" | "F";
  valid: boolean;
  errors: number;
  warnings: number;
  info: number;
  stats: LintStats;
  findings: Finding[];
}

export declare function parseHtml(html: string): ParsedDocument;
export declare function lintResourceHints(html: string, options?: LintOptions): LintReport;
export declare function formatReport(report: LintReport, format?: "text" | "json" | "github"): string;
export declare const VALID_AS_VALUES: ReadonlySet<string>;
