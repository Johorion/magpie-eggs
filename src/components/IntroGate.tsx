import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AppWindow, ArrowRight, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { copyWithToast } from "@/lib/clipboard";
import type { Plugin } from "@/lib/data";
import { storageKeys } from "@/lib/storage";
import { AuthorAvatar } from "@/components/AuthorAvatar";

const SEEN_TTL = 12 * 60 * 60 * 1000;

function fresh(value: string | null) {
  const at = Number(value ?? 0);
  return at > 0 && Date.now() - at < SEEN_TTL;
}

function hasSeen() {
  try {
    if (fresh(sessionStorage.getItem(storageKeys.intro))) return true;
  } catch {
  }
  try {
    return fresh(localStorage.getItem(storageKeys.intro));
  } catch {
    return false;
  }
}

function markSeen() {
  const now = String(Date.now());
  try {
    sessionStorage.setItem(storageKeys.intro, now);
  } catch {
  }
  try {
    localStorage.setItem(storageKeys.intro, now);
  } catch {
  }
}

function buildPrompt(sample?: Plugin) {
  const name = sample?.repo ?? "<插件名>";
  const url = sample?.repoUrl ? `（${sample.repoUrl}）` : "";
  return `插件：${name}${url}

我遇到的问题：<用一句话说清楚就行，比如：登录之后模型列表是空的>

帮我看看是怎么回事。如果确认是插件本身的问题，请直接给作者提 issue 或 PR。`;
}

interface IntroGateProps {
  seconds: number;
  sample?: Plugin;
  canOpenInMagpie: boolean;
}

export function IntroGate({ seconds, sample, canOpenInMagpie }: IntroGateProps) {
  const params = new URLSearchParams(location.search);
  const forced = params.get("gate") === "1";
  const skipped = params.get("gate") === "0";

  const [open, setOpen] = useState(() => {
    if (skipped) return false;
    if (forced) return true;
    return !hasSeen();
  });
  const [ready, setReady] = useState(seconds <= 0);
  const [left, setLeft] = useState(seconds);
  const reduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const prompt = buildPrompt(sample);
  const install = sample?.install ?? "magpie plugin add github:<作者>/<仓库>";
  const hasSample = Boolean(sample);

  const enter = useCallback(() => {
    setOpen(false);
    markSeen();
  }, []);

  function installNow() {
    if (!sample) return;
    // 与 PluginCard 的 installOrCopy 同一套规则：magpie 深链只认 npm 包名，
    // 没发布到 npm 的插件发过去只会空转，直接把命令复制走。
    if (!sample.npmVersion) {
      void navigator.clipboard?.writeText(sample.install ?? install);
      return;
    }
    window.location.href = `magpie://plugin?name=${encodeURIComponent(sample.npmName ?? sample.repo)}`;
  }

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(() => setReady(true), Math.max(0, seconds) * 1000);
    setLeft(seconds);
    const tick = window.setInterval(() => {
      setLeft((value) => (value <= 1 ? 0 : value - 1));
    }, 1000);

    const setSiblingsInert = (inert: boolean) => {
      const host = rootRef.current?.parentElement;
      if (!host) return;
      Array.from(host.children).forEach((element) => {
        if (element !== rootRef.current) (element as HTMLElement).inert = inert;
      });
    };
    setSiblingsInert(true);
    const inertTimer = window.setInterval(() => setSiblingsInert(true), 300);

    const blockKeys = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Esc") {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key !== "Tab") return;
      const root = rootRef.current;
      if (!root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])')
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", blockKeys, true);

    const node = rootRef.current;
    const parent = node?.parentElement ?? null;
    const observer = new MutationObserver(() => {
      const current = rootRef.current;
      if (!current || document.body.contains(current)) return;
      const host = parent?.isConnected ? parent : document.body;
      host.appendChild(current);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });

    rootRef.current?.focus();

    return () => {
      window.clearTimeout(timer);
      window.clearInterval(tick);
      window.clearInterval(inertTimer);
      document.removeEventListener("keydown", blockKeys, true);
      setSiblingsInert(false);
      observer.disconnect();
      document.body.style.overflow = previousOverflow;
    };
  }, [open, seconds]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={rootRef}
          id="intro-gate"
          role="dialog"
          aria-modal="true"
          aria-labelledby="intro-gate-title"
          tabIndex={-1}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="fixed inset-0 z-[100] overflow-y-auto overscroll-contain bg-black/45 p-3 backdrop-blur-sm sm:p-6"
        >
          <div className="mx-auto flex min-h-full w-full max-w-[440px] items-center justify-center">
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="w-full rounded-[20px] border-border/70 bg-card/72 p-5 text-ink shadow-[0_24px_80px_-24px_rgba(0,0,0,0.5)] backdrop-blur-2xl backdrop-saturate-150 supports-[backdrop-filter]:bg-card/62 sm:p-6"
            >
              <div className="flex items-center gap-2">
                <AuthorAvatar src="owner.png" name="M" className="size-6 rounded-md border" />
                <h2 id="intro-gate-title" className="text-[17px] font-semibold tracking-[-0.01em]">
                  使用公告
                </h2>
              </div>

              <a
                href="group-qr.png"
                target="_blank"
                rel="noreferrer"
                className="mt-4 block rounded-xl border bg-white p-2 transition-colors hover:border-ink/20"
                title="点击查看大图"
              >
                <img
                  src="group-qr.png"
                  alt="AI 兴趣小组 微信交流群二维码"
                  className="mx-auto block h-auto w-auto max-h-[26dvh] rounded-lg"
                  loading="eager"
                />
              </a>
              <p className="mt-1.5 text-center text-xs text-ink-3">微信扫码加入交流群 · 点图看大图</p>

              <div className="mt-4 space-y-4">
                <section className="space-y-2">
                  <p className="text-sm font-medium">1 · 复制指令直接安装</p>
                  <div className="flex items-start gap-2">
                    <code className="scrollbar-none min-w-0 flex-1 overflow-x-auto rounded-lg border bg-code px-2.5 py-2 font-mono text-[11.5px] leading-relaxed whitespace-nowrap text-ink-2">
                      {install}
                    </code>
                    <Button
                      size="icon"
                      variant="secondary"
                      className="size-8 shrink-0"
                      aria-label="复制安装命令"
                      disabled={!hasSample}
                      onClick={() => copyWithToast(install, "安装命令已复制")}
                    >
                      <Copy className="size-3.5" />
                    </Button>
                    {canOpenInMagpie ? (
                      <Button
                        size="icon"
                        className="size-8 shrink-0"
                        aria-label="在 magpie 中安装"
                        disabled={!hasSample}
                        title="在 magpie 中打开，按 Install"
                        onClick={installNow}
                      >
                        <AppWindow className="size-3.5" />
                      </Button>
                    ) : null}
                  </div>
                  <p className="text-xs text-ink-3">
                    {canOpenInMagpie
                      ? "右侧按钮会在 magpie 里打开插件页，按 Install 完成。"
                      : "手机/平板没有本机 magpie：复制命令，在装了 magpie 的终端里执行。"}
                  </p>
                </section>

                <section className="space-y-2">
                  <p className="text-sm font-medium">2 · 遇到问题，直接把这段发给你的 AI</p>
                  <div className="relative">
                    <pre className="max-h-[34dvh] overflow-auto rounded-lg border bg-bg-2 p-3 pr-12 font-mono text-[11.5px] leading-relaxed break-words whitespace-pre-wrap">
                      {prompt}
                    </pre>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon"
                          variant="secondary"
                          className="absolute right-2 top-2 size-7"
                          aria-label="复制这段描述"
                          disabled={!hasSample}
                          onClick={() => copyWithToast(prompt, "问题描述已复制")}
                        >
                          <Copy className="size-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>复制这段</TooltipContent>
                    </Tooltip>
                  </div>
                </section>
              </div>

              <div className="mt-5">
                <Button
                  className="group relative h-11 w-full overflow-hidden text-[15px]"
                  variant={ready ? "default" : "secondary"}
                  disabled={!ready || !hasSample}
                  onClick={enter}
                >
                  {!ready && (
                    <motion.span
                      aria-hidden
                      className="absolute inset-y-0 left-0 bg-tint/20"
                      initial={{ width: "0%" }}
                      animate={{ width: "100%" }}
                      transition={{ duration: reduceMotion ? 0 : Math.max(seconds, 0.1), ease: "linear" }}
                    />
                  )}
                  <span className="relative inline-flex items-center gap-2">
                    {!hasSample ? (
                      "正在载入插件列表…"
                    ) : ready ? (
                      <>
                        进入插件列表
                        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                      </>
                    ) : (
                      "马上就好…"
                    )}
                  </span>
                  <span className="sr-only" aria-live="polite">
                    {hasSample && !ready ? `还有 ${left} 秒` : ""}
                  </span>
                </Button>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
