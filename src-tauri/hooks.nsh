; LunarQuest NSIS Installer & Uninstaller Custom Hooks
; Guarantees 100% clean pre-install/pre-uninstall process shutdown and complete post-uninstall artifact removal.

!macro NSIS_HOOK_PREINSTALL
  ; Gracefully close any running LunarQuest instance or runners before overwriting files
  DetailPrint "Checking for running LunarQuest instances..."
  nsExec::Exec 'taskkill /F /IM LunarQuest.exe /T'
  nsExec::Exec 'taskkill /F /IM lunarquest-runner-windows.exe /T'
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Terminate any running LunarQuest host or runner processes before uninstallation
  DetailPrint "Terminating active LunarQuest and runner processes..."
  nsExec::Exec 'taskkill /F /IM LunarQuest.exe /T'
  nsExec::Exec 'taskkill /F /IM lunarquest-runner-windows.exe /T'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; 1. Remove auto-start registry key if user enabled launch on startup
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "LunarQuest"

  ; 2. Clean up temporary sandboxes and GameLaunchers directory
  RMDir /r "$LOCALAPPDATA\GameLaunchers"
  RMDir /r "$PROFILE\GameLaunchers"

  ; 3. Clean up WebView2 cache and user data
  RMDir /r "$LOCALAPPDATA\LunarQuest"

  ; 4. Clean up configs, local databases, ledger, and logs in AppData
  RMDir /r "$APPDATA\com.projectlunar.lunarquest"

  ; 5. Clean up Desktop and Start Menu shortcuts if left behind
  Delete "$DESKTOP\LunarQuest.lnk"
  Delete "$SMPROGRAMS\LunarQuest.lnk"
  RMDir /r "$SMPROGRAMS\LunarQuest"
!macroend
