; K-PLT-162: one Windows installer for the till app (Kilo) and Kilo Serveur.
;
; A small outer installer around the two Tauri NSIS installers, run silently (/S). They keep
; doing the files, shortcuts, WebView2 and their hooks (never delete app data, stop PostgreSQL).
; This script only adds: the role question, the VC++ runtime, firewall rules, start at login,
; one "Apps" entry with its uninstaller, and a log.
;
; Built by scripts/build-installer.mjs (defines VERSION, DESKTOP_SETUP, SERVER_SETUP, VCREDIST,
; OUTFILE, ICON). The file is UTF-8 (makensis -INPUTCHARSET UTF8).
;
; Command line: /S  /ROLE=main|extra  /NOLAUNCH (do not start Kilo Serveur afterwards)
; Exit codes: 0 done, 1 an installation step failed, 2 bad arguments or cancelled.
;
; It runs as the current user (both apps install per user). Only the VC++ runtime and the
; firewall need administrator rights: the installer restarts itself elevated for those two
; (one UAC prompt), with /ADMINSTEP.

Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompress off ; the embedded installers are already compressed

!include MUI2.nsh
!include LogicLib.nsh
!include FileFunc.nsh
!include nsDialogs.nsh
!include x64.nsh
!include StrFunc.nsh
${StrStr}

!define SUITE "Kilo Installation"
!define UNINSTALL_ROOT "Software\Microsoft\Windows\CurrentVersion\Uninstall"
!define SUITE_KEY "${UNINSTALL_ROOT}\KiloInstallation"
!define TILL_KEY "${UNINSTALL_ROOT}\Kilo"
!define SERVER_KEY "${UNINSTALL_ROOT}\Kilo Serveur"
!define ROLE_KEY "Software\Kilo\Installer"
!define RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"
!define VCRUNTIME_KEY "SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64"
!define SERVER_DATA "$APPDATA\fr.kilo.serveur"
!define RULE_SERVER_TCP "Kilo Serveur (TCP)"
!define RULE_SERVER_MDNS "Kilo Serveur (mDNS)"
!define RULE_TILL_MDNS "Kilo Caisse (mDNS)"
!define DEFAULT_PORT 3000

Name "Kilo"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\${SUITE}"
BrandingText "Kilo ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1036 "ProductName" "Kilo"
VIAddVersionKey /LANG=1036 "FileDescription" "Installation de Kilo"
VIAddVersionKey /LANG=1036 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1036 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1036 "LegalCopyright" "Kilo"

Var Args
Var Role          ; main | extra
Var NoLaunch      ; 1 with /NOLAUNCH
Var LogFile
Var Port
Var TillExe
Var ServerDir
Var ServerExe
Var AdminStep
Var FinishText
Var Warning
Var RadioMain
Var RadioExtra

!ifdef ICON
  !define MUI_ICON "${ICON}"
  !define MUI_UNICON "${ICON}"
!endif

Page custom RolePage RolePageLeave
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TEXT "$FinishText"
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Ouvrir Kilo"
!define MUI_FINISHPAGE_RUN_FUNCTION OpenTill
!insertmacro MUI_PAGE_FINISH

!define MUI_UNCONFIRMPAGE_TEXT_TOP "Kilo et Kilo Serveur vont être désinstallés. Vos données (ventes, stock, sauvegardes) sont conservées sur cet ordinateur."
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "French"

; ---------------------------------------------------------------- shared helpers

!macro KILO_FUNCTIONS un
; Appends "date time  text" (UTF-16LE) to the install log. Use ${Log} / ${UnLog}.
Function ${un}LogLine
  Exch $0
  Push $1
  Push $2
  Push $3
  Push $4
  Push $5
  Push $6
  Push $7
  Push $8
  DetailPrint "$0"
  ${If} $LogFile != ""
    ${GetTime} "" "L" $1 $2 $3 $4 $5 $6 $7
    ClearErrors
    FileOpen $8 "$LogFile" a
    ${IfNot} ${Errors}
      FileSeek $8 0 END $4
      ${If} $4 = 0
        FileWriteUTF16LE /BOM $8 ""
      ${EndIf}
      FileWriteUTF16LE $8 "$3-$2-$1 $5:$6:$7  $0$\r$\n"
      FileClose $8
    ${EndIf}
  ${EndIf}
  Pop $8
  Pop $7
  Pop $6
  Pop $5
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Pop $0
FunctionEnd

; Installed programs, read from what the Tauri installers registered.
Function ${un}LocatePrograms
  Push $0
  Push $1
  StrCpy $TillExe ""
  StrCpy $ServerDir ""
  StrCpy $ServerExe ""
  ReadRegStr $0 HKCU "${TILL_KEY}" "InstallLocation"
  ReadRegStr $1 HKCU "${TILL_KEY}" "MainBinaryName"
  ${If} $0 != ""
    StrCpy $0 $0 -1 1 ; strip the quotes
    StrCpy $TillExe "$0\$1"
  ${EndIf}
  ReadRegStr $0 HKCU "${SERVER_KEY}" "InstallLocation"
  ReadRegStr $1 HKCU "${SERVER_KEY}" "MainBinaryName"
  ${If} $0 != ""
    StrCpy $0 $0 -1 1
    StrCpy $ServerDir $0
    StrCpy $ServerExe "$0\$1"
  ${EndIf}
  Pop $1
  Pop $0
FunctionEnd

; Stops the launcher before its files change. The server then exits by itself (its stdin
; closes), and the Tauri installer hook stops PostgreSQL: server first, database second.
Function ${un}StopServer
  Push $0
  ${If} $ServerExe != ""
  ${AndIf} ${FileExists} "$ServerExe"
    ${GetFileName} "$ServerExe" $0
    nsExec::Exec 'taskkill /F /IM "$0"'
    Pop $0
    ${If} $0 = 0
      Sleep 6000
    ${EndIf}
  ${EndIf}
  Pop $0
FunctionEnd
!macroend

!insertmacro KILO_FUNCTIONS ""
!insertmacro KILO_FUNCTIONS "un."

!macro _Log text
  Push "${text}"
  Call LogLine
!macroend
!define Log "!insertmacro _Log"
!macro _UnLog text
  Push "${text}"
  Call un.LogLine
!macroend
!define UnLog "!insertmacro _UnLog"

; Stack: rule name. Leaves "0" in $0 when the rule exists (readable without elevation).
!macro RULE_EXISTS name
  nsExec::Exec 'netsh advfirewall firewall show rule name="${name}"'
  Pop $0
!macroend

; Delete then add, so a rerun never duplicates a rule. Private networks, local subnet only.
!macro ADD_RULE LOGGER name spec
  nsExec::Exec 'netsh advfirewall firewall delete rule name="${name}"'
  Pop $0
  nsExec::Exec 'netsh advfirewall firewall add rule name="${name}" dir=in action=allow ${spec} profile=private remoteip=localsubnet enable=yes'
  Pop $0
  ${LOGGER} "pare-feu : ${name} (code $0)"
!macroend

; ---------------------------------------------------------------- install

!macro NEEDS_VCRUNTIME result
  SetRegView 64
  ClearErrors
  ReadRegDWORD ${result} HKLM "${VCRUNTIME_KEY}" "Installed"
  SetRegView 32
  ${If} ${result} = 1
    StrCpy ${result} 0
  ${Else}
    StrCpy ${result} 1
  ${EndIf}
!macroend

; The elevated half: VC++ runtime and firewall rules. Runs from .onInit, then quits.
Function AdminInstall
  ${GetOptions} $Args "/LOG=" $LogFile
  ${GetOptions} $Args "/PORT=" $Port
  ${GetOptions} $Args "/TILL=" $TillExe
  ${GetOptions} $Args "/NODEDIR=" $ServerDir
  ${Log} "etape administrateur (role $Role, port $Port)"
  !insertmacro NEEDS_VCRUNTIME $1
  ${If} $1 = 1
    InitPluginsDir
    File "/oname=$PLUGINSDIR\vc_redist.x64.exe" "${VCREDIST}"
    ExecWait '"$PLUGINSDIR\vc_redist.x64.exe" /install /quiet /norestart' $0
    ${Log} "runtime Visual C++ installe (code $0)"
  ${EndIf}
  ${If} $Role == "main"
    !insertmacro ADD_RULE '${Log}' "${RULE_SERVER_TCP}" 'protocol=TCP localport=$Port program="$ServerDir\node\node.exe"'
    !insertmacro ADD_RULE '${Log}' "${RULE_SERVER_MDNS}" 'protocol=UDP localport=5353 program="$ServerDir\node\node.exe"'
  ${EndIf}
  ; Windows already lets unicast answers to a multicast query through for a few seconds, unless
  ; a policy turned that off: the explicit rule keeps store discovery working either way.
  !insertmacro ADD_RULE '${Log}' "${RULE_TILL_MDNS}" 'protocol=UDP program="$TillExe"'
FunctionEnd

Function .onInit
  ${GetParameters} $Args
  StrCpy $Warning ""
  StrCpy $NoLaunch 0
  ClearErrors
  ${GetOptions} $Args "/ADMINSTEP" $AdminStep
  ${IfNot} ${Errors}
    ${GetOptions} $Args "/ROLE=" $Role
    Call AdminInstall
    Quit
  ${EndIf}
  ClearErrors
  ${GetOptions} $Args "/NOLAUNCH" $0
  ${IfNot} ${Errors}
    StrCpy $NoLaunch 1
  ${EndIf}

  ClearErrors
  ${GetOptions} $Args "/ROLE=" $Role
  ${If} ${Errors}
    ; Upgrade: keep the previous answer.
    ReadRegStr $Role HKCU "${ROLE_KEY}" "Role"
    ${If} $Role != "extra"
      StrCpy $Role "main"
    ${EndIf}
  ${ElseIf} $Role != "main"
  ${AndIf} $Role != "extra"
    SetErrorLevel 2
    Abort
  ${EndIf}

  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Kilo demande Windows 64 bits." /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}

  ; The apps are closed without asking by the silent installers below.
  ReadRegStr $0 HKCU "${TILL_KEY}" "UninstallString"
  ${If} $0 != ""
  ${AndIfNot} ${Silent}
    MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "Kilo est déjà installé et va être fermé pendant la mise à jour.$\r$\nTerminez la vente en cours avant de continuer." IDOK +3
    SetErrorLevel 2
    Abort
  ${EndIf}
FunctionEnd

Function RolePage
  !insertmacro MUI_HEADER_TEXT "Quel est cet ordinateur ?" "Une seule réponse, l'installation se fait ensuite toute seule."
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateRadioButton} 0 8u 100% 12u "Cet ordinateur est la caisse principale"
  Pop $RadioMain
  ${NSD_CreateLabel} 12u 22u 95% 20u "La caisse et le serveur du magasin sont installés ici. Il reste allumé pendant l'ouverture."
  Pop $0
  ${NSD_CreateRadioButton} 0 50u 100% 12u "Caisse ou poste supplémentaire"
  Pop $RadioExtra
  ${NSD_CreateLabel} 12u 64u 95% 20u "Seule la caisse est installée. Elle rejoint ensuite la caisse principale."
  Pop $0
  ${If} $Role == "extra"
    ${NSD_Check} $RadioExtra
  ${Else}
    ${NSD_Check} $RadioMain
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function RolePageLeave
  ${NSD_GetState} $RadioExtra $0
  ${If} $0 = ${BST_CHECKED}
    StrCpy $Role "extra"
  ${Else}
    StrCpy $Role "main"
  ${EndIf}
FunctionEnd

; Server port of an existing installation (launcher.json), else the default.
Function ReadPort
  StrCpy $Port ${DEFAULT_PORT}
  ClearErrors
  FileOpen $0 "${SERVER_DATA}\launcher.json" r
  ${If} ${Errors}
    Return
  ${EndIf}
  FileRead $0 $1
  FileClose $0
  ${StrStr} $2 $1 '"port":'
  ${If} $2 == ""
    Return
  ${EndIf}
  StrCpy $2 $2 "" 7
  IntOp $3 $2 + 0 ; leading digits
  ${If} $3 > 0
  ${AndIf} $3 < 65536
    StrCpy $Port $3
  ${EndIf}
FunctionEnd

; Stack: file name of the embedded installer in $PLUGINSDIR, label.
!macro RUN_SETUP file label
  ${Log} "installation de ${label}"
  ClearErrors
  ExecWait '"$PLUGINSDIR\${file}" /S' $0
  ${If} ${Errors}
  ${OrIf} $0 != 0
    ${Log} "ECHEC : ${label} (code $0)"
    MessageBox MB_ICONSTOP "L'installation de ${label} a échoué.$\r$\nDétails : $LogFile" /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
!macroend

Section "Kilo"
  SetOutPath $INSTDIR
  StrCpy $LogFile "$INSTDIR\install.log"
  ${Log} "Kilo ${VERSION}, role $Role"
  InitPluginsDir
  File "/oname=$PLUGINSDIR\kilo-setup.exe" "${DESKTOP_SETUP}"
  ${If} $Role == "main"
    File "/oname=$PLUGINSDIR\kilo-serveur-setup.exe" "${SERVER_SETUP}"
  ${EndIf}

  Call LocatePrograms
  ${If} $Role == "main"
    Call StopServer
    !insertmacro RUN_SETUP "kilo-serveur-setup.exe" "Kilo Serveur"
  ${ElseIf} $ServerExe != ""
    ${Log} "Kilo Serveur deja installe : conserve tel quel"
  ${EndIf}
  !insertmacro RUN_SETUP "kilo-setup.exe" "Kilo"
  Call LocatePrograms
  ${If} $TillExe == ""
  ${OrIfNot} ${FileExists} "$TillExe"
    ${Log} "ECHEC : programme de caisse introuvable"
    SetErrorLevel 1
    Abort
  ${EndIf}

  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "${SUITE_KEY}" "DisplayName" "Kilo"
  WriteRegStr HKCU "${SUITE_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${SUITE_KEY}" "Publisher" "Kilo"
  WriteRegStr HKCU "${SUITE_KEY}" "DisplayIcon" '"$TillExe"'
  WriteRegStr HKCU "${SUITE_KEY}" "InstallLocation" '"$INSTDIR"'
  WriteRegStr HKCU "${SUITE_KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${SUITE_KEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${SUITE_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${SUITE_KEY}" "NoRepair" 1
  WriteRegStr HKCU "${ROLE_KEY}" "Role" "$Role"
  ; One "Kilo" line in the Windows list of apps: the two inner entries are hidden.
  WriteRegDWORD HKCU "${TILL_KEY}" "SystemComponent" 1
  ${If} $ServerDir != ""
    WriteRegDWORD HKCU "${SERVER_KEY}" "SystemComponent" 1
  ${EndIf}

  ; Administrator step (one prompt). Its result is checked afterwards, not trusted.
  Call ReadPort
  ${Log} "autorisation administrateur demandee (runtime Visual C++, pare-feu)"
  ClearErrors
  ExecShellWait "runas" "$EXEPATH" '/S /ADMINSTEP /ROLE=$Role /PORT=$Port /LOG="$LogFile" /TILL="$TillExe" /NODEDIR="$ServerDir"' SW_HIDE
  ${If} ${Errors}
    ${Log} "autorisation administrateur refusee ou impossible"
  ${EndIf}

  !insertmacro NEEDS_VCRUNTIME $1
  ${If} $1 = 1
    ${Log} "ECHEC : le runtime Visual C++ 2015-2022 (x64) manque"
    MessageBox MB_ICONSTOP "Le composant Windows « Visual C++ 2015-2022 (x64) » n'a pas pu être installé.$\r$\nRelancez l'installation et acceptez la demande d'autorisation." /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
  !insertmacro RULE_EXISTS "${RULE_TILL_MDNS}"
  StrCpy $2 $0
  ${If} $Role == "main"
    !insertmacro RULE_EXISTS "${RULE_SERVER_TCP}"
    ${If} $0 != 0
      StrCpy $2 $0
    ${EndIf}
  ${EndIf}
  ${If} $2 != 0
    ${Log} "ATTENTION : regles de pare-feu absentes"
    StrCpy $Warning "$\r$\n$\r$\nLe pare-feu Windows n'a pas été configuré : les autres appareils ne pourront peut-être pas se connecter. Relancez l'installation et acceptez la demande d'autorisation."
  ${EndIf}

  ; The silent till installer made the "Kilo" shortcut; make it if it did not. Kilo Serveur
  ; stays in the tray and the Start menu, out of the desktop.
  ${IfNot} ${FileExists} "$DESKTOP\Kilo.lnk"
    CreateShortCut "$DESKTOP\Kilo.lnk" "$TillExe"
  ${EndIf}
  Delete "$DESKTOP\Kilo Serveur.lnk"

  ${If} $Role == "main"
    ; The till starts with Windows. Kilo Serveur registers its own start at login when it runs.
    WriteRegStr HKCU "${RUN_KEY}" "Kilo" '"$TillExe"'
    ${If} $NoLaunch != 1
      ${Log} "demarrage de Kilo Serveur"
      Exec '"$ServerExe" --minimized'
      ; The till opens once the server has written its secrets (first start: a few seconds).
      ${IfNot} ${Silent}
        StrCpy $1 0
        ${While} $1 < 120
          ${IfThen} ${FileExists} "${SERVER_DATA}\local-pair-secret" ${|} ${Break} ${|}
          Sleep 500
          IntOp $1 $1 + 1
        ${EndWhile}
      ${EndIf}
    ${EndIf}
    StrCpy $FinishText "Kilo est installé sur la caisse principale.$\r$\nDans Windows, le réseau du magasin doit être de type « Privé » pour que les autres appareils se connectent.$Warning"
  ${Else}
    StrCpy $FinishText "La caisse est installée. Ouvrez Kilo pour rejoindre la caisse principale.$Warning"
  ${EndIf}
  ${Log} "installation terminee"
SectionEnd

Function OpenTill
  Exec '"$TillExe"'
FunctionEnd

; ---------------------------------------------------------------- uninstall
; Removes programs and firewall rules. Never a data folder (fr.kilo.serveur, fr.kilo.caisse).

Function un.onInit
  ${un.GetParameters} $Args
  ClearErrors
  ${un.GetOptions} $Args "/ADMINSTEP" $AdminStep
  ${IfNot} ${Errors}
    ${un.GetOptions} $Args "/LOG=" $LogFile
    nsExec::Exec 'netsh advfirewall firewall delete rule name="${RULE_SERVER_TCP}"'
    Pop $0
    ${UnLog} "pare-feu : ${RULE_SERVER_TCP} retiree (code $0)"
    nsExec::Exec 'netsh advfirewall firewall delete rule name="${RULE_SERVER_MDNS}"'
    Pop $0
    ${UnLog} "pare-feu : ${RULE_SERVER_MDNS} retiree (code $0)"
    nsExec::Exec 'netsh advfirewall firewall delete rule name="${RULE_TILL_MDNS}"'
    Pop $0
    ${UnLog} "pare-feu : ${RULE_TILL_MDNS} retiree (code $0)"
    Quit
  ${EndIf}
FunctionEnd

; Runs a Tauri uninstaller in place (_?= makes ExecWait really wait), without /DELETEAPPDATA.
!macro RUN_UNINSTALL key label
  ReadRegStr $1 HKCU "${key}" "InstallLocation"
  ${If} $1 != ""
    StrCpy $1 $1 -1 1
  ${EndIf}
  ${If} $1 != ""
  ${AndIf} ${FileExists} "$1\uninstall.exe"
    ${UnLog} "desinstallation de ${label}"
    ExecWait '"$1\uninstall.exe" /S _?=$1' $0
    ${If} $0 != 0
      ${UnLog} "ECHEC : ${label} (code $0)"
      SetErrorLevel 1
      Abort
    ${EndIf}
    Delete "$1\uninstall.exe"
    RMDir "$1" ; only when empty
  ${EndIf}
!macroend

Section "Uninstall"
  StrCpy $LogFile "$INSTDIR\install.log"
  ${UnLog} "desinstallation"
  Call un.LocatePrograms
  Call un.StopServer
  !insertmacro RUN_UNINSTALL "${SERVER_KEY}" "Kilo Serveur"
  !insertmacro RUN_UNINSTALL "${TILL_KEY}" "Kilo"
  ExecShellWait "runas" "$INSTDIR\uninstall.exe" '/S /ADMINSTEP /LOG="$LogFile" _?=$INSTDIR' SW_HIDE
  DeleteRegValue HKCU "${RUN_KEY}" "Kilo"
  DeleteRegValue HKCU "${RUN_KEY}" "Kilo Serveur"
  DeleteRegKey HKCU "${SUITE_KEY}"
  DeleteRegKey HKCU "${ROLE_KEY}"
  ${UnLog} "desinstallation terminee, donnees conservees"
  Delete "$INSTDIR\uninstall.exe" ; install.log stays
  RMDir "$INSTDIR"
SectionEnd
