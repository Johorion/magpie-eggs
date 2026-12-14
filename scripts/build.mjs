#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { installFor, isPaused, isPluginRepo } from "../shared/filters.mjs";
import { pickReleaseChannels } from "../shared/releases.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const UA = "magpie-hub-build (+https://github.com/Johorion/magpie-eggs)";
const GH_TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";;
const OUT_DIR = path.join(ROOT, "public", "data");
const ICON_DIR = path.join(OUT_DIR, ".icons-next");
const ICON_FINAL = path.join(OUT_DIR, "icons");

const config = JSON.parse(await readFile(path.join(ROOT, "config.json"), "utf8"));
// 本站自己的包名，用来识别从模板复制来的 package.json
const selfName = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8")).name;
const include = new Set((config.include ?? []).map(String));
const exclude = new Set((config.exclude ?? []).map(String));
// 手动维护名单：仓库说明里没写「停止维护」但确实已经停更的，用 config.json 的 paused 数组标出来。
const pausedNames = new Set((config.paused ?? []).map((name) => String(name).trim().toLowerCase()));
const sources = (config.sources ?? [{ provider: "github", owner: config.owner }]).map((source) => ({
  provider: source.provider ?? "github",
  owner: source.owner ?? (source.repo ? source.repo.split("/")[0] : null),
  repo: source.repo ?? null
}));

async function get(url, accept = "application/json") {
  const headers = { "user-agent": UA, accept };
  if (GH_TOKEN && url.startsWith("https://api.github.com")) headers.authorization = `Bearer ${GH_TOKEN}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${url}`);
  return res;
}

const json = async (url) => (await get(url)).json();

async function readLocalJson(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return null;
  }
}

// raw.githubusercontent.com 在国内常见「DNS 能解析、TCP 全超时」，一挂就是全站数据洗空：
// package.json 读不到 → displayName/version/npmName 全 null，图标也下载不到。
// 镜像走前缀代理，镜像 URL = 前缀 + 完整原始 URL；直连优先，失败再逐个换。
const RAW_MIRRORS = (process.env.MAGPIE_RAW_MIRRORS || "https://ghproxy.net/,https://gh-proxy.com/")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);
const RAW_TIMEOUT = 20_000;

function rawCandidates(url) {
  if (!/^https:\/\/raw\.githubusercontent\.com\//.test(url)) return [url];
  return [url, ...RAW_MIRRORS.map((prefix) => `${prefix}${url}`)];
}

async function fetchRaw(url, init = {}) {
  for (const candidate of rawCandidates(url)) {
    try {
      const res = await fetch(candidate, { ...init, signal: AbortSignal.timeout(RAW_TIMEOUT) });
      if (res.ok) {
        if (candidate !== url) console.warn(`  ~ raw 走镜像 ${candidate.slice(0, 40)}…`);
        return res;
      }
    } catch {
      // 换下一个候选
    }
  }
  return null;
}

async function text(url) {
  try {
    const res = await fetchRaw(url, { headers: { "user-agent": UA, accept: "text/plain" } });
    if (res) return await res.text();
  } catch {
    // 落到 contents API
  }
  // 最后一层：raw 与镜像全挂时走 api.github.com/repos/{o}/{r}/contents/{path}（本机实测通）。
  const m = url.match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/);
  if (!m) return null;
  const [, owner, repo, ref, file] = m;
  try {
    const res = await get(
      `https://api.github.com/repos/${owner}/${repo}/contents/${file}?ref=${ref}`,
      "application/vnd.github+json"
    );
    const data = await res.json();
    if (!data?.content) return null;
    console.warn(`  ~ ${repo}/${file} 走 contents API`);
    return Buffer.from(data.content, data.encoding === "base64" ? "base64" : "utf8").toString("utf8");
  } catch {
    return null;
  }
}

async function listSource(source) {
  if (source.repo) {
    const [owner, repo] = source.repo.split("/");
    const api =
      source.provider === "gitee"
        ? `https://gitee.com/api/v5/repos/${owner}/${repo}`
        : `https://api.github.com/repos/${owner}/${repo}`;
    return [normalize(await json(api), source.provider, owner)];
  }

  const repos = [];
  for (let page = 1; page <= 10; page++) {
    const api =
      source.provider === "gitee"
        ? `https://gitee.com/api/v5/users/${source.owner}/repos?per_page=100&sort=updated&page=${page}`
        : `https://api.github.com/users/${source.owner}/repos?per_page=100&sort=updated&page=${page}`;
    const batch = await json(api);
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  return repos.map((repo) => normalize(repo, source.provider, source.owner));
}

function normalize(repo, provider, owner) {
  return {
    provider,
    owner,
    name: repo.name,
    branch: repo.default_branch || "main",
    description: repo.description || "",
    stars: repo.stargazers_count ?? 0,
    topics: repo.topics ?? [],
    archived: Boolean(repo.archived),
    updatedAt: repo.pushed_at || repo.updated_at || ""
  };
}

await rm(ICON_DIR, { recursive: true, force: true });
await mkdir(ICON_DIR, { recursive: true });

function dataUriToBuffer(uri) {
  const comma = uri.indexOf(",");
  if (comma < 0) return null;
  const meta = uri.slice(5, comma);
  const payload = uri.slice(comma + 1);
  try {
    return meta.includes("base64")
      ? Buffer.from(payload, "base64")
      : Buffer.from(decodeURIComponent(payload), "utf8");
  } catch {
    return null;
  }
}

async function writeIcon(plugin) {
  const value = plugin.iconSource;
  if (!value || typeof value !== "string") return null;

  let buffer = null;
  if (value.startsWith("data:")) {
    buffer = dataUriToBuffer(value);
  } else {
    const url = /^https?:\/\//.test(value) ? value : `${plugin.rawBase}/${value.replace(/^\.?\//, "")}`;
    const res = await fetchRaw(url, { headers: { "user-agent": UA } });
    if (res) buffer = Buffer.from(await res.arrayBuffer());
  }
  if (!buffer?.length) return null;

  // 文件名带内容哈希：图标换了但文件名不变时，CDN 和浏览器会一直喂旧的那张
  // （实测：线上还是 848 B 的 16px 旧图，本地早就 43 KB / 192px 了）。
  const digest = createHash("sha1").update(buffer).digest("hex").slice(0, 8);
  const file = `${plugin.provider}-${plugin.owner}-${plugin.repo}-${digest}.png`;
  try {
    // SVG 必须给 density：sharp 默认按 72 DPI 栅格化，16×16 viewBox 的图标只出 16px，
    // 再被 withoutEnlargement 挡住放大，最后存进 96px 的坑里就是一团糊。
    // 24 单位的 viewBox 要出 96px，density 至少 96/24*72=288，留 4 倍余量。
    // 卡片按 40 CSS px 显示，2x 屏要 80px，3x 屏要 120px。
    // 以前只存 96px，再被 object-cover 裁一圈，落到 2x 屏上就是糊的。
    // 统一出 192px（2x 有余量），SVG 用高 density 栅格化保证边缘锐利。
    const isSvg = /<svg[\s>]/i.test(buffer.subarray(0, 512).toString("utf8"));
    const ICON_PX = 192;
    await sharp(buffer, isSvg ? { density: Math.max(1152, Math.ceil((ICON_PX / 24) * 72) * 2) } : {})
      .resize(ICON_PX, ICON_PX, { fit: "inside", withoutEnlargement: false })
      .png({ compressionLevel: 9 })
      .toFile(path.join(ICON_DIR, file));
    return `data/icons/${file}`;
  } catch {
    return null;
  }
}

const pickZh = (summary) =>
  summary && typeof summary === "object" ? summary.zh || summary.en || "" : "";

function firstParagraph(markdown) {
  if (!markdown) return "";
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let inFence = false;
  const paragraph = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (!line) {
      if (paragraph.length) break;
      continue;
    }
    if (/^(#{1,6}\s|>|\||<|!\[|-{3,}|={3,})/.test(line)) {
      if (paragraph.length) break;
      continue;
    }
    paragraph.push(line);
  }
  return paragraph
    .join(" ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]/g, "")
    .trim();
}

async function detail(repo) {
  const rawBase =
    repo.provider === "gitee"
      ? `https://gitee.com/${repo.owner}/${repo.name}/raw/${repo.branch}`
      : `https://raw.githubusercontent.com/${repo.owner}/${repo.name}/${repo.branch}`;

  const pkgText = await text(`${rawBase}/package.json`);
  // 读不到 package.json 说明 raw 通道断了，不是这个仓库没有包。
  // 以前这里静默产出 displayName=仓库名、version=null 的空壳，一次网络故障就能把
  // 51 个插件的版本/图标/名称全洗掉。现在直接抛错，交给失败计数拦住写盘。
  if (!pkgText) throw new Error("读不到 package.json（raw 通道全部不可用）");
  let pkg = null;
  try {
    pkg = JSON.parse(pkgText);
  } catch {
    throw new Error("package.json 解析失败");
  }

  const entryText = repo.provider === "github" ? await text(`${rawBase}/registry-entry.json`) : null;
  let entry = null;
  try {
    entry = entryText ? JSON.parse(entryText) : null;
  } catch {
    entry = null;
  }

  const magpie = pkg?.magpie ?? {};
  const page = magpie.page && typeof magpie.page === "object" ? magpie.page : {};
  const keywords = Array.isArray(pkg?.keywords) ? pkg.keywords : [];

  // config.json 的 descriptions 可以按仓库名逐条覆盖说明文字。
  // 仓库自述写的是一回事，站点想补充的用法提醒（积分消耗、限流、风控）
  // 是另一回事；没有这个覆盖，每次 npm run data 都会把手写的说明冲掉。
  const descOverride = (config.descriptions ?? {})[repo.name];
  const description =
    typeof descOverride === "string" && descOverride.trim()
      ? descOverride.trim()
      : pkg?.description || repo.description || "";
  const paused = pausedNames.has(String(repo.name).toLowerCase()) || isPaused(
    `${repo.name} ${repo.description} ${description} ${pickZh(entry?.summary)}`,
    repo.archived
  );
  // config.json 的 statusLabels 可以给某个仓库换掉「风控严」这套措辞：
  // 同一个 paused 状态，卡片上说什么、详情里说什么，逐仓库写。
  const labelOverride = (config.statusLabels ?? {})[repo.name];
  const pausedLabel =
    labelOverride && typeof labelOverride.card === "string" && labelOverride.card.trim()
      ? labelOverride.card.trim()
      : undefined;
  const pausedNote =
    labelOverride && typeof labelOverride.detail === "string" && labelOverride.detail.trim()
      ? labelOverride.detail.trim()
      : undefined;

  let summary = pickZh(entry?.summary);
  let readmeText = null;
  const readme = async () => {
    if (readmeText === null) readmeText = await text(`${rawBase}/README.md`);
    return readmeText;
  };
  if (!summary) {
    const paragraph = firstParagraph(await readme());
    summary = /[\u4e00-\u9fa5]/.test(paragraph) ? paragraph : description || paragraph;
  }

  // 门槛信息：只从仓库自述里如实提取，读不到就留 null（前端显示「未标注」），不猜。
  const haystack = `${description} ${summary} ${await readme()}`;
  const detect = (noRe, yesRe) => {
    if (noRe.test(haystack)) return false;
    if (yesRe.test(haystack)) return true;
    return null;
  };
  const requirements = {
    card: detect(/无需绑卡|免绑卡|不用绑卡|不需绑卡|无需信用卡/, /需绑卡|需绑定信用卡|必须绑卡|绑定信用卡/),
    realname: detect(/无需实名|免实名|不需实名|不需要实名/, /需实名|实名认证|需实名认证/),
    phone: detect(/无需手机号|免手机号|不需手机号|不需要手机号/, /需手机号|需手机验证|手机号注册/)
  };
  // config.json 的 requirements 可以按仓库名逐条覆盖（布尔值：false=无需，true=需要）
  const override = (config.requirements ?? {})[repo.name];
  if (override && typeof override === "object") {
    for (const key of ["card", "realname", "phone"]) {
      if (typeof override[key] === "boolean") requirements[key] = override[key];
    }
  }

  const plugin = {
    provider: repo.provider,
    owner: repo.owner,
    repo: repo.name,
    host: repo.provider === "gitee" ? "gitee.com" : "github.com",
    repoUrl:
      repo.provider === "gitee"
        ? `https://gitee.com/${repo.owner}/${repo.name}`
        : `https://github.com/${repo.owner}/${repo.name}`,
    displayName:
      (typeof magpie.name === "string" && magpie.name) ||
      (typeof page.name === "string" && page.name) ||
      (typeof entry?.name === "string" && entry.name) ||
      repo.name,
    description,
    summary,
    version: pkg?.version || null,
    // 个别仓库的 package.json 是从模板复制来的，name 还写着别的包名（例如 magpie-eggs）。
    // 这种名字会让深链 magpie://plugin?name=… 指向错误包，所以要求包名能和仓库名对上。
    npmName: (() => {
      const name = typeof pkg?.name === "string" ? pkg.name.trim() : "";
      if (!name) return null;
      const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
      const token = norm(repo.name).replace(/^(magpie|dsh)/, "");
      const probe = token.slice(0, Math.min(6, token.length));
      if (probe && !norm(name).includes(probe)) {
        // 包名和仓库名对不上时并不等于错：有的仓库把包名换过（如 dumate-max 的包名是 magpie-eggs）。
        // 以前这里直接 return null，深链就永远拿不到 npm 包；现在保留名字，
        // 由后面「去 npm 查这个包的仓库指向是不是 Johorion」来判定，查不到才当没有。
        console.warn(`  ! ${repo.owner}/${repo.name}: 包名 "${name}" 与仓库名不一致，按 npm 仓库指向核对`);
      }
      return name;
    })(),
    providers: Array.isArray(entry?.providers)
      ? entry.providers
      : Array.isArray(magpie.providers)
        ? magpie.providers
        : [],
    paused,
    ...(pausedLabel ? { pausedLabel } : {}),
    ...(pausedNote ? { pausedNote } : {}),
    requirements,
    stars: repo.stars,
    topics: repo.topics,
    updatedAt: repo.updatedAt,
    npmVersion: null,
    icon: null,
    // magpie.icon / page.icon 是 magpie 自己的写法；entry.icon 来自 registry-entry.json。
    // pkg.icon 是 npm 包通用的图标字段，magpie 的「发现」页也认它 —— 有些插件只写了这个，
    // 漏掉它卡片就只能显示首字母占位。
    iconSource: magpie.icon || page.icon || entry?.icon || pkg?.icon || null,
    rawBase
  };

  plugin.install = installFor(plugin);
  plugin.icon = await writeIcon(plugin);
  delete plugin.iconSource;
  delete plugin.rawBase;
  return plugin;
}

const all = [];
const summary = [];
const failures = [];

for (const source of sources) {
  let repos = [];
  try {
    repos = await listSource(source);
  } catch (error) {
    console.warn(`! ${source.provider}:${source.repo ?? source.owner} — ${error.message}`);
    failures.push(`${source.provider}:${source.repo ?? source.owner} — ${error.message}`);
    summary.push({ provider: source.provider, owner: source.owner, repoCount: 0, pluginCount: 0 });
    continue;
  }

  const included = (repo) => include.has(`${source.owner}/${repo.name}`);
  const picked = repos.filter(
    (repo) => !exclude.has(repo.name) && (included(repo) || isPluginRepo(repo))
  );
  const details = [];
  for (let i = 0; i < picked.length; i += 6) {
    const slice = picked.slice(i, i + 6);
    const done = await Promise.all(
      slice.map(async (repo) => {
        try {
          return await detail(repo);
        } catch (error) {
          console.warn(`! ${repo.provider}:${repo.owner}/${repo.name} — ${error.message}`);
          return null;
        }
      })
    );
    details.push(...done.filter(Boolean));
    process.stdout.write(`\r  ${source.owner}: ${Math.min(i + 6, picked.length)}/${picked.length}`);
  }
  process.stdout.write("\n");

  all.push(...details);
  summary.push({
    provider: source.provider,
    owner: source.owner,
    repoCount: repos.length,
    pluginCount: details.length
  });
}

const authorDir = path.join(OUT_DIR, "authors");
await mkdir(authorDir, { recursive: true });
const authors = [];
const profileCache = new Map();

async function profileOf(provider, owner) {
  const key = `${provider}:${owner}`;
  if (!profileCache.has(key)) {
    const api =
      provider === "gitee"
        ? `https://gitee.com/api/v5/users/${owner}`
        : `https://api.github.com/users/${owner}`;
    profileCache.set(key, json(api).catch(() => null));
  }
  return profileCache.get(key);
}

for (const source of sources.filter((item) => item.owner)) {
  let avatar = null;
  try {
    const profile = await profileOf(source.provider, source.owner);
    if (profile?.avatar_url) {
      const res = await fetch(profile.avatar_url, { headers: { "user-agent": UA } });
      if (res.ok) {
        const file = `${source.provider}-${source.owner}.png`;
        await sharp(Buffer.from(await res.arrayBuffer()))
          .resize(64, 64, { fit: "cover" })
          .png({ compressionLevel: 9 })
          .toFile(path.join(authorDir, file));
        avatar = `data/authors/${file}`;
      }
    }
  } catch (error) {
    console.warn(`! avatar ${source.provider}:${source.owner} — ${error.message}`);
  }
  authors.push({ provider: source.provider, owner: source.owner, avatar });
}

// magpie 框架作者的展示位不再抓取第三方身份，页脚只保留框架名。
const magpieAuthor = null;

async function npmLatest(name) {
  try {
    const res = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}/latest`, {
      headers: { accept: "application/json" }
    });
    if (!res.ok) return null;
    const data = await res.json();
    // 只认发到 Johorion 名下的包：同名包可能被别人占用（实测 magpie-capy 归 grokot），
    // 那种情况深链会把人引到别人的包上，必须排除。
    const repoUrl = typeof data?.repository === "string"
      ? data.repository
      : data?.repository?.url ?? "";
    return { version: data?.version ?? null, repo: String(repoUrl) };
  } catch {
    return null;
  }
}

function versionRank(text) {
  const parts = String(text ?? "").match(/\d+/g);
  return parts ? parts.slice(0, 4).map(Number) : [];
}

function versionAtLeast(candidate, floor) {
  const a = versionRank(candidate);
  const b = versionRank(floor);
  if (!a.length || !b.length) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return true;
}

await Promise.all(all.map(async (plugin) => {
  plugin.npmVersion = null;
  if (!plugin.npmName) return;
  const latest = await npmLatest(plugin.npmName);
  if (!latest?.version) return;
  const mine = /johorion/i.test(latest.repo ?? "");
  if (!mine) {
    console.warn(`  ! ${plugin.npmName}: npm 上的仓库指向不是 Johorion（${latest.repo}），不采用`);
    return;
  }
  // npm 落后于仓库时不能用：深链会装到旧版，把仓库里已修的 bug 又装回去。
  if (plugin.version && !versionAtLeast(latest.version, plugin.version)) {
    console.warn(`  ! ${plugin.npmName}: npm 是 ${latest.version}，落后于仓库 ${plugin.version}，不采用`);
    return;
  }
  plugin.npmVersion = latest.version;
}));

const primaryGithub = sources.find((source) => source.provider === "github" && source.owner)?.owner;
if (primaryGithub) {
  try {
    const user = await profileOf("github", primaryGithub);
    const res = await fetch(`${user.avatar_url}&s=128`, { headers: { "user-agent": UA } });
    if (res.ok) {
      await sharp(Buffer.from(await res.arrayBuffer()))
        .resize(96, 96, { fit: "cover" })
        .png({ compressionLevel: 9 })
        .toFile(path.join(ROOT, "public", "owner.png"));
      console.log(`logo: ${primaryGithub} 的头像 → public/owner.png`);
    }
  } catch (error) {
    console.warn(`! logo: ${error.message}`);
  }
}

all.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

if (failures.length) {
  console.error(`有 ${failures.length} 个来源抓取失败：\n  ${failures.join("\n  ")}`);
  if (process.env.MAGPIE_ALLOW_PARTIAL !== "1") {
    console.error("拒绝写入快照（确需写成残缺数据请设 MAGPIE_ALLOW_PARTIAL=1）");
    process.exit(1);
  }
}

const previous = await readLocalJson(path.join(OUT_DIR, "plugins.json"));
const previousCount = Array.isArray(previous?.plugins) ? previous.plugins.length : 0;
if (previousCount && all.length < previousCount * 0.7 && process.env.MAGPIE_FORCE !== "1") {
  console.error(
    `插件数从 ${previousCount} 掉到 ${all.length}，可能是接口异常；确认无误请设 MAGPIE_FORCE=1 重跑`
  );
  process.exit(1);
}

await rm(ICON_FINAL, { recursive: true, force: true });
await rename(ICON_DIR, ICON_FINAL);

const snapshot = {
  generatedAt: new Date().toISOString(),
  authors,
  magpie: magpieAuthor,
  plugins: all
};

await mkdir(OUT_DIR, { recursive: true });
await writeFile(path.join(OUT_DIR, "plugins.json"), `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");



async function magpieReleases() {
  try {
    const res = await fetch("https://api.github.com/repos/yetone/magpie-releases/releases?per_page=100", {
      headers: { accept: "application/vnd.github+json", ...(GH_TOKEN ? { authorization: `Bearer ${GH_TOKEN}` } : {}) },
      signal: AbortSignal.timeout(15_000)
    });
    if (!res.ok) return null;
    const list = await res.json();
    const { latest, stable } = pickReleaseChannels(list);
    if (!latest) return null;
    return { latest, stable };
  } catch {
    return null;
  }
}

const releases = await magpieReleases();
if (!releases) console.warn("! 没读到 magpie 发行列表，前端会用 config.json 里的兜底值");
// magpie 一天发上百个版本，100 条 release 可能全在 24h 冷却期内，stable 就选不出来。
// 这时不能把 stable 写成 null —— 前端会退到 config.json 里早已过期的兜底值。
// 沿用上一版快照的 stable，宁可旧一点也不让它掉档。
const previousVersions = await readLocalJson(path.join(OUT_DIR, "versions.json"));
const stableFallback =
  releases?.stable?.version ??
  (typeof previousVersions?.stable === "string" && previousVersions.stable ? previousVersions.stable : null);
const versions = {
  ...(releases ? { latest: releases.latest.version } : {}),
  stable: stableFallback,
  fetchedAt: new Date().toISOString()
};
if (releases && !releases.stable?.version && stableFallback) {
  console.warn(`! 24h 内没有满足冷却期的版本，stable 沿用上一版 ${stableFallback}`);
}
await writeFile(
  path.join(OUT_DIR, "versions.json"),
  `${JSON.stringify(
    "latest" in versions
      ? versions
      : {
          ...(typeof config.magpieVersion === "string" && config.magpieVersion
            ? { latest: config.magpieVersion }
            : {}),
          ...(typeof config.magpieStableVersion === "string" && config.magpieStableVersion
            ? { stable: config.magpieStableVersion }
            : {}),
          fetchedAt: versions.fetchedAt
        },
    null,
    2
  )}\n`,
  "utf8"
);

console.log(
  `${summary.map((item) => `${item.provider}:${item.owner} ${item.pluginCount}/${item.repoCount}`).join(" · ")}` +
    ` → ${all.length} 个插件 · magpie ${releases?.latest.version ?? "(未知)"}` +
    `${releases?.stable ? ` / 稳定 ${releases.stable.version}` : ""}`
);
