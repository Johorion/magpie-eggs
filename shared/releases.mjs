export const STABLE_RELEASE_AGE_MS = 24 * 60 * 60 * 1000;

const stripTagPrefix = (tag) => String(tag ?? "").trim().replace(/^v/i, "");

export function pickReleaseChannels(releases, now = Date.now()) {
  const usable = (Array.isArray(releases) ? releases : [])
    .filter((release) => release?.tag_name && !release.draft && !release.prerelease)
    .map((release) => ({ version: stripTagPrefix(release.tag_name), publishedAt: release.published_at ?? "" }))
    .filter((release) => release.version);

  const latest = usable[0] ?? null;
  const stable =
    usable.find((release) => {
      const publishedAt = Date.parse(release.publishedAt);
      return Number.isFinite(publishedAt) && now - publishedAt >= STABLE_RELEASE_AGE_MS;
    }) ?? null;

  return { latest, stable };
}

export function releaseAssetUrl(channel, version, file) {
  return channel === "latest"
    ? `https://github.com/yetone/magpie-releases/releases/latest/download/${file}`
    : `https://github.com/yetone/magpie-releases/releases/download/v${version}/${file}`;
}
