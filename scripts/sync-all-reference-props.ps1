# Copies referenced prop folders into E:\G-Model\public\props for browser-relative URLs (/props/...).
# Does NOT modify room_rebuild — read-only source. Adjust $sources paths if your drives differ.

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path $PSScriptRoot -Parent
$destRoot = Join-Path $repoRoot "public\props"

$sources = @(
  @{ Src = "E:\game\bunch-of-electric-wires"; DestName = "bunch-of-electric-wires" },
  @{ Src = "E:\game\scaffold"; DestName = "scaffold" },
  @{ Src = "E:\game\carpenters-workbench-2000x820x645"; DestName = "carpenters-workbench-2000x820x645" },
  @{ Src = "E:\game\oil-spill"; DestName = "oil-spill" },
  @{ Src = "E:\game\tools-pack"; DestName = "tools-pack" },
  @{ Src = "E:\game\screwdriver-highpoly"; DestName = "screwdriver-highpoly" },
  @{ Src = "E:\G-Model\extra props"; DestName = "extra-props" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\construction-rubble-2-scaniverse-lidar"; DestName = "construction-rubble-2-scaniverse-lidar" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\coiled-rope"; DestName = "coiled-rope" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\bunch_electric_wires"; DestName = "bunch_electric_wires" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\bedroom_workbench"; DestName = "bedroom_workbench" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\worker_orange"; DestName = "worker_orange" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\tools_pack"; DestName = "tools_pack" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\screwdriver-with-plug-detailed-draft-xyz"; DestName = "screwdriver-with-plug-detailed-draft-xyz" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\screwdriver_highpoly"; DestName = "screwdriver_highpoly" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\paint_bucket_red"; DestName = "paint_bucket_red" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\metal_scaffolding"; DestName = "metal_scaffolding" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\ladder-metal-4-mb"; DestName = "ladder-metal-4-mb" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\hand-saw-larryboy-and-the-bad-apple"; DestName = "hand-saw-larryboy-and-the-bad-apple" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\electric-box"; DestName = "electric-box" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\electrical-enclosure-box"; DestName = "electrical-enclosure-box" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\damaged-wall"; DestName = "damaged-wall" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\curved-modern-wc-toilet"; DestName = "curved-modern-wc-toilet" }
)

New-Item -ItemType Directory -Force -Path $destRoot | Out-Null

foreach ($entry in $sources) {
  $src = $entry.Src
  $name = $entry.DestName
  if (-not (Test-Path -LiteralPath $src)) {
    Write-Warning "Skip missing: $src"
    continue
  }
  $dst = Join-Path $destRoot $name
  Write-Host "robocopy `"$src`" `"$dst`" /E /XO /NFL /NDL /NJH /NJS /NP"
  robocopy $src $dst /E /XO /NFL /NDL /NJH /NJS /NP | Out-Null
}

# Loose files at props root (catalog expects these names)
$loose = @(
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\wires.fbx"; Dest = "wires.fbx" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\oil_spill.obj"; Dest = "oil_spill.obj" },
  @{ Src = "E:\game\construction_safety_game\web\public\room_rebuild\props\metal_ladder.fbx"; Dest = "metal_ladder.fbx" }
)

foreach ($f in $loose) {
  if (-not (Test-Path -LiteralPath $f.Src)) {
    Write-Warning "Skip missing file: $($f.Src)"
    continue
  }
  Copy-Item -LiteralPath $f.Src -Destination (Join-Path $destRoot $f.Dest) -Force
}

Write-Host "Done. Props root: $destRoot"
