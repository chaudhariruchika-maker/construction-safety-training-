param(
  [string]$ReferencePropsRoot = "E:\game\construction_safety_game\web\public\room_rebuild\props",
  [string]$Target = "$PSScriptRoot\..\public\props"
)
$ReferencePropsRoot = [System.IO.Path]::GetFullPath($ReferencePropsRoot)
$Target = [System.IO.Path]::GetFullPath($Target)
Write-Host "Sync props reference -> G-Model"
Write-Host "  FROM $ReferencePropsRoot"
Write-Host "  TO   $Target"
New-Item -ItemType Directory -Force -Path $Target | Out-Null
robocopy $ReferencePropsRoot $Target /E /XO /R:2 /W:2
