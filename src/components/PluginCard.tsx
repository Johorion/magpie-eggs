import { memo, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { AppWindow, Check, ChevronRight, Copy, ExternalLink, Loader2, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Plugin } from "@/lib/data";
import { INSTALL_PREFIX, installTarget } from "../../shared/filters.mjs";
import { copyWithToast } from "@/lib/clipboard";
import { installOrCopy } from "@/lib/install";
import { formatDate, initialOf } from "@/lib/format";
import { cn } from "@/lib/utils";

interface PluginCardProps {
  plugin: Plugin;
  starred: boolean;
  onToggleStar: (plugin: Plugin) => void;
  starBusy?: boolean;
  canOpenInMagpie: boolean;
  isMobile: boolean;
  index: number;
  onOpen?: (plugin: Plugin) => void;
}

function PluginLogo({ plugin }: { plugin: Plugin }) {
  const [failed, setFailed] = useState(false);

  if (plugin.icon && !failed) {
    return (
      <img
        src={new URL(plugin.icon, document.baseURI).href}
        alt={`${plugin.displayName} 图标`}
        loading="lazy"
        decoding="async"
        className="size-10 shrink-0 rounded-[12px] border object-cover"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-[12px] border bg-code text-[13px] font-semibold text-ink-2"
    >
      {initialOf(plugin.displayName)}
    </span>
  );
}

function PluginCardBase({
  plugin,
  starred,
  onToggleStar,
  starBusy,
  canOpenInMagpie,
  index,
  onOpen
}: PluginCardProps) {
  const repoUrl = plugin.repoUrl;
  const providers = plugin.providers ?? [];
  const target = installTarget(plugin);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);
  const repoPath = `${plugin.host}/${plugin.owner}/${plugin.repo}`;

  function copyInstall() {
    void copyWithToast(plugin.install, "安装命令已复制");
    setCopied(true);
    window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(false), 1400);
  }

  function openInMagpie() {
    installOrCopy(plugin, canOpenInMagpie);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.018, 0.36), ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.995 }}
      className="h-full"
    >
      <Card
        data-plugin={plugin.repo}
        data-provider={plugin.provider}
        className={cn(
          "group flex min-w-0 flex-col transition-[box-shadow,border-color] duration-200 hover:border-ink-3/35 hover:shadow-[var(--card-shadow-hover)]",
          plugin.paused && "opacity-75"
        )}
      >
        <CardHeader className="gap-3 p-4 pb-3 sm:p-5 sm:pb-3">
          <div className="flex items-start gap-3">
            <PluginLogo plugin={plugin} />

            <div className="min-w-0 flex-1 space-y-1">
              <CardTitle role="heading" aria-level={2} className="truncate text-[16px] leading-snug">
                {onOpen ? (
                  <button
                    type="button"
                    onClick={() => onOpen(plugin)}
                    title={`${plugin.displayName || plugin.repo} · 查看详情`}
                    className="truncate text-left transition-colors hover:text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
                  >
                    {plugin.displayName || plugin.repo}
                  </button>
                ) : (
                  <a
                    href={repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={plugin.displayName || plugin.repo}
                    className="transition-colors hover:text-ink-2"
                  >
                    {plugin.displayName || plugin.repo}
                  </a>
                )}
              </CardTitle>
              <p className="truncate font-mono text-[0.7rem] text-ink-3" title={repoPath}>
                {repoPath}
              </p>
            </div>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 shrink-0"
                  aria-pressed={starred}
                  aria-label={starred ? "取消收藏" : "收藏"}
                  disabled={starBusy}
                  onClick={() => onToggleStar(plugin)}
                >
                  {starBusy ? (
                    <Loader2 className="size-[15px] animate-spin text-ink-3" />
                  ) : (
                    <motion.span
                      key={starred ? "on" : "off"}
                      initial={{ scale: 0.55, rotate: -14 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: "spring", stiffness: 520, damping: 20 }}
                      className="inline-flex"
                    >
                      <Star className={cn("size-[15px]", starred ? "fill-ink text-ink" : "text-ink-3")} />
                    </motion.span>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{starred ? "已收藏，点击取消" : "收藏（连了 GitHub 会同时 star）"}</TooltipContent>
            </Tooltip>
          </div>

          <CardDescription className="line-clamp-3 h-[4.1rem] break-words text-[13.5px] leading-relaxed">
            {plugin.summary || plugin.description || "作者还没写简介。"}
          </CardDescription>
        </CardHeader>

        <CardContent className="flex h-[54px] flex-wrap content-start gap-1.5 overflow-hidden px-4 pb-4 sm:px-5">
          {plugin.paused && (
            // 仓库自己有 statusLabels 就只显示它（如天禧AI 的「维护」）；没有才用默认「风控严」。
            // 两个标签同时挂上去会让人以为这是两条独立状态。
            <Badge
              variant="outline"
              className="border-red-500/40 font-medium text-red-600 dark:text-red-400"
            >
              {plugin.pausedLabel || "风控严"}
            </Badge>
          )}
          {plugin.version && (
            <Badge variant="secondary" className="font-mono">
              v{plugin.version}
            </Badge>
          )}
          {providers.slice(0, 2).map((p) => (
            <Badge key={p} variant="outline" title={providers.join(" · ")} className="font-mono text-ink-3">
              {p}
            </Badge>
          ))}
        </CardContent>

        <CardFooter className="mt-auto flex-col items-stretch gap-2.5 px-4 pb-4 pt-0 sm:px-5 sm:pb-5">
          {/* 整块命令就是复制按钮：点哪儿都能复制，不用再单独放一个「复制」 */}
          <button
            type="button"
            onClick={copyInstall}
            title="点击复制安装命令"
            aria-label="点击复制安装命令"
            className="group/code block w-full rounded-xl border bg-code px-3 py-2.5 text-left font-mono text-[12.5px] leading-snug transition-colors hover:border-ink-3/40 hover:bg-code/70 active:scale-[0.995]"
          >
            <span className="block text-[11px] text-ink-3">$ {INSTALL_PREFIX}</span>
            <span className="mt-0.5 flex items-center gap-1.5">
              <span className="min-w-0 truncate text-ink-2">{target}</span>
              <motion.span
                key={copied ? "yes" : "no"}
                initial={{ scale: 0.6, opacity: 0.5 }}
                animate={{ scale: 1, opacity: 1 }}
                className="ml-auto inline-flex shrink-0 items-center gap-1 text-[11px] text-ink"
              >
                {copied ? (
                  <>
                    <Check className="size-3" />
                    已复制
                  </>
                ) : (
                  <Copy className="size-3 opacity-0 transition-opacity group-hover/code:opacity-60" />
                )}
              </motion.span>
            </span>
          </button>
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-[0.7rem] text-ink-3">
              更新于 {formatDate(plugin.updatedAt)}
              {plugin.stars > 0 ? ` · ★ ${plugin.stars}` : ""}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              {/* 深链只认 npm 包名（magpie 的原话：magpie://plugin links name a package）。
                  没发布到 npm 的插件也走深链，把仓库名当包名交给 magpie 去 npm 查；
                  查不到时 magpie 会给提示，比静默复制命令更清楚。
                  没检测到本机 magpie 时退回复制安装命令。 */}
              <button
                type="button"
                onClick={canOpenInMagpie ? openInMagpie : copyInstall}
                aria-label={
                  canOpenInMagpie
                    ? `在 magpie 中安装 ${plugin.displayName || plugin.repo}`
                    : `复制 ${plugin.displayName || plugin.repo} 的安装命令`
                }
                title={
                  canOpenInMagpie
                    ? "在 magpie 面板中打开，由你确认安装"
                    : "没检测到本机 magpie，点击复制安装命令"
                }
                className="inline-flex h-7 items-center gap-1 rounded-full bg-ink px-3 text-[12.5px] font-medium text-background transition-opacity hover:opacity-88 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/30 active:scale-[0.97]"
              >
                <AppWindow className="size-3" />
                安装
              </button>
              <Button variant="ghost" size="icon" className="size-7" asChild>
                <a href={repoUrl} target="_blank" rel="noreferrer" aria-label="打开仓库">
                  <ExternalLink className="size-3.5" />
                </a>
              </Button>
              {onOpen && (
                <button
                  type="button"
                  onClick={() => onOpen(plugin)}
                  aria-label={`查看 ${plugin.displayName || plugin.repo} 详情`}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-card px-3 text-[12.5px] font-medium text-ink transition-colors hover:border-ink/25 hover:bg-bg-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25 active:scale-[0.97]"
                >
                  详情
                  <ChevronRight className="size-3.5 text-ink-3" />
                </button>
              )}
            </div>
          </div>
        </CardFooter>
      </Card>
    </motion.div>
  );
}

export const PluginCard = memo(PluginCardBase);