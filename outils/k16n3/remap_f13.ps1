# K16-N3 — profil « clavier HID » pour iPad (F13–F24 + PrintScreen/ScrollLock/Pause/Insert)
#
# But : les 16 touches du pad deviennent des touches clavier STANDARD (page HID 0x07).
#   - sur iPad, le module natif TambourNatif lit ces touches avec GameController (GCKeyboard)
#     et les injecte dans TAMBOUR (le WebHID de Safari/WKWebView n'existe pas) ;
#   - sur PC, Chrome/Edge/Brave les reçoit en keydown : entrees.js mappe F13–F24 et les
#     4 touches supplémentaires sur les notes 52 à 67.
#
# Le profil est écrit DANS le pad (persistant). Sauvegarder avant :
#   powershell -File .\k16n3_lab\make_backup.ps1   (outil local, hors dépôt)
#
# Usage (depuis la racine du dépôt) :
#   powershell -File .\outils\k16n3\remap_f13.ps1
#   powershell -File .\outils\k16n3\remap_f13.ps1 -Restore   # remet le profil consumer 0x0C10–0x0C1F
#
# Prérequis : pad branché en USB, SDTech Options fermé, droits HID normaux.

param(
  [switch]$Restore,
  [switch]$SansBackup
)

$ErrorActionPreference = 'Stop'
$client = Join-Path $PSScriptRoot 'k16_hid.ps1'
if (-not (Test-Path $client)) { throw "k16_hid.ps1 introuvable dans $PSScriptRoot" }

# Index matrice réels des 16 touches (voir K16-N3.md)
$indexes = @(0, 1, 2, 3, 7, 8, 9, 10, 14, 15, 16, 17, 21, 22, 23, 24)

# Profil clavier : F13 (0x68) … F24 (0x73), puis PrintScreen (0x46), ScrollLock (0x47), Pause (0x48), Insert (0x49)
$usages = @(0x68, 0x69, 0x6A, 0x6B, 0x6C, 0x6D, 0x6E, 0x6F, 0x70, 0x71, 0x72, 0x73, 0x46, 0x47, 0x48, 0x49)

if (-not $Restore -and -not $SansBackup) {
  $backup = Join-Path $PSScriptRoot 'make_backup.ps1'
  if (Test-Path $backup) {
    Write-Host '── sauvegarde de la configuration actuelle du pad'
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $backup
    if ($LASTEXITCODE -ne 0) { throw 'sauvegarde échouée : arrêt avant remap' }
  }
}

Write-Host ('── profil : ' + $(if ($Restore) { 'consumer 0x0C10–0x0C1F (WebHID PC)' } else { 'clavier F13–F24 + PrintScreen/ScrollLock/Pause/Insert (iPad)' }))

for ($k = 0; $k -lt 16; $k++) {
  $idx = $indexes[$k]
  if ($Restore) {
    # type 12 = consumer ; page 0x0C dans code1, usage 0x10+k dans code2
    $payload = '16,7,' + (4 * $idx) + ',0,0,0,0,0,0,12,12,' + (16 + $k) + ',0'
    $label = '0x0C' + (0x10 + $k).ToString('X2')
  } else {
    # type 32 = clavier ; page 0x07 (code1=0), usage dans code2
    $payload = '16,7,' + (4 * $idx) + ',0,0,0,0,0,0,32,0,' + $usages[$k] + ',0'
    $label = '0x' + $usages[$k].ToString('X2')
  }
  Write-Host ('TOUCHE ' + ($k + 1) + ' (index ' + $idx + ') -> ' + $label)
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $client -Cmd 6 -Payload $payload
  if ($LASTEXITCODE -ne 0) { throw ('écriture échouée pour la touche ' + ($k + 1)) }
  Start-Sleep -Milliseconds 70
}

Write-Host ''
if ($Restore) {
  Write-Host '✓ profil consumer restauré (à vérifier dans Chrome : le bouton PAD doit revoir les touches 0x0C1x).'
} else {
  Write-Host '✓ profil clavier appliqué.'
  Write-Host '  Sur iPad : relancer TAMBOUR, brancher le pad, tester les 16 touches (notes 52–67).'
  Write-Host '  Sur PC : le WebHID ne voit plus les touches consumer ; entrees.js les lit en keydown (CLAVIER USB).'
  Write-Host '  Pour revenir au profil PC : relancer ce script avec -Restore.'
}
