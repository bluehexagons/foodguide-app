!macro customInit
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\foodguide_app" "UninstallString"
  StrCmp $0 "" legacyDone
    MessageBox MB_OK|MB_ICONEXCLAMATION "Uninstall the previous Food Guide Desktop from Windows Settings, then run this installer again. Your saved guides and preferences stay in your Windows profile." /SD IDOK
    SetErrorLevel 2
    Quit
  legacyDone:
!macroend
