# ============================================================
# 一键把 magpie-eggs 部署到 GitHub Pages（走 GitHub Actions）
# 用法：
#   .\deploy.ps1                       # 默认仓库名 magpie-eggs、public
#   .\deploy.ps1 -Repo my-hub          # 自定义仓库名
#   .\deploy.ps1 -Repo my-hub -Private # 私有仓库（注意：私有仓库 Pages 需 Pro 才免费）
# 前置：只需在浏览器里完成一次 GitHub 登录授权。
# ============================================================
param(
  [string]$Repo = "magpie-eggs",
  [switch]$Private
)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

# ---- 定位 git / gh（winget 装好的默认路径优先）----
$git = "C:\Program Files\Git\cmd\git.exe"
if (-not (Test-Path $git)) { $git = (Get-Command git).Source }
$gh  = "C:\Program Files\GitHub CLI\gh.exe"
if (-not (Test-Path $gh))  { $gh  = (Get-Command gh).Source }

# ---- 1) 登录检查（没登录就拉起浏览器授权，含 workflow 权限）----
& $gh auth status 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Host ">> 未登录 GitHub，开始浏览器授权（勾选 repo / workflow 权限）..." -ForegroundColor Yellow
  & $gh auth login --hostname github.com --git-protocol https --web -s "repo,workflow,read:org"
  if ($LASTEXITCODE -ne 0) { throw "GitHub 登录失败" }
}

$owner = (& $gh api user --jq .login).Trim()
Write-Host ">> 当前账号: $owner" -ForegroundColor Cyan

# ---- 2) 创建仓库并把本地 main 推上去 ----
$vis = if ($Private) { "private" } else { "public" }
& $gh repo create $Repo --$vis --source . --remote origin --push
if ($LASTEXITCODE -ne 0) { throw "建仓或推送失败（可能仓库已存在，或 token 缺 workflow 权限）" }
Write-Host ">> 已创建并推送 https://github.com/$owner/$Repo" -ForegroundColor Cyan

# ---- 3) 开启 Pages，来源设为 GitHub Actions（已存在则改为 workflow）----
& $gh api -X POST "repos/$owner/$Repo/pages" -f build_type=workflow 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  & $gh api -X PUT "repos/$owner/$Repo/pages" -f build_type=workflow 2>$null | Out-Null
}
Write-Host ">> Pages 已设为 GitHub Actions 来源" -ForegroundColor Cyan

# ---- 4) 给 refresh.yml 定时提交快照开写权限 ----
& $gh api -X PUT "repos/$owner/$Repo/actions/permissions/workflow" -f default_workflow_permissions=write 2>$null | Out-Null
Write-Host ">> Actions 默认权限已设为 Read and write（定时刷新才能提交快照）" -ForegroundColor Cyan

# ---- 5) 触发一次部署 ----
& $gh workflow run pages.yml
Start-Sleep -Seconds 3
Write-Host ""
Write-Host "===================================================" -ForegroundColor Green
Write-Host " 已触发部署。进度查看：" -ForegroundColor Green
Write-Host "   $gh run list --repo $owner/$Repo --workflow pages.yml"
Write-Host " 上线地址（约 1~2 分钟生效）：" -ForegroundColor Green
Write-Host "   https://$owner.github.io/$Repo/" -ForegroundColor Green
Write-Host "===================================================" -ForegroundColor Green
