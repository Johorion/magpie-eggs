
export function isPluginRepo({ name = "", description = "", topics = [] }) {
  const lower = name.toLowerCase();
  if (lower.startsWith("dsh-")) return false;
  const hay = `${lower} ${description ?? ""} ${(topics ?? []).join(" ")}`.toLowerCase();
  return lower.startsWith("magpie-") || hay.includes("magpie-plugin") || hay.includes("magpie 插件");
}

export function installTarget({ provider, owner, repo }) {
  return provider === "gitee" ? `git+https://gitee.com/${owner}/${repo}` : `github:${owner}/${repo}`;
}

export function installFor(plugin) {
  return `${INSTALL_PREFIX} ${installTarget(plugin)}`;
}

export const INSTALL_PREFIX = "magpie plugin add";

const PAUSED_RE = /停止维护|暂停维护|deprecated|归档|archived/i;

export function isPaused(text, archived = false) {
  return Boolean(archived) || PAUSED_RE.test(text ?? "");
}
