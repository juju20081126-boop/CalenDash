; CalenDash installer pages (electron-builder includes build/installer.nsh automatically).

; Show the standard Welcome page before installing.
!macro customWelcomePage
  !insertmacro MUI_PAGE_WELCOME
!macroend

; Always install just for this user: no "just me / everyone" page and no admin prompt.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend
