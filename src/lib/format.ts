export function formatDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function initialOf(name: string) {
  const ch = [...(name || "?")][0] ?? "?";
  return /[\u4e00-\u9fa5]/.test(ch) ? ch : ch.toUpperCase();
}
