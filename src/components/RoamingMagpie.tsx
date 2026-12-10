import { useEffect, useRef } from "react";
import { initMagpieBird } from "@/lib/bird";

/**
 * 卡片区漫游的喜鹊：1~2 只，在卡片上随机跳，跳到最下面就越飞越远、淡出消失，
 * 过一会儿再从顶上重新出现。行为对齐 magpie 桌面端那只吉祥物。
 *
 * 实现要点：
 * - 覆盖层 absolute 铺在卡片网格上（坐标系是网格本地坐标），滚动时鸟跟着卡片走
 * - 活动范围 = 网格矩形 ∩ 当前视口，滚出视口就歇着
 * - 只用 WAAPI 的 transform/opacity，走合成层，不触发重排
 * - prefers-reduced-motion 下整只不出现
 */

type Pos = { x: number; y: number };
type Band = { left: number; top: number; right: number; bottom: number };

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const BIRD = 22;
const HEADER = 76; // 顶部固定导航高度，鸟不飞到它后面

function gridBand(): Band | null {
  const el = document.querySelector<HTMLElement>("[data-roam-area]");
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 160 || r.height < 120) return null;

  // 顶部让开导航和吸顶筛选条：鸟跑到它们后面会像"消失了"。
  // +34 是给跳跃抛物线的最高点留余量（arc 最大 30px）
  let vTop = HEADER;
  const bar = document.querySelector<HTMLElement>("[data-scrolled]");
  if (bar) {
    const br = bar.getBoundingClientRect();
    if (br.bottom > vTop && br.top < window.innerHeight) vTop = br.bottom + 34;
  }

  // 转成网格本地坐标。
  // 终点用**整块网格的高度**，不是视口底 —— 这样三只喜鹊会一路往下跳到列表最底下才飞走，
  // 用户往下滚也是跟着它们往下跳，而不是"滚一下就重来"。
  const top = Math.max(vTop - r.top, 0);
  const bottom = r.height;
  if (bottom - top < 120) return null;
  return { left: 0, top, right: r.width, bottom };
}

async function play(el: HTMLElement, frames: Keyframe[], opts: KeyframeAnimationOptions) {
  const anim = el.animate(frames, opts);
  try {
    await anim.finished;
  } catch {
    /* cancelled on unmount */
  }
  // 显式 cancel：否则每条动画都挂在元素的 animation 列表里，跑一晚上会攒出上千条
  anim.cancel();
}

function hop(el: HTMLElement, from: Pos, to: Pos, dur: number) {
  const dx = to.x - from.x;
  const arc = Math.min(30, 12 + Math.abs(dx) * 0.16);
  const midX = (from.x + to.x) / 2;
  const midY = Math.min(from.y, to.y) - arc;
  const tilt = dx >= 0 ? 1 : -1;
  return play(
    el,
    [
      { transform: `translate(${from.x}px, ${from.y}px) rotate(${-tilt * 3}deg) scaleY(.96)` },
      { offset: 0.5, transform: `translate(${midX}px, ${midY}px) rotate(0deg) scaleY(1.04)` },
      { transform: `translate(${to.x}px, ${to.y}px) rotate(${tilt * 3}deg) scaleY(.96)` },
    ],
    { duration: dur, easing: "cubic-bezier(.34,.8,.5,1)" },
  );
}

function flyAway(el: HTMLElement, from: Pos) {
  const dir = Math.random() < 0.5 ? -1 : 1;
  return play(
    el,
    [
      { transform: `translate(${from.x}px, ${from.y}px) rotate(0deg) scale(1)`, opacity: 1 },
      {
        offset: 0.22,
        transform: `translate(${from.x}px, ${from.y - 46}px) rotate(${-dir * 12}deg) scale(1.03)`,
        opacity: 1,
      },
      {
        transform: `translate(${from.x + dir * 280}px, ${from.y - 240}px) rotate(${dir * 14}deg) scale(.62)`,
        opacity: 0,
      },
    ],
    { duration: 1250, easing: "cubic-bezier(.42,.5,.62,1)" },
  );
}

export function RoamingMagpie({ count }: { count?: number }) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const total = count ?? 3;
    let alive = true;
    const timers = new Set<number>();

    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(() => {
          timers.delete(id);
          resolve();
        }, ms);
        timers.add(id);
      });

    // 扇翅膀：给 bird.ts 换出来的 svg 加 .flap
    const flap = (bird: HTMLElement, ms: number) => {
      const target = bird.querySelector<SVGElement>("svg.mb");
      if (!target) return;
      target.classList.add("flap");
      const id = window.setTimeout(() => {
        timers.delete(id);
        target.classList.remove("flap");
      }, ms);
      timers.add(id);
    };

    const birds = Array.from({ length: total }, () => {
      const el = document.createElement("span");
      el.setAttribute("aria-hidden", "true");
      el.style.cssText = `position:absolute;left:0;top:0;width:${BIRD}px;height:${BIRD}px;opacity:0;will-change:transform;pointer-events:none`;
      el.innerHTML = `<img src="${new URL("img/magpie.svg", document.baseURI).href}" alt="" width="${BIRD}" height="${BIRD}" class="size-full dark:invert" />`;
      host.append(el);
      initMagpieBird(el);
      return el;
    });

    async function roam(el: HTMLElement, delay: number, lane: number) {
      await wait(delay);
      while (alive) {
        const band = gridBand();
        if (!band) {
          el.style.opacity = "0";
          await wait(700);
          continue;
        }
        // 三条车道（左 / 中 / 右），三只鸟各走各的，不会叠在一起
        const laneW = (band.right - BIRD - 16) / 3;
        const startX = clamp(lane * laneW + rand(10, Math.max(12, laneW - 10)), 12, band.right - BIRD - 8);
        let pos: Pos = { x: startX, y: band.top + 4 };
        el.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
        el.style.opacity = "0";
        await wait(rand(220, 1100) + lane * 400);
        if (!alive) return;
        el.style.opacity = "1";

        let guard = 0;
        while (alive && guard++ < 400) {
          const b = gridBand();
          if (!b) break;
          // 一路往下：只有真的到了列表底部才停（不再因为滚动就重来）
          const nextY = pos.y + rand(70, 150);
          if (nextY > b.bottom - BIRD) break;
          const next: Pos = {
            x: clamp(pos.x + rand(-52, 52), 14, b.right - BIRD - 8),
            y: nextY,
          };
          flap(el, Math.round(rand(360, 480)));
          await hop(el, pos, next, rand(300, 430));
          pos = next;
          el.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
          await wait(rand(90, 320));
        }
        if (!alive) return;

        flap(el, 1300);
        await flyAway(el, pos);
        el.style.opacity = "0";
        await wait(rand(1800, 6000));
      }
    }

    birds.forEach((el, i) => {
      void roam(el, i === 0 ? rand(400, 1400) : rand(1200, 3200), i);
    });

    return () => {
      alive = false;
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      birds.forEach((el) => el.remove());
    };
  }, [count]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[5]"
    />
  );
}
