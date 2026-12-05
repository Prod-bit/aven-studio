$ErrorActionPreference = 'Stop'
$destination = Join-Path $PSScriptRoot '..\vendor\llama'
if (Test-Path (Join-Path $destination 'llama-server.exe')) { exit 0 }
$temp = Join-Path ([System.IO.Path]::GetTempPath()) ([System.Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $temp | Out-Null
try {
  $zip = Join-Path $temp 'llama.zip'
  Invoke-WebRequest 'https://github.com/ggml-org/llama.cpp/releases/download/b12774/llama-b12774-bin-win-cpu-x64.zip' -OutFile $zip
  $expected = '44b70b20f3374eec3d16a002beceefef33cc3565678caeb3eea5f6cacba61836'
  $stream = [System.IO.File]::OpenRead($zip)
  try { $hash = [BitConverter]::ToString([System.Security.Cryptography.SHA256]::Create().ComputeHash($stream)).Replace('-', '').ToLowerInvariant() } finally { $stream.Dispose() }
  if ($hash -ne $expected) { throw 'Checksum llama.cpp invalide.' }
  $extracted = Join-Path $temp 'extracted'
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $extracted)
  $server = Get-ChildItem $extracted -Filter llama-server.exe -Recurse | Select-Object -First 1
  if (-not $server) { throw 'llama-server.exe absent de l’archive.' }
  New-Item -ItemType Directory -Force -Path $destination | Out-Null
  Copy-Item (Join-Path $server.DirectoryName '*') $destination -Recurse -Force
} finally { Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue }
