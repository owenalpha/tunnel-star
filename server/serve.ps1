# Serves the game to this computer only and opens it in a browser.
# Uses only what Windows already has. Plain ASCII, works in Windows PowerShell 5.1.
#   powershell -ExecutionPolicy Bypass -File server\serve.ps1 [-Port 4747] [-NoOpen]
param([int]$Port = 4747, [switch]$NoOpen)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path (Join-Path $PSScriptRoot '..') 'tunnel-game'))
$url = "http://localhost:$Port/"
$types = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json; charset=utf-8'; '.txt' = 'text/plain; charset=utf-8'
  '.wasm' = 'application/wasm'; '.mp3' = 'audio/mpeg'; '.woff2' = 'font/woff2'; '.png' = 'image/png'; '.svg' = 'image/svg+xml'
}

function Open-Game {
  if ($NoOpen) { return }
  # Chrome or Edge, because the body tracking is tested there.
  foreach ($base in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA)) {
    if (-not $base) { continue }
    $exe = Join-Path $base 'Google\Chrome\Application\chrome.exe'
    if (Test-Path $exe) { Start-Process $exe $url; return }
  }
  try { Start-Process "microsoft-edge:$url" } catch { Start-Process $url }
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($url)
try { $listener.Start() } catch {
  $reason = $_.Exception.Message
  $page = ''
  try { $page = (New-Object System.Net.WebClient).DownloadString($url) } catch { }
  if ($page -match '<title>Tunnel (star|bounce)</title>') {
    Write-Host 'The game is already running. Opening it.'
    Open-Game; exit 0
  }
  Write-Host "The game could not start on port $Port."
  Write-Host $reason
  Write-Host 'Another program may be using that port. Close it, or restart the computer, and try again.'
  exit 1
}

Write-Host ''
Write-Host "  Tunnel Star is running at $url"
Write-Host '  Keep this window open while you play. Close it when you are done.'
Write-Host ''
Open-Game

try {
  while ($listener.IsListening) {
    $wait = $listener.BeginGetContext($null, $null)
    while (-not $wait.AsyncWaitHandle.WaitOne(300)) { }   # short waits, so Ctrl+C works
    $context = $listener.EndGetContext($wait)
    $answer = $context.Response
    try {
      $path = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
      if ($path -eq '') { $path = 'index.html' }
      $file = [IO.Path]::GetFullPath((Join-Path $root $path))
      $inside = $file.StartsWith($root + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)
      if ($inside -and [IO.File]::Exists($file)) {
        $bytes = [IO.File]::ReadAllBytes($file)
        $type = $types[[IO.Path]::GetExtension($file).ToLowerInvariant()]
        if (-not $type) { $type = 'application/octet-stream' }
        $answer.ContentType = $type
        $answer.Headers.Add('Cache-Control', 'no-cache')
        $answer.ContentLength64 = $bytes.Length
        if ($context.Request.HttpMethod -ne 'HEAD') { $answer.OutputStream.Write($bytes, 0, $bytes.Length) }
      } else { $answer.StatusCode = 404 }
    } catch {
      # The browser went away in the middle of a file. Nothing to do.
    } finally { try { $answer.Close() } catch { } }
  }
} finally { $listener.Close() }
