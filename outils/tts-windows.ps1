param(
  [string]$Mode = 'list',
  [string]$OutFile = ''
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}
function Ecrire-Json($o) {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Write-Output ($o | ConvertTo-Json -Compress -Depth 5)
}
try {
  $synthType = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
  $streamType = [Windows.Media.SpeechSynthesis.SpeechSynthesisStream, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
  $all = @($synthType::AllVoices)
  if ($Mode -eq 'list') {
    $voix = @()
    foreach ($v in $all) { $voix += @{ nom = $v.DisplayName; langue = $v.Language; genre = $v.Gender.ToString(); id = $v.Id } }
    Ecrire-Json @{ ok = $true; voix = $voix }
    exit 0
  }
  if ($Mode -ne 'render') { Ecrire-Json @{ ok = $false; erreur = 'MODE INCONNU' }; exit 2 }
  $texte = [string]$env:TTS_TEXTE
  if (-not $texte -or -not $texte.Trim()) { Ecrire-Json @{ ok = $false; erreur = 'TEXTE VIDE' }; exit 2 }
  $voulu = [string]$env:TTS_VOIX
  $langue = [string]$env:TTS_LANGUE
  $choix = $null
  if ($voulu) {
    $n = (($voulu -replace '\s*-\s*.*$', '') -replace '\s*\(.*$', '' -replace '\s+Desktop$', '' -replace '^Microsoft\s+', '').Trim().ToLowerInvariant()
    $choix = $all | Where-Object {
      $d = ($_.DisplayName -replace '^Microsoft\s+', '').Trim().ToLowerInvariant()
      $d -eq $n -or $_.DisplayName.ToLowerInvariant() -eq $voulu.ToLowerInvariant()
    } | Select-Object -First 1
  }
  if (-not $choix -and $langue) {
    $choix = $all | Where-Object { $_.Language -ieq $langue -or $_.Language.ToLowerInvariant().StartsWith($langue.Substring(0, [Math]::Min(2, $langue.Length)).ToLowerInvariant()) } | Select-Object -First 1
  }
  if (-not $choix) { Ecrire-Json @{ ok = $false; erreur = 'AUCUNE VOIX NATURELLE INSTALLEE POUR CETTE LANGUE' }; exit 3 }
  $synth = New-Object $synthType
  $synth.Voice = $choix
  $debit = 1.0
  if ($env:TTS_DEBIT) { $debit = [double]$env:TTS_DEBIT }
  $synth.Options.SpeakingRate = [Math]::Max(0.5, [Math]::Min(6.0, $debit))
  $flux = Await ($synth.SynthesizeTextToStreamAsync($texte)) $streamType
  $taille = [uint32]$flux.Size
  $reader = New-Object Windows.Storage.Streams.DataReader($flux.GetInputStreamAt(0))
  $null = Await ($reader.LoadAsync($taille)) ([uint32])
  $octets = New-Object byte[] $taille
  $reader.ReadBytes($octets)
  [System.IO.File]::WriteAllBytes($OutFile, $octets)
  Ecrire-Json @{ ok = $true; voix = $choix.DisplayName; langue = $choix.Language; octets = $taille }
}
catch {
  Ecrire-Json @{ ok = $false; erreur = $_.Exception.Message }
  exit 1
}
