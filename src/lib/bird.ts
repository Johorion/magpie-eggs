const NS = "http://www.w3.org/2000/svg";
const WING = "M29.8 18.3L26 19L22 21L17 23.5L14.6 24.7L10.6 26.4L6 29V32L9 31.5L12.5 32L16.4 31.8L19 31.4L24 28.8L28.5 24L30.6 21.4Z";
const EASE = "cubic-bezier(.3, 0, .3, 1)";
const STYLE_ID = "magpie-bird-style";
const DEFS_ID = "magpie-bird-defs";

// 每个根节点只初始化一次（首页那只 + 卡片区漫游的一两只，各自独立）
const inited = new WeakSet<ParentNode>();
// 全局自增，避免多次调用给 <defs> 里塞重复的 mb-0/mb-1 id
let pathSeq = 0;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
svg.mb { overflow: visible; }
.mb .parts, .mb.wag .whole, .mb.flap .whole { display: none; }
.mb.wag .parts, .mb.flap .parts { display: inline; }
.mb .tail { transform-box: view-box; transform-origin: 14px 22px; }
.mb .wing { transform-box: view-box; transform-origin: 30px 19.8px; }
.mb .mb-b { transform-box: view-box; transform-origin: 26px 38px; }
.mb.wag .tail { animation: mb-tail .9s ${EASE}; }
.mb.wag .wing { animation: mb-wing .9s ${EASE}; }
.mb.wag .mb-b { animation: mb-bob .9s ${EASE}; }
.mb.flap .wing { animation: mb-flap .34s ease-in-out infinite; }
.mb.flap .tail { animation: mb-tail-flap .68s ease-in-out infinite; }
@keyframes mb-flap { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(26deg); } }
@keyframes mb-tail-flap { 0%, 100% { transform: rotate(3deg); } 50% { transform: rotate(-6deg); } }
@keyframes mb-wing { 0%, 100% { transform: none; } 12% { transform: rotate(10deg); } 26% { transform: rotate(-3deg); } 40% { transform: rotate(8deg); } 56% { transform: rotate(-2deg); } 72% { transform: rotate(3deg); } }
@keyframes mb-tail { 0%, 100% { transform: none; } 18% { transform: rotate(16deg); } 36% { transform: rotate(-7deg); } 54% { transform: rotate(9deg); } 72% { transform: rotate(-3deg); } 86% { transform: rotate(2deg); } }
@keyframes mb-bob { 0%, 100% { transform: none; } 18% { transform: rotate(-4deg); } 40% { transform: rotate(2deg); } 62% { transform: rotate(-1deg); } }`;
  document.head.append(style);
}

function ensureDefs() {
  if (document.getElementById(DEFS_ID)) return document.getElementById(DEFS_ID) as unknown as SVGDefsElement;
  const defs = document.createElementNS(NS, "svg");
  defs.id = DEFS_ID;
  defs.setAttribute("aria-hidden", "true");
  defs.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  defs.innerHTML = `<defs><clipPath id="mb-body"><path clip-rule="evenodd" d="M16 0H44V44H0V26.4H10.6L13 24.2L16 19Z ${WING}"/></clipPath><clipPath id="mb-tail"><path d="M0 0H17L17.2 19.6L14 25L10.6 26.4H0Z"/></clipPath><clipPath id="mb-wing"><path d="${WING}"/></clipPath></defs>`;
  document.body.append(defs);
  return defs as unknown as SVGDefsElement;
}

export function initMagpieBird(root: ParentNode = document) {
  if (inited.has(root)) return;
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const images = [...root.querySelectorAll<HTMLImageElement>('img[src$="/img/magpie.svg"]')];
  if (!images.length) return;
  inited.add(root);
  ensureStyle();
  const defs = ensureDefs();
  const drawings = new Map<string, Promise<string>>();

  const drawing = (src: string) => {
    let pending = drawings.get(src);
    if (!pending) {
      pending = fetch(src)
        .then((response) => (response.ok ? response.text() : Promise.reject()))
        .then((text) => {
          const path = new DOMParser().parseFromString(text, "image/svg+xml").querySelector("path");
          const value = path?.getAttribute("d");
          if (!value) throw new Error("no path");
          const id = `mb-p${++pathSeq}`;
          const element = document.createElementNS(NS, "path");
          element.id = id;
          element.setAttribute("fill-rule", path?.getAttribute("fill-rule") || "evenodd");
          element.setAttribute("d", value);
          (defs.firstChild as Element | null)?.append(element);
          return id;
        });
      drawings.set(src, pending);
    }
    return pending;
  };

  for (const image of images) {
    const src = image.getAttribute("src");
    if (!src) continue;
    drawing(src).then((id) => {
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", "0 0 44 44");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("class", `${image.className} mb`.trim());
      const use = (clip?: string) => `<use href="#${id}"${clip ? ` clip-path="url(#mb-${clip})"` : ""}/>`;
      svg.innerHTML = `<g class="mb-b"><g class="whole">${use()}</g><g class="parts">${use("body")}<g class="tail">${use("tail")}</g><g class="wing">${use("wing")}</g></g></g>`;
      image.replaceWith(svg);
      let timer: number | undefined;
      const wag = () => {
        if (svg.classList.contains("wag")) return;
        svg.classList.add("wag");
        window.clearTimeout(timer);
        timer = window.setTimeout(() => svg.classList.remove("wag"), 950);
      };
      svg.addEventListener("mouseenter", wag);
    }, () => {});
  }
}
