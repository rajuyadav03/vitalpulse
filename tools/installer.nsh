; What the Windows uninstaller does on top of its normal work.

!macro customUnInstall
  ; VitalPulse must not stay in the list of apps that open with Windows. An update keeps it there.
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${APP_ID}"
  ${endIf}
!macroend
