import { copyWithToast } from "./clipboard";
import type { Plugin } from "./data";

/**
 * 点「安装」时优先调起本机 magpie。
 *
 * magpie 的深链只认 npm 包名（二进制里的原话：
 * "magpie://plugin links name a package: magpie://plugin?name=<npm package>"），
 * 传 github:owner/repo 会被当成无效链接丢掉。所以这里始终用 npm 包名。
 *
 * 深链之后 1.2 秒如果页面还在前台（说明 magpie 没接管），把安装命令复制到剪贴板兜底。
 */
export function installOrCopy(plugin: Plugin | undefined, canOpenInMagpie: boolean) {
  if (!plugin) return;

  // 深链只认包名：npmName 优先，没有就用仓库名（很多插件包名就是仓库名）。
  // 没发布到 npm 时 magpie 会提示找不到包，比静默复制更明确。

  // 不用 canOpenInMagpie 当闸门：它来自页面探测 http://127.0.0.1:3425/，
  // 而 magpie 网关对带 Origin 头的请求一律 403（只放行 Origin: http://localhost），
  // 浏览器从 https 页面探测必然失败 —— 结果是「明明装了 magpie，按钮却只复制命令」。
  // 现在有 npm 包就直接试深链，1.2 秒后页面还在前台才复制兜底。
  // canOpenInMagpie 只影响文案，不再阻断跳转。
  const name = plugin.npmName ?? plugin.repo;
  if (!name) {
    void copyWithToast(plugin.install, "安装命令已复制，粘到终端回车即可");
    return;
  }
  window.location.href = `magpie://plugin?name=${encodeURIComponent(name)}`;
  window.setTimeout(() => {
    if (document.visibilityState === "visible" && document.hasFocus()) {
      void copyWithToast(
        plugin.install,
        canOpenInMagpie ? "没检测到 magpie 接管，安装命令已复制" : "安装命令已复制，粘到终端即可",
      );
    }
  }, 1200);
}
