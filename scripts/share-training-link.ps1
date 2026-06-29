# Prints LAN share URLs for the construction training site.
# Run from project root while `npm run dev:share` is active.
$ErrorActionPreference = "Stop"
$port = 8080

$ips = @(
  Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
      $_.IPAddress -notlike "127.*" -and
      $_.IPAddress -notlike "169.254.*" -and
      $_.PrefixOrigin -ne "WellKnown"
    } |
    Select-Object -ExpandProperty IPAddress -Unique
)

Write-Host ""
Write-Host "=== G-Model training links (same Wi‑Fi / LAN) ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "1. Start server (keep this running):" -ForegroundColor Yellow
Write-Host "   npm run dev:share"
Write-Host ""
Write-Host "2. Send ONE of these links to students (replace with your IP if needed):"
Write-Host ""

if (-not $ips -or $ips.Count -eq 0) {
  Write-Host "   Could not detect LAN IP. Try: ipconfig  ->  use IPv4 Address"
} else {
  foreach ($ip in $ips) {
    Write-Host "   Full training (Advanced + rooms + hazards + score):" -ForegroundColor Green
    Write-Host "   http://${ip}:${port}/construction.html"
    Write-Host ""
    Write-Host "   With exterior PPE web-link content:"
    Write-Host "   http://${ip}:${port}/construction.html?trainingSite=web-link"
    Write-Host ""
  }
}

Write-Host "Student questionnaire (Google Form -> your Excel/Sheet):" -ForegroundColor Green
Write-Host "   https://docs.google.com/forms/d/1EijZ8b7L_bgk-9AOOESiEKOKo1sUq5Wp9yaVwNOQTOU/viewform"
Write-Host ""
Write-Host "Notes:"
Write-Host "  - Students need Chrome or Edge on laptop (no install)."
Write-Host "  - Your laptop and firewall must allow port $port on the network."
Write-Host "  - For students OUTSIDE your Wi‑Fi, use Netlify/Vercel or ngrok (see README)."
Write-Host ""
