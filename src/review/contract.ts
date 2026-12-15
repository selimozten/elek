/** Keep formatting in the host. The model supplies only review evidence. */
export const REVIEW_RESPONSE = [
  "### Response format",
  "Return one JSON object without Markdown fences, narration or an approval verdict.",
  'Example: {"findings":[{"severity":"important","title":"Page skips the last item","evidence":"The slice ends at offset + size - 1, which is exclusive.","impact":"One item is lost between pages.","fix":"Use offset + size as the end index.","anchor":{"path":"src/page.ts","line":14,"startLine":12}}]}',
  "Use critical, important or minor severity, ordered by impact. Respect the repository severity threshold.",
  "Give each finding a title, evidence, impact and fix. Trace the failing scenario to changed code.",
  "Use the file path and new-side line number from the diff. For a range, include startLine.",
  "Use a null anchor when no changed line fits. Cite the relevant code in the evidence.",
  'When there are no findings, return {"findings":[]}.',
];
