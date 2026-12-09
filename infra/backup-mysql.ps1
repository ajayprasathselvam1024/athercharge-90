param(
  [string]$BackupDir = ".\backups"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$outFile = Join-Path $BackupDir "athercharge90_$timestamp.sql"

docker compose exec -T mysql sh -c 'exec mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' > $outFile
Compress-Archive -Path $outFile -DestinationPath "$outFile.zip" -Force
Remove-Item $outFile -Force

Write-Host "Saved MySQL backup: $outFile.zip"
