# Installation de Kilo sur Windows 10 ou 11 (64 bits).
#
# Ce script fait seulement ceci :
#   1. demander si cet ordinateur est la caisse principale (sauf avec -Role) ;
#   2. chercher la dernière version publiée de Kilo sur GitHub (dépôt R4ph3rd/kilo) ;
#   3. télécharger l'installateur et le fichier SHA256SUMS dans un dossier temporaire ;
#   4. vérifier l'empreinte SHA-256 de l'installateur (il s'arrête si elle diffère) ;
#   5. lancer l'installateur, attendre que Kilo soit prêt, puis l'ouvrir.
#
# Rien d'autre n'est téléchargé. Le script ne demande pas les droits administrateur
# (l'installateur les demande lui-même, une fois), ne touche ni à l'antivirus ni à
# SmartScreen, et ne modifie aucun réglage de Windows.
#
# Utilisation :
#   powershell -NoProfile -ExecutionPolicy RemoteSigned -File windows.ps1 [-Role main|extra]
#     main  : caisse principale (caisse et serveur du magasin)
#     extra : caisse ou poste supplémentaire (caisse seule)
#
# Code de sortie : 0 terminé, 1 échec, 2 réponse ou paramètre incorrect.

param([string]$Role = '')

$KiloDepot = 'R4ph3rd/kilo'
$KiloAdresseVersion = 'https://api.github.com/repos/R4ph3rd/kilo/releases/latest'
$KiloAdresseFichiers = 'https://github.com/R4ph3rd/kilo/releases/download/'
$KiloAttenteSecondes = 120

# ---------------------------------------------------------------- logique (sans effet de bord)

# « main » ou « extra » à partir d'un paramètre ou d'une réponse O/N ; $null sinon.
function ConvertTo-KiloRole([string]$Reponse) {
    switch (([string]$Reponse).Trim().ToLowerInvariant()) {
        { $_ -in 'main', 'o', 'oui' } { return 'main' }
        { $_ -in 'extra', 'n', 'non' } { return 'extra' }
        default { return $null }
    }
}

# Empreinte attendue d'un fichier dans le texte de SHA256SUMS (format de sha256sum).
# $null si le fichier n'y figure pas, ou s'il y figure avec deux empreintes différentes.
function Get-KiloExpectedHash([string]$Sums, [string]$Name) {
    $trouvees = @()
    foreach ($ligne in ($Sums -split "`n")) {
        if ($ligne.TrimEnd("`r") -match '^([0-9a-fA-F]{64})[ \t]+\*?(.+?)[ \t]*$') {
            if ($Matches[2] -ceq $Name) { $trouvees += $Matches[1].ToLowerInvariant() }
        }
    }
    $uniques = @($trouvees | Select-Object -Unique)
    if ($uniques.Count -ne 1) { return $null }
    return $uniques[0]
}

# Choisit l'installateur Windows et SHA256SUMS parmi les fichiers d'une version.
# $null si l'un des deux manque ou ne vient pas du dépôt officiel.
function Select-KiloAssets($Version) {
    $fichiers = @($Version.assets)
    $installateur = @($fichiers | Where-Object { $_.name -cmatch '^Kilo-Installer-\d+\.\d+\.\d+-windows\.exe$' })
    $empreintes = @($fichiers | Where-Object { $_.name -ceq 'SHA256SUMS' })
    if ($installateur.Count -ne 1 -or $empreintes.Count -ne 1) { return $null }
    foreach ($fichier in @($installateur[0], $empreintes[0])) {
        if (-not ([string]$fichier.browser_download_url).StartsWith($KiloAdresseFichiers, [StringComparison]::Ordinal)) {
            return $null
        }
    }
    return [pscustomobject]@{ Installer = $installateur[0]; Sums = $empreintes[0] }
}

# ---------------------------------------------------------------- actions

function Get-KiloRelease {
    try {
        return Invoke-RestMethod -Uri $KiloAdresseVersion -UseBasicParsing -TimeoutSec 60 `
            -Headers @{ 'User-Agent' = 'kilo-install'; 'Accept' = 'application/vnd.github+json' }
    }
    catch {
        throw "Impossible de lire la dernière version de Kilo sur GitHub. Vérifiez la connexion à Internet, puis réessayez dans quelques minutes. ($($_.Exception.Message))"
    }
}

function Save-KiloFile([string]$Adresse, [string]$Destination) {
    Invoke-WebRequest -Uri $Adresse -OutFile $Destination -UseBasicParsing `
        -Headers @{ 'User-Agent' = 'kilo-install' }
}

# Lance l'installateur et rend son code de sortie. Pas de « Start-Process -Wait » : il
# attendrait aussi Kilo Serveur, que l'installateur démarre et qui reste allumé.
function Start-KiloInstaller([string]$Fichier, [string]$RoleChoisi) {
    $processus = Start-Process -FilePath $Fichier -ArgumentList '/S', "/ROLE=$RoleChoisi" -PassThru
    $null = $processus.Handle # nécessaire pour lire ExitCode avec Windows PowerShell 5.1
    $processus.WaitForExit()
    return $processus.ExitCode
}

# Chemin du programme de caisse, tel que l'installateur l'a enregistré.
function Get-KiloTillPath {
    $cle = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Kilo'
    $infos = Get-ItemProperty -Path $cle -ErrorAction SilentlyContinue
    if ($infos -and $infos.InstallLocation -and $infos.MainBinaryName) {
        return Join-Path $infos.InstallLocation.Trim('"') $infos.MainBinaryName
    }
    return Join-Path $env:LOCALAPPDATA 'Kilo\kilo.exe'
}

# Port du serveur du magasin, lu dans le fichier de Kilo Serveur (3000 à défaut).
function Get-KiloServerPort {
    $reglages = Join-Path $env:APPDATA 'fr.kilo.serveur\launcher.json'
    try {
        $port = [int](Get-Content -Path $reglages -Raw -ErrorAction Stop | ConvertFrom-Json).port
        if ($port -gt 0 -and $port -lt 65536) { return $port }
    }
    catch { }
    return 3000
}

function Test-KiloServer {
    try {
        $reponse = Invoke-WebRequest -Uri "http://127.0.0.1:$(Get-KiloServerPort)/health" -UseBasicParsing -TimeoutSec 5
        return ($reponse.StatusCode -eq 200)
    }
    catch { return $false }
}

# Attend, au plus $KiloAttenteSecondes, que la caisse soit installée et, sur la caisse
# principale, que le serveur réponde.
function Wait-KiloReady([string]$RoleChoisi) {
    $fin = (Get-Date).AddSeconds($KiloAttenteSecondes)
    do {
        if (Test-Path -LiteralPath (Get-KiloTillPath)) {
            if ($RoleChoisi -ne 'main' -or (Test-KiloServer)) { return $true }
        }
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $fin)
    return $false
}

function Read-KiloRole {
    while ($true) {
        $reponse = Read-Host 'Cet ordinateur est-il la caisse principale ? (O/N)'
        if ($null -eq $reponse) { return $null }
        $choix = ConvertTo-KiloRole $reponse
        if ($choix) { return $choix }
        Write-Host 'Répondez O (oui) ou N (non).'
    }
}

# Déroulement complet. Rend le code de sortie.
function Invoke-KiloInstall([string]$Role) {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue' # sinon le téléchargement est très lent en 5.1
    $dossier = $null
    try {
        if ($Role) {
            $choix = ConvertTo-KiloRole $Role
        }
        else {
            try { $choix = Read-KiloRole }
            catch { $choix = $null }
        }
        if (-not $choix) {
            Write-Host 'Indiquez le rôle : -Role main (caisse principale) ou -Role extra (poste supplémentaire).'
            return 2
        }

        # La mise à jour ferme Kilo sans rien demander : jamais pendant une vente.
        if (Get-Process -Name 'kilo' -ErrorAction SilentlyContinue) {
            Write-Host 'Kilo est ouvert. Terminez la vente en cours, fermez Kilo, puis relancez ce script.'
            return 1
        }

        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

        Write-Host 'Recherche de la dernière version de Kilo...'
        $version = Get-KiloRelease
        $fichiers = Select-KiloAssets $version
        if (-not $fichiers) {
            Write-Host "La version $($version.tag_name) ne contient pas l'installateur Windows et SHA256SUMS attendus. Rien n'a été installé."
            return 1
        }

        $dossier = Join-Path ([IO.Path]::GetTempPath()) ('kilo-installation-' + [guid]::NewGuid().ToString('N'))
        $null = New-Item -ItemType Directory -Path $dossier
        $installateur = Join-Path $dossier $fichiers.Installer.name
        $empreintes = Join-Path $dossier 'SHA256SUMS'

        Write-Host "Téléchargement de $($fichiers.Installer.name) (cela peut prendre quelques minutes)..."
        Save-KiloFile $fichiers.Sums.browser_download_url $empreintes
        Save-KiloFile $fichiers.Installer.browser_download_url $installateur

        $attendue = Get-KiloExpectedHash (Get-Content -LiteralPath $empreintes -Raw) $fichiers.Installer.name
        if (-not $attendue) {
            Write-Host "SHA256SUMS ne contient pas l'empreinte de l'installateur. Rien n'a été installé."
            return 1
        }
        $obtenue = (Get-FileHash -LiteralPath $installateur -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($obtenue -ne $attendue) {
            Write-Host "ARRÊT : l'empreinte du fichier téléchargé ne correspond pas. Le fichier est incomplet ou a été modifié. Rien n'a été installé."
            Write-Host "Attendue : $attendue"
            Write-Host "Obtenue  : $obtenue"
            return 1
        }
        Write-Host 'Empreinte vérifiée. Installation en cours...'
        Write-Host 'Si Windows demande une autorisation, acceptez-la.'

        $code = Start-KiloInstaller $installateur $choix
        if ($code -ne 0) {
            Write-Host "L'installation a échoué (code $code). Détails : $env:LOCALAPPDATA\Kilo Installation\install.log"
            return 1
        }

        Write-Host 'Démarrage de Kilo...'
        $pret = Wait-KiloReady $choix
        $caisse = Get-KiloTillPath
        if (-not (Test-Path -LiteralPath $caisse)) {
            Write-Host "La caisse n'a pas été trouvée après l'installation. Détails : $env:LOCALAPPDATA\Kilo Installation\install.log"
            return 1
        }
        Start-Process -FilePath $caisse
        if (-not $pret) {
            Write-Host "Kilo est installé, mais le serveur du magasin ne répond pas encore après $KiloAttenteSecondes secondes. Redémarrez l'ordinateur puis ouvrez Kilo."
            return 1
        }

        Write-Host "Kilo $($version.tag_name) est installé et ouvert."
        if ($choix -eq 'main') {
            Write-Host 'Pensez à mettre le réseau du magasin sur « Privé » dans les paramètres Windows, pour que les autres appareils se connectent.'
        }
        return 0
    }
    catch {
        Write-Host "Échec : $($_.Exception.Message)"
        return 1
    }
    finally {
        # On ne retire que les deux fichiers téléchargés par ce script, puis le dossier vide.
        if ($dossier -and (Test-Path -LiteralPath $dossier)) {
            Get-ChildItem -LiteralPath $dossier -File | Remove-Item -Force -ErrorAction SilentlyContinue
            Remove-Item -LiteralPath $dossier -Force -ErrorAction SilentlyContinue
        }
    }
}

# Chargé avec « . .\windows.ps1 » (tests), le script définit seulement les fonctions.
if ($MyInvocation.InvocationName -ne '.') {
    exit (Invoke-KiloInstall $Role)
}
