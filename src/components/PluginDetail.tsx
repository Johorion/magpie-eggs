import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  Star
} from "lucide-react";
import type { Plugin, Snapshot } from "@/lib/data";
import { copyWithToast } from "@/lib/clipboard";
import { installOrCopy, magpieLinkName } from "@/lib/install";
import { formatDate, initialOf } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Markdown } from "@/components/Markdown";

const MAX_TEXT = "mx-auto w-full max-w-[1360px] px-5 sm:px-6";

interface PluginDetailProps {
  plugin: Plugin;
  snapshot: Snapshot | null;
  starred: boolean;
  onToggleStar: (plugin: Plugin) => void;
  starBusy?: boolean;
  canOpenInMagpie: boolean;
  onBack: () => void;
  onOpenPlugin: (plugin: Plugin) => void;
}

function readmeUrl(plugin: Plugin) {
  return plugin.provider === "gitee"
    ? `https://gitee.com/${plugin.owner}/${plugin.repo}/raw/HEAD/README.md`
    : `https://raw.githubusercontent.com/${plugin.owner}/${plugin.repo}/HEAD/README.md`;
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-2 px-1 text-[12.5px] font-medium tracking-[0.04em] text-ink-3 uppercase">{children}</h2>
  );
}

function Row({
  label,
  value,
  mono,
  onClick,
  chevron,
  trailing
}: {
  label: string;
  value?: React.ReactNode;
  mono?: boolean;
  onClick?: () => void;
  chevron?: boolean;
  trailing?: React.ReactNode;
}) {
  const content = (
    <>
      <span className="shrink-0 text-[15px] text-ink-2">{label}</span>
      <span className="ml-3 flex min-w-0 flex-1 items-center justify-end gap-1.5 text-right">
        {value !== undefined && (
          <span className={cn("truncate text-[15px] text-ink", mono && "font-mono text-[13px]")}>{value}</span>
        )}
        {trailing}
        {chevron && <ChevronRight className="size-4 shrink-0 text-ink-3" />}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-[46px] w-full items-center px-4 text-left transition-colors hover:bg-bg-2 focus-visible:bg-bg-2 focus-visible:outline-none"
      >
        {content}
      </button>
    );
  }
  return <div className="flex min-h-[46px] items-center px-4">{content}</div>;
}


function reqText(value: boolean | null | undefined, no: string, yes: string) {
  if (value === false) return no;
  if (value === true) return yes;
  return "未标注";
}

function reqTone(value: boolean | null | undefined): "ok" | "warn" | "muted" {
  if (value === false) return "ok";
  if (value === true) return "warn";
  return "muted";
}

function Fact({
  label,
  children,
  tone,
  mono
}: {
  label: string;
  children: React.ReactNode;
  tone?: "ok" | "muted" | "warn" | "danger";
  mono?: boolean;
}) {
  return (
    <div className="flex min-h-[42px] items-center justify-between gap-3 px-4 py-2">
      <span className="shrink-0 text-[13px] text-ink-3">{label}</span>
      <span
        className={cn(
          "min-w-0 truncate text-right text-[13.5px] font-semibold",
          mono && "font-mono text-[12.5px]",
          tone === "ok"
            ? "text-emerald-600 dark:text-emerald-400"
            : tone === "warn"
              ? "text-amber-600 dark:text-amber-400"
              : tone === "danger"
                ? "text-red-600 dark:text-red-400"
                : tone === "muted"
                  ? "text-ink-2"
                  : "text-ink"
        )}
      >
        {children}
      </span>
    </div>
  );
}

function FactCard({
  plugin,
  snapshotAt,
  canOpenInMagpie
}: {
  plugin: Plugin;
  snapshotAt?: string;
  canOpenInMagpie: boolean;
}) {
  const providers = plugin.providers ?? [];
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    if (!linkCopied) return;
    const timer = window.setTimeout(() => setLinkCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [linkCopied]);

  const copyLink = () => {
    copyWithToast(location.href, "页面链接已复制");
    setLinkCopied(true);
  };

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-[14px] border border-border/70 bg-card">
        <div className="border-b border-border/70 px-4 py-3">
          <span className="text-[13px] font-medium text-ink">概况</span>
        </div>

        <div className="divide-y divide-border/60">
          <Fact label="状态" tone={plugin.paused ? "danger" : "ok"}>
            {plugin.paused
              ? [plugin.pausedLabel || "风控严", plugin.pausedNote].filter(Boolean).join(" · ")
              : "可用"}
          </Fact>
          <Fact label="版本" mono>
            {plugin.version || "未知"}
          </Fact>
          <Fact label="最近更新">{formatDate(plugin.updatedAt) || "未知"}</Fact>
          <Fact label="Provider" mono>
            {providers.join(", ") || "—"}
          </Fact>
          <Fact label="包名" mono>
            {plugin.npmName || "—"}
          </Fact>
          <Fact label="Star">{String(plugin.stars ?? 0)}</Fact>
          <Fact label="来源" tone="muted">
            {plugin.provider === "gitee" ? "Gitee" : "GitHub"}
          </Fact>
          <Fact label="绑卡" tone={reqTone(plugin.requirements?.card)}>
            {reqText(plugin.requirements?.card, "无需绑卡", "需绑卡")}
          </Fact>
          <Fact label="实名" tone={reqTone(plugin.requirements?.realname)}>
            {reqText(plugin.requirements?.realname, "无需实名", "需实名")}
          </Fact>
          <Fact label="手机号" tone={reqTone(plugin.requirements?.phone)}>
            {reqText(plugin.requirements?.phone, "无需手机号", "需手机号")}
          </Fact>
          <Fact label="核实" tone="muted">
            {snapshotAt ? formatDate(snapshotAt) : "—"}
          </Fact>
        </div>

        <details className="group border-t border-border/70">
          <summary className="flex min-h-[42px] cursor-pointer list-none items-center justify-between px-4 text-[13px] text-ink-2 transition-colors hover:bg-bg-2 focus-visible:bg-bg-2 focus-visible:outline-none">
            安装方式与依赖
            <ChevronDown className="size-3.5 text-ink-3 transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-2 border-t border-border/60 bg-bg-2/40 px-4 py-3">
            <div>
              <p className="text-[11.5px] text-ink-3">仓库</p>
              <a
                href={plugin.repoUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 block break-all font-mono text-[11.5px] leading-relaxed text-ink underline decoration-border underline-offset-2 hover:decoration-ink"
              >
                {plugin.owner}/{plugin.repo}
              </a>
            </div>
            <div>
              <p className="text-[11.5px] text-ink-3">需要</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">
                magpie 本体 + 该服务自己的账号
                {plugin.npmVersion && plugin.npmName
                  ? "；已发布到 npm，可直接深链安装"
                  : plugin.provider === "github"
                    ? "；GitHub 安装：深链在 magpie 里打开详情，点 Install 从仓库装最新版"
                    : "；未发布到 npm，只能复制命令安装"}
              </p>
            </div>
          </div>
        </details>

        <div className="divide-y divide-border/60 border-t border-border/70">
          <button
            type="button"
            onClick={() => copyWithToast(plugin.repoUrl, "仓库地址已复制")}
            className="flex min-h-[44px] w-full items-center justify-between px-4 text-left transition-colors hover:bg-bg-2 focus-visible:bg-bg-2 focus-visible:outline-none"
          >
            <span className="text-[13px] text-ink-2">复制仓库地址</span>
            <Copy className="size-3.5 text-ink-3" />
          </button>
          <button
            type="button"
            onClick={copyLink}
            className="flex min-h-[44px] w-full items-center justify-between px-4 text-left transition-colors hover:bg-bg-2 focus-visible:bg-bg-2 focus-visible:outline-none"
          >
            <span className="text-[13px] text-ink-2">复制页面链接</span>
            {linkCopied ? <Check className="size-3.5 text-ink" /> : <Copy className="size-3.5 text-ink-3" />}
          </button>
        </div>
      </div>

      <p className="px-1 text-[11.5px] leading-relaxed text-ink-3">
        门槛（绑卡 / 实名 / 手机号）按仓库自述提取；仓库没写明的标「未标注」，不代表不需要。
      </p>

      {magpieLinkName(plugin) ? (
        <button
          type="button"
          onClick={() => installOrCopy(plugin, canOpenInMagpie)}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] bg-ink px-4 text-[14px] font-medium text-background transition-opacity hover:opacity-88 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
        >
          在 magpie 中安装
        </button>
      ) : (
        <button
          type="button"
          onClick={() => copyWithToast(plugin.install, "安装命令已复制")}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] bg-ink px-4 text-[14px] font-medium text-background transition-opacity hover:opacity-88 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
        >
          <Copy className="size-4" />
          复制安装命令
        </button>
      )}
    </div>
  );
}

export function PluginDetail({
  plugin,
  snapshot,
  starred,
  onToggleStar,
  starBusy,
  canOpenInMagpie,
  onBack,
  onOpenPlugin
}: PluginDetailProps) {
  const [readme, setReadme] = useState<string | null>(null);
  const [readmeState, setReadmeState] = useState<"loading" | "ok" | "missing">("loading");
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    let alive = true;
    setReadme(null);
    setReadmeState("loading");
    setShowAll(false);
    fetch(readmeUrl(plugin), { signal: AbortSignal.timeout(12000) })
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error(String(res.status)))))
      .then((text) => {
        if (!alive) return;
        setReadme(text.slice(0, 120_000));
        setReadmeState("ok");
      })
      .catch(() => {
        if (alive) setReadmeState("missing");
      });
    return () => {
      alive = false;
    };
  }, [plugin.owner, plugin.repo, plugin.provider]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const related = useMemo(() => {
    const others = (snapshot?.plugins ?? []).filter(
      (item) => !(item.owner === plugin.owner && item.repo === plugin.repo)
    );
    return others
      .map((item) => {
        const sharedProviders = (item.providers ?? []).filter((p) => (plugin.providers ?? []).includes(p)).length;
        const sharedTopics = (item.topics ?? []).filter((t) => (plugin.topics ?? []).includes(t)).length;
        const sameOwner = item.owner === plugin.owner ? 1 : 0;
        return { item, score: sharedProviders * 3 + sharedTopics * 2 + sameOwner };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((entry) => entry.item);
  }, [plugin, snapshot]);

  const providers = plugin.providers ?? [];
  const topics = plugin.topics ?? [];

  const copyInstall = () => {
    copyWithToast(plugin.install, "安装命令已复制");
    setCopied(true);
  };

  const enter: HTMLMotionProps<"div"> = reduceMotion
    ? {}
    : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.26, ease: "easeOut" } };

  return (
    <motion.div {...enter} className="pb-24">
      {/* 浮层：返回 + 仓库。Liquid Glass 只用在控制层，不压在内容上 */}
      <div className="sticky top-0 z-30 border-b border-border/60 bg-background/72 backdrop-blur-xl backdrop-saturate-150">
        <div className={cn(MAX_TEXT, "flex h-[52px] items-center gap-2")}>
          <button
            type="button"
            onClick={onBack}
            className="-ml-2 inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-[15px] text-ink transition-colors hover:bg-bg-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
          >
            <ArrowLeft className="size-[17px]" />
            插件
          </button>
          <span className="ml-1 min-w-0 flex-1 truncate text-[15px] font-medium text-ink-3">
            {plugin.displayName || plugin.repo}
          </span>
          <a
            href={plugin.repoUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="在浏览器打开仓库"
            className="inline-flex size-[34px] items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-bg-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
          >
            <ArrowUpRight className="size-[17px]" />
          </a>
        </div>
      </div>

      <div className={cn(MAX_TEXT, "pt-6")}>
        {/* 标题区：大标题 + 身份 + 一句话 */}
        <header className="flex items-start gap-4">
          {plugin.icon ? (
            <img
              src={new URL(plugin.icon, document.baseURI).href}
              alt=""
              className="size-[60px] shrink-0 rounded-[14px] border border-border/70 object-cover"
            />
          ) : (
            <span className="grid size-[60px] shrink-0 place-items-center rounded-[14px] border border-border/70 bg-bg-2 text-[22px] font-semibold text-ink-2">
              {initialOf(plugin.displayName)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-[28px] leading-[1.15] font-semibold tracking-[-0.022em] text-ink sm:text-[32px]">
              {plugin.displayName || plugin.repo}
            </h1>
            <p className="mt-1 font-mono text-[12.5px] text-ink-3">
              {plugin.owner}/{plugin.repo}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onToggleStar(plugin)}
            disabled={starBusy}
            aria-pressed={starred}
            aria-label={starred ? "取消收藏" : "收藏"}
            className="inline-flex size-[38px] shrink-0 items-center justify-center rounded-full border border-border/70 transition-colors hover:bg-bg-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25 disabled:opacity-50"
          >
            {starBusy ? (
              <Loader2 className="size-[17px] animate-spin text-ink-3" />
            ) : (
              <Star className={cn("size-[17px]", starred ? "fill-ink text-ink" : "text-ink-3")} />
            )}
          </button>
        </header>

        <p className="mt-4 text-[16.5px] leading-[1.55] text-ink-2">
          {plugin.summary || plugin.description || "作者还没写简介。"}
        </p>

        {(providers.length > 0 || topics.length > 0 || plugin.paused) && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {plugin.paused && (
              // 有自定义 statusLabel 就只显示它（如天禧AI 的「维护」），否则用「风控严」
              <span className="rounded-full border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[12px] font-medium text-red-600 dark:text-red-400">
                {plugin.pausedLabel || "风控严"}
              </span>
            )}
            {providers.map((p) => (
              <span key={p} className="rounded-full border border-border bg-bg-2 px-2.5 py-1 font-mono text-[11.5px] text-ink-2">
                {p}
              </span>
            ))}
            {topics.slice(0, 6).map((t) => (
              <span key={t} className="rounded-full border border-border px-2.5 py-1 text-[12px] text-ink-3">
                {t}
              </span>
            ))}
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_268px] xl:grid-cols-[164px_minmax(0,1fr)_268px]">
          {/* 左侧留白利用：超宽屏才出现的二维码竖栏 */}
          <aside className="hidden xl:col-start-1 xl:row-span-2 xl:row-start-1 xl:block xl:sticky xl:top-[68px] xl:self-start">
            <a
              href="group-qr.png"
              target="_blank"
              rel="noreferrer"
              className="block rounded-[14px] border border-border/70 bg-card p-3 text-center transition-colors hover:border-ink/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
              title="点击查看大图"
            >
              <img
                src="group-qr.png"
                alt="AI 兴趣小组 微信交流群二维码"
                loading="lazy"
                className="mx-auto block w-full rounded-lg border border-border/70 bg-white object-contain p-1"
              />
              <span className="mt-2 block text-[12.5px] font-medium text-ink">扫码入群</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-ink-3">AI 兴趣小组</span>
            </a>
          </aside>

          <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:sticky lg:top-[68px] lg:self-start xl:col-start-3">
            <FactCard plugin={plugin} snapshotAt={snapshot?.generatedAt} canOpenInMagpie={canOpenInMagpie} />
          </aside>

          <div className="min-w-0 lg:col-start-1 lg:row-start-1 xl:col-start-2">
        {/* 安装：整条可点，唯一的高亮动作 */}
        <section>
          <GroupLabel>安装</GroupLabel>
          <div className="divide-y divide-border/70 overflow-hidden rounded-[14px] border border-border/70 bg-card">
            <button
              type="button"
              onClick={copyInstall}
              className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left transition-colors hover:bg-bg-2 focus-visible:bg-bg-2 focus-visible:outline-none"
            >
              <code className="scrollbar-none min-w-0 flex-1 overflow-x-auto font-mono text-[13px] whitespace-nowrap text-ink">
                {plugin.install}
              </code>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 text-[13px] transition-colors",
                  copied ? "text-ink" : "text-ink-3"
                )}
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied ? "已复制" : "复制"}
              </span>
            </button>
            {magpieLinkName(plugin) ? (
              <Row
                label="在 magpie 中打开"
                value="按 Install 安装"
                chevron
                onClick={() => installOrCopy(plugin, canOpenInMagpie)}
              />
            ) : null}
          </div>
          <p className="mt-2 px-1 text-[12.5px] leading-relaxed text-ink-3">
            装好后在 magpie 插件面板里登录账号，模型会出现在列表里。
          </p>
        </section>

        {/* 说明 */}
        <section className="mt-7">
          <div className="mb-2 flex items-baseline justify-between px-1">
            <h2 className="text-[12.5px] font-medium tracking-[0.04em] text-ink-3 uppercase">说明</h2>
            <a
              href={plugin.repoUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[12.5px] text-ink-3 transition-colors hover:text-ink"
            >
              仓库原文 ↗
            </a>
          </div>
          <div className="rounded-[14px] border border-border/70 bg-card px-4 py-4 sm:px-5">
            {readmeState === "loading" && (
              <div className="space-y-2.5 py-1" aria-busy="true" aria-label="正在读取说明">
                {[96, 88, 92, 70].map((w, i) => (
                  <div key={i} className="h-3.5 animate-pulse rounded bg-bg-2" style={{ width: `${w}%` }} />
                ))}
              </div>
            )}

            {readmeState === "missing" && (
              <p className="text-[15px] leading-[1.65] text-ink-2">
                没能读到仓库的 README（可能是私有仓库或网络问题）。
                <a
                  href={plugin.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-1 text-ink underline decoration-border underline-offset-[3px]"
                >
                  直接去仓库看
                </a>
                。
              </p>
            )}

            {readmeState === "ok" && readme && (
              <>
                <div className={cn("relative", !showAll && "max-h-[440px] overflow-hidden")}>
                  <Markdown source={readme} />
                  {!showAll && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-card to-transparent" />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  className="mt-2 inline-flex min-h-[40px] items-center text-[14px] font-medium text-ink transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
                >
                  {showAll ? "收起" : "展开全部"}
                </button>
              </>
            )}
          </div>
        </section>

        {/* 相关 */}
        {related.length > 0 && (
          <section className="mt-7">
            <GroupLabel>相关插件</GroupLabel>
            <div className="divide-y divide-border/70 overflow-hidden rounded-[14px] border border-border/70 bg-card">
              {related.map((item) => (
                <button
                  key={`${item.owner}/${item.repo}`}
                  type="button"
                  onClick={() => onOpenPlugin(item)}
                  className="flex min-h-[58px] w-full items-center gap-3 px-4 text-left transition-colors hover:bg-bg-2 focus-visible:bg-bg-2 focus-visible:outline-none"
                >
                  {item.icon ? (
                    <img
                      src={new URL(item.icon, document.baseURI).href}
                      alt=""
                      loading="lazy"
                      className="size-9 shrink-0 rounded-[9px] border border-border/70 object-cover"
                    />
                  ) : (
                    <span className="grid size-9 shrink-0 place-items-center rounded-[9px] border border-border/70 bg-bg-2 text-[12px] font-semibold text-ink-2">
                      {initialOf(item.displayName)}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-ink">{item.displayName || item.repo}</span>
                    <span className="mt-0.5 block truncate text-[12.5px] text-ink-3">
                      {item.summary || item.description}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-ink-3" />
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="mt-7 xl:hidden">
          <GroupLabel>交流群</GroupLabel>
          <a
            href="group-qr.png"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-4 rounded-[14px] border border-border/70 bg-card p-4 transition-colors hover:border-ink/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
            title="点击查看大图"
          >
            <img
              src="group-qr.png"
              alt="AI 兴趣小组 微信交流群二维码"
              loading="lazy"
              className="size-[104px] shrink-0 rounded-lg border border-border/70 bg-white object-contain p-1"
            />
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold text-ink">扫码加入交流群</span>
              <span className="mt-1 block text-[13px] leading-relaxed text-ink-3">
                微信群「AI 兴趣小组」。装不上、登录不了、想要哪个插件，进群直接问。
              </span>
              <span className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-ink-3">
                点图看大图
                <ChevronRight className="size-3" />
              </span>
            </span>
          </a>
        </section>

          </div>

        </div>

        <p className="mt-8 px-1 text-[12px] leading-relaxed text-ink-3">
          信息来自仓库公开发布，以仓库实际内容为准。
        </p>
      </div>
    </motion.div>
  );
}
