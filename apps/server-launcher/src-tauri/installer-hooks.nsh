; K-PLT-158: NSIS hooks of Kilo Serveur.
; The database lives in the app data folder. Upgrades and uninstalls must never delete it.

!macro KILO_STOP_DATABASE
  ; postgres.exe keeps running when the launcher is closed by the installer, and locks its files.
  ${If} ${FileExists} "$INSTDIR\postgres\bin\pg_ctl.exe"
  ${AndIf} ${FileExists} "$APPDATA\${BUNDLEID}\pgdata\postmaster.pid"
    nsExec::Exec '"$INSTDIR\postgres\bin\pg_ctl.exe" stop -D "$APPDATA\${BUNDLEID}\pgdata" -m fast -t 15'
    Pop $0
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro KILO_STOP_DATABASE
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Tauri offers "Delete the application data" (and /DELETEAPPDATA): always off for Kilo Serveur,
  ; this folder holds the store's sales journal.
  StrCpy $DeleteAppDataCheckboxState 0
  !insertmacro KILO_STOP_DATABASE
!macroend
