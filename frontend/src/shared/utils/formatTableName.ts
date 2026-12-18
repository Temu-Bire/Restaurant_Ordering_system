/**
 * Normalises a table name/label for display so names like "table 3" or "3"
 * render as "Table 3" instead of "Table table 3".
 */
export function formatTableName(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const trimmed = String(value).trim();
  if (!trimmed) return "";
  const withoutPrefix = trimmed.replace(/^table\s+/i, "");
  const capitalised =
    withoutPrefix.charAt(0).toUpperCase() + withoutPrefix.slice(1);
  return `Table ${capitalised}`;
}
