# Build and deploy G-Model training site to Netlify.
# First time: npx netlify-cli login
#           npx netlify-cli init   (link to new or existing site)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path | Split-Path -Parent
Set-Location $root

Write-Host "Building for Netlify..." -ForegroundColor Cyan
npm run build:netlify
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "Deploying to Netlify (draft)..." -ForegroundColor Cyan
npx --yes netlify-cli deploy --dir=dist --message="G-Model training site"

Write-Host ""
Write-Host "If draft looks good, run:" -ForegroundColor Yellow
Write-Host "  npx netlify-cli deploy --dir=dist --prod"
Write-Host ""
Write-Host "Share link:" -ForegroundColor Green
Write-Host "  https://YOUR-SITE.netlify.app/construction.html"
Write-Host "  (or https://YOUR-SITE.netlify.app/ — redirects to training)"
