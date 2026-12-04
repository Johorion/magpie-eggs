import { ArrowLeft, ArrowUpRight, ChevronRight, Download, ShieldAlert } from "lucide-react";
import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import type { Plugin } from "@/lib/data";
import { cn } from "@/lib/utils";

const MAX_TEXT = "mx-auto w-full max-w-[760px] px-5 sm:px-6";

const RISKS = [
  ["额度风险", "今天免费畅用，明天可能限额或者后期收费，也会过期。"],
  ["稳定性风险", "今天正常调用，明天可能直接停服，停止免费发鸡蛋。"],
  ["隐私风险", "来源不明的鸡蛋，可能记录或泄露数据，也可能拿来训练模型。"],
  ["依赖风险", "免费用得越顺手，突然失效时迁移成本越高。"],
  ["反代风险", "中转站和反代容易被封号、账户冻结。"]
];

const STEPS = [
  ["下载 magpie", "装好喜鹊客户端。它是管理 AI 软件和各种中转站订阅的统一入口。"],
  ["装厂商插件", "打开软件，进「插件」里的发现页，安装你要用的模型厂商插件。"],
  ["添加供应商账号", "在供应商下面点「添加供应商」，找到对应项，登录或填入账号。"],
  ["接入 agent", "按提示一步步接上。如果接上后没有思考程度调节，需要自行去模型里调（以 deepseek harness 为例）。"]
];

interface GuideProps {
  onBack: () => void;
  onOpenPlugin: (plugin: Plugin) => void;
  plugins: Plugin[];
}

function Section({ title, eyebrow, children }: { title: string; eyebrow?: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <div className="mb-2 px-1">
        {eyebrow && <p className="text-[11.5px] tracking-[0.06em] text-ink-3 uppercase">{eyebrow}</p>}
        <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-ink">{title}</h2>
      </div>
      {children}
    </section>
  );
}

export function Guide({ onBack, onOpenPlugin, plugins }: GuideProps) {
  const reduceMotion = useReducedMotion();
  const enter: HTMLMotionProps<"div"> = reduceMotion
    ? {}
    : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.26, ease: "easeOut" } };

  const highlighted = plugins.filter((p) => !p.paused).slice(0, 6);

  return (
    <motion.div {...enter} className="pb-24">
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
          <span className="ml-1 min-w-0 flex-1 truncate text-[15px] font-medium text-ink-3">使用指南</span>
        </div>
      </div>

      <div className={cn(MAX_TEXT, "pt-7")}>
        <h1 className="text-[30px] leading-[1.18] font-semibold tracking-[-0.022em] text-ink sm:text-[34px]">
          一代人有一代人的鸡蛋
        </h1>
        <p className="mt-3 text-[16.5px] leading-[1.6] text-ink-2">
          上一代人排队领免费鸡蛋，这一代人排队领免费积分。一枚鸡蛋省的是几块钱，一个免费积分省下的可能是几十、几百的开发与试错成本。
        </p>
        <p className="mt-2 text-[16.5px] leading-[1.6] text-ink-2">
          但天下没有永远免费的午餐 —— 鸡蛋有保质期，免费 API 也有它的风险。
        </p>

        <Section title="先说风险" eyebrow="看完再决定">
          <div className="divide-y divide-border/70 overflow-hidden rounded-[14px] border border-border/70 bg-card">
            {RISKS.map(([label, text]) => (
              <div key={label} className="flex gap-3 px-4 py-3">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-ink-3" />
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-ink">{label}</p>
                  <p className="mt-0.5 text-[13.5px] leading-relaxed text-ink-2">{text}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 px-1 text-[12.5px] leading-relaxed text-ink-3">
            能承担这些风险，再往下看。介意隐私的不要用。
          </p>
        </Section>

        <Section title="四步装好" eyebrow="magpie 是反代工具">
          <ol className="divide-y divide-border/70 overflow-hidden rounded-[14px] border border-border/70 bg-card">
            {STEPS.map(([title, text], index) => (
              <li key={title} className="flex gap-3 px-4 py-3.5">
                <span className="mt-0.5 grid size-[22px] shrink-0 place-items-center rounded-full bg-ink text-[12px] font-semibold text-background">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-[14.5px] font-medium text-ink">{title}</p>
                  <p className="mt-0.5 text-[13.5px] leading-relaxed text-ink-2">{text}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href="https://github.com/yetone/magpie-releases"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-ink px-4 text-[14px] font-medium text-background transition-opacity hover:opacity-88 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
            >
              <Download className="size-4" />
              下载 magpie
            </a>
            <a
              href="https://usemagpie.ai"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-border bg-card px-4 text-[14px] text-ink transition-colors hover:border-ink/25 hover:bg-bg-2"
            >
              访问官网
              <ArrowUpRight className="size-3.5 text-ink-3" />
            </a>
          </div>
        </Section>

        <Section title="防失联" eyebrow="有新鸡蛋会在群里通知，不强求">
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
              className="size-[110px] shrink-0 rounded-lg border border-border/70 bg-white object-contain p-1"
            />
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold text-ink">扫码加入交流群</span>
              <span className="mt-1 block text-[13px] leading-relaxed text-ink-3">
                微信群「AI 兴趣小组」。哪个鸡蛋失效了、装不上、登录不了，进群直接问。
              </span>
              <span className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-ink-3">
                点图看大图
                <ChevronRight className="size-3" />
              </span>
            </span>
          </a>
        </Section>

        {highlighted.length > 0 && (
          <Section title="先挑几个" eyebrow="可用中的前几个">
            <div className="divide-y divide-border/70 overflow-hidden rounded-[14px] border border-border/70 bg-card">
              {highlighted.map((item) => (
                <button
                  key={`${item.owner}/${item.repo}`}
                  type="button"
                  onClick={() => onOpenPlugin(item)}
                  className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left transition-colors hover:bg-bg-2 focus-visible:bg-bg-2 focus-visible:outline-none"
                >
                  {item.icon ? (
                    <img
                      src={new URL(item.icon, document.baseURI).href}
                      alt=""
                      loading="lazy"
                      className="size-8 shrink-0 rounded-lg border border-border/70 object-cover"
                    />
                  ) : (
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border/70 bg-bg-2 text-[11px] font-semibold text-ink-2">
                      {(item.displayName || item.repo).slice(0, 1)}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] text-ink">{item.displayName || item.repo}</span>
                    <span className="mt-0.5 block truncate text-[12px] text-ink-3">{item.summary || item.description}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-ink-3" />
                </button>
              ))}
            </div>
          </Section>
        )}

        <p className="mt-8 px-1 text-[12px] leading-relaxed text-ink-3">
          本文内容整理自公开渠道，以各服务官方页面为准。插件由各自作者维护。
        </p>
      </div>
    </motion.div>
  );
}
