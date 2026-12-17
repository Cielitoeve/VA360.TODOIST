<#
Ejecuta los tests en Chrome (o Edge) sin ventana, o captura una pantalla de la aplicación.
No necesita instalar nada: controla el navegador con su protocolo de depuración.
Usa un perfil temporal, así que nunca toca los datos reales.

  scripts/test.ps1                              Todos los tests
  scripts/test.ps1 -Filter subtareas            Solo los que contengan ese texto en el nombre
  scripts/test.ps1 -Screenshot C:\ruta\a.png -Setup C:\ruta\preparar.js -Width 390 -Dark
      Abre la aplicación, ejecuta preparar.js dentro de ella (puede usar await) y la captura.
#>
param(
  [string]$Filter = '',
  [string]$Screenshot = '',
  [string]$Setup = '',
  [int]$Width = 1200,
  [int]$Height = 900,
  [switch]$Dark,
  [int]$TimeoutSeconds = 180
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$root = Split-Path $PSScriptRoot -Parent
$browser = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'No se ha encontrado Chrome ni Edge.' }

$profileDir = Join-Path ([IO.Path]::GetTempPath()) "todo-tests-$([guid]::NewGuid().ToString('N'))"
if ($Screenshot) { $url = ([Uri](Join-Path $root 'index.html')).AbsoluteUri + '?datos=prueba' }
else { $url = ([Uri](Join-Path $root 'tests\index.html')).AbsoluteUri + '?solo=' + [Uri]::EscapeDataString($Filter) }

$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
$cancel = New-Object Threading.CancellationTokenSource ([TimeSpan]::FromSeconds($TimeoutSeconds))
$script:messageId = 0

function Invoke-Cdp([string]$method, [hashtable]$params = @{}) {
  $script:messageId++
  $json = @{ id = $script:messageId; method = $method; params = $params } | ConvertTo-Json -Depth 10 -Compress
  $bytes = [Text.Encoding]::UTF8.GetBytes($json)
  $socket.SendAsync((New-Object ArraySegment[byte] (, $bytes)), 'Text', $true, $cancel.Token).GetAwaiter().GetResult() | Out-Null
  $buffer = New-Object byte[] 65536
  while ($true) {
    $stream = New-Object IO.MemoryStream
    do {
      $part = $socket.ReceiveAsync((New-Object ArraySegment[byte] (, $buffer)), $cancel.Token).GetAwaiter().GetResult()
      $stream.Write($buffer, 0, $part.Count)
    } until ($part.EndOfMessage)
    $reply = [Text.Encoding]::UTF8.GetString($stream.ToArray())
    if ($reply -notmatch "^\{`"id`":$($script:messageId)[,}]") { continue } # evento o respuesta ajena
    $reply = $reply | ConvertFrom-Json
    if ($reply.error) { throw "$method`: $($reply.error.message)" }
    return $reply.result
  }
}

function Invoke-Page([string]$expression) {
  $reply = Invoke-Cdp 'Runtime.evaluate' @{ expression = $expression; awaitPromise = $true; returnByValue = $true }
  if ($reply.exceptionDetails) { throw "Error en la página: $($reply.exceptionDetails.exception.description)" }
  return $reply.result.value
}

function Wait-Until([scriptblock]$condition, [string]$what) {
  while (-not (& $condition)) {
    if ((Get-Date) -gt $deadline) { throw "Tiempo agotado esperando: $what" }
    Start-Sleep -Milliseconds 100
  }
}

$exitCode = 0
$socket = $null
$process = Start-Process $browser -PassThru -ArgumentList @(
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--allow-file-access-from-files', '--remote-debugging-port=0', "--user-data-dir=`"$profileDir`"", 'about:blank')
try {
  $portFile = Join-Path $profileDir 'DevToolsActivePort'
  Wait-Until { (Test-Path $portFile) -and (Get-Content $portFile -ErrorAction SilentlyContinue) } 'el navegador'
  $port = @(Get-Content $portFile)[0]
  $page = @(Invoke-RestMethod "http://127.0.0.1:$port/json/list") | ForEach-Object { $_ } |
    Where-Object { $_.type -eq 'page' } | Select-Object -First 1
  $socket = New-Object Net.WebSockets.ClientWebSocket
  $socket.ConnectAsync([Uri]$page.webSocketDebuggerUrl, $cancel.Token).GetAwaiter().GetResult() | Out-Null

  $scheme = if ($Dark) { 'dark' } else { 'light' }
  Invoke-Cdp 'Emulation.setEmulatedMedia' @{ features = @(@{ name = 'prefers-color-scheme'; value = $scheme }) } | Out-Null
  Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = $Width; height = $Height; deviceScaleFactor = 1; mobile = $false } | Out-Null
  Invoke-Cdp 'Page.navigate' @{ url = $url } | Out-Null

  if ($Screenshot) {
    Wait-Until { Invoke-Page "document.documentElement.dataset.ready === 'true'" } 'la aplicación'
    if ($Setup) {
      $code = [IO.File]::ReadAllText((Resolve-Path $Setup).Path)
      Invoke-Page "(async () => { $code`n})()" | Out-Null
      Start-Sleep -Milliseconds 300
    }
    $image = Invoke-Cdp 'Page.captureScreenshot' @{ format = 'png' }
    [IO.File]::WriteAllBytes($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Screenshot), [Convert]::FromBase64String($image.data))
    Write-Output "Captura guardada en $Screenshot"
  } else {
    Wait-Until { Invoke-Page "document.readyState === 'complete' && 'testReport' in window" } 'los tests'
    $report = Invoke-Page 'window.testReport' | ConvertFrom-Json
    foreach ($result in $report.results) {
      if ($result.error) { Write-Output "FALLA  $($result.name)`n       $($result.error)" }
      else { Write-Output "ok     $($result.name)" }
    }
    $failed = @($report.results | Where-Object { $_.error }).Count
    $total = @($report.results).Count
    Write-Output "`n$($total - $failed) de $total tests correctos"
    if ($failed -or -not $total) { $exitCode = 1 }
  }
} finally {
  if ($socket) {
    try { Invoke-Cdp 'Browser.close' | Out-Null } catch { }
    $socket.Dispose()
  }
  if (-not $process.WaitForExit(5000)) { $process.Kill(); $process.WaitForExit(2000) | Out-Null }
  for ($i = 0; $i -lt 10 -and (Test-Path $profileDir); $i++) {
    try { Remove-Item $profileDir -Recurse -Force -Confirm:$false -ErrorAction Stop } catch { Start-Sleep -Milliseconds 300 }
  }
}
exit $exitCode
