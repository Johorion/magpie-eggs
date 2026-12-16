import { copyWithToast } from "./clipboard";
import type { Plugin } from "./data";

/**
 * magpie 的深链只接受两种名字：npm 包名，或 github:owner/repo。
 * build.mjs 只在 npm 版本 ≥ 仓库版本时才写 npmVersion：这时用 npm 包名，magpie 从 npm
 * 元数据里读 magpie.icon，弹窗有图标、装的也是最新的 npm 版。
 * npm 落后 / 未发布时，GitHub 仓库用 github:owner/repo（装仓库最新代码；图标要仓库带
 * magpie-plugin topic 被 magpie 目录收录后才显示），否则直接复制安装命令。
 */
export function magpieLinkName(plugin: Plugin | undefined): string {
  if (!plugin) return "";
  if (plugin.npmVersion && plugin.npmName) return plugin.npmName;
  if (plugin.provider === "github" && plugin.owner && plugin.repo) {
    return `github:${plugin.owner}/${plugin.repo}`;
  }
  return "";
}

/**
 * 点「安装」时优先调起本机 magpie，打开该插件的详情弹窗，由用户点 Install。
 *
 * 深链之后 1.2 秒如果页面还在前台（说明 magpie 没接管），把安装命令复制到剪贴板兜底。
 */
export function installOrCopy(plugin: Plugin | undefined, canOpenInMagpie: boolean) {
  if (!plugin) return;
  const name = magpieLinkName(plugin);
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
