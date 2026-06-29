$Source = "D:\Bridge\Game-Bridge\Reference data\Paper_Methodology_Section_Strong.md"
$Builder = "E:\G-Model\scripts\build_methodology_pdf.py"

if (-not (Test-Path $Source)) {
    Write-Error "Source markdown not found: $Source"
    exit 1
}

if (-not (Test-Path $Builder)) {
    Write-Error "Builder script not found: $Builder"
    exit 1
}

Write-Host "Watching methodology source for changes..."
Write-Host "Source: $Source"
Write-Host "Press Ctrl + C to stop."

$lastWrite = (Get-Item $Source).LastWriteTimeUtc
python $Builder

while ($true) {
    Start-Sleep -Milliseconds 800
    $current = (Get-Item $Source).LastWriteTimeUtc
    if ($current -ne $lastWrite) {
        $lastWrite = $current
        Write-Host ""
        Write-Host "Change detected at $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss'). Rebuilding PDF..."
        python $Builder
    }
}
