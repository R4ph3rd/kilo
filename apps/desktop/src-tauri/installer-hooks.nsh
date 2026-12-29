; K-PLT-162: NSIS hooks of the till app.
; The app data folder holds the till's local database, possibly with sales not yet synced.

!macro NSIS_HOOK_PREUNINSTALL
  ; Tauri offers "Delete the application data" (and /DELETEAPPDATA): always off.
  StrCpy $DeleteAppDataCheckboxState 0
!macroend
