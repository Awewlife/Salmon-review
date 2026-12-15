Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "FileFunc.nsh"
Var AutoUpdate
!define Product "Salmon Review"
!define UninstallKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\SalmonReview"
!define Home "$LOCALAPPDATA\Programs\Salmon Review"
Name "Salmon Review ${Version}"
OutFile "SalmonReview-v${Version}-windows-x64-setup.exe"
InstallDir "${Home}"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
VIProductVersion "${Version}.0"
VIAddVersionKey "ProductName" "${Product}"
VIAddVersionKey "ProductVersion" "${Version}"
VIAddVersionKey "FileVersion" "${Version}"
VIAddVersionKey "FileDescription" "Salmon Review Installer"
VIAddVersionKey "LegalCopyright" "Salmon Review contributors"
!define MUI_ICON "salmon.ico"
!define MUI_UNICON "salmon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TEXT "$(Intro)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\app\SalmonReview.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(Launch)"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "TradChinese"
!insertmacro MUI_LANGUAGE "Japanese"
LangString Intro ${LANG_ENGLISH} "Install for this user only. No Docker or separate Node.js installation is needed.$\r$\n$\r$\nUse the system tray to reopen or quit. Updates and uninstall keep your records and account data."
LangString Intro ${LANG_SIMPCHINESE} "仅为当前用户安装，无需 Docker 或另装 Node.js。$\r$\n$\r$\n安装后可从开始菜单打开。关闭网页后程序仍在运行，可右键点击托盘图标退出。升级和卸载均保留战绩及账号数据。"
LangString Intro ${LANG_TRADCHINESE} "只為目前使用者安裝，無需 Docker 或另裝 Node.js。$\r$\n$\r$\n可從開始功能表開啟，或在系統匣結束程式。升級及解除安裝均會保留戰績與帳號資料。"
LangString Intro ${LANG_JAPANESE} "現在のユーザーのみにインストールします。Docker と Node.js の別途インストールは不要です。$\r$\n$\r$\nスタートメニューから起動し、通知領域から終了できます。更新やアンインストール後も記録とアカウント情報は残ります。"
LangString Launch ${LANG_ENGLISH} "Open Salmon Review"
LangString Launch ${LANG_SIMPCHINESE} "打开 Salmon Review"
LangString Launch ${LANG_TRADCHINESE} "開啟 Salmon Review"
LangString Launch ${LANG_JAPANESE} "Salmon Review を開く"
LangString Busy ${LANG_ENGLISH} "Quit Salmon Review from the system tray and retry."
LangString Busy ${LANG_SIMPCHINESE} "请右键点击系统托盘中的 Salmon Review 图标，选择“退出”后重试。"
LangString Busy ${LANG_TRADCHINESE} "請在系統匣結束 Salmon Review 後重試。"
LangString Busy ${LANG_JAPANESE} "通知領域から Salmon Review を終了して、もう一度お試しください。"

!macro CheckRunning
  check:
    System::Call 'kernel32::OpenEventW(i 0x100000, i 0, w "Local\SalmonReview.Desktop.Open")p.r0'
    ${If} $0 != 0
      System::Call 'kernel32::CloseHandle(p r0)'
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(Busy)" /SD IDCANCEL IDRETRY check
      SetErrorLevel 2
      Abort
    ${EndIf}
!macroend

Function .onInit
  ${IfNot} ${IsNativeAMD64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "Windows 10/11 x64 required." /SD IDOK
    SetErrorLevel 3
    Abort
  ${EndIf}
  SetShellVarContext current
  StrCpy $INSTDIR "${Home}"
  ${GetParameters} $0
  ${If} $0 == "/S /SALMONUPDATE"
    StrCpy $AutoUpdate 1
    ; The tray starts setup just before releasing the single-instance event.
    StrCpy $1 100
    waitForTray:
      System::Call 'kernel32::OpenEventW(i 0x100000, i 0, w "Local\SalmonReview.Desktop.Open")p.r0'
      ${If} $0 != 0
        System::Call 'kernel32::CloseHandle(p r0)'
        Sleep 200
        IntOp $1 $1 - 1
        IntCmp $1 0 ready ready waitForTray
      ${EndIf}
    ready:
  ${EndIf}
  !insertmacro CheckRunning
FunctionEnd

Function .onInstFailed
  ${If} $AutoUpdate == 1
  ${AndIf} ${FileExists} "$INSTDIR\app\.salmon-program"
    Exec '"$INSTDIR\app\SalmonReview.exe" --no-browser'
  ${EndIf}
FunctionEnd

Function un.onInit
  SetShellVarContext current
  ${If} $INSTDIR != "${Home}"
    Abort
  ${EndIf}
  !insertmacro CheckRunning
FunctionEnd

; Only our marked program directories may be removed. User data lives elsewhere.
!macro RemoveProgram Name
  ${If} ${FileExists} "$INSTDIR\${Name}\.salmon-program"
    System::Call 'kernel32::GetFileAttributesW(w "$INSTDIR\${Name}")i.r0'
    IntOp $0 $0 & 0x400
    ${If} $0 = 0
      RMDir /r "$INSTDIR\${Name}"
    ${EndIf}
  ${EndIf}
!macroend

Section "Salmon Review"
  !insertmacro RemoveProgram "staging"
  ${If} ${FileExists} "$INSTDIR\staging\*.*"
    Abort
  ${EndIf}
  ClearErrors
  SetOutPath "$INSTDIR\staging"
  IfErrors failed
  FileOpen $0 "$OUTDIR\.salmon-program" w
  IfErrors failed
  FileWrite $0 "Salmon Review ${Version}"
  FileClose $0
  IfErrors failed
  SetOverwrite on
  File /r "payload/*"
  IfErrors failed
  SetOutPath "$INSTDIR"
  !insertmacro CheckRunning
  !insertmacro RemoveProgram "previous"
  ${If} ${FileExists} "$INSTDIR\app\*.*"
    ${IfNot} ${FileExists} "$INSTDIR\app\.salmon-program"
      Abort
    ${EndIf}
    ClearErrors
    Rename "$INSTDIR\app" "$INSTDIR\previous"
    IfErrors failed
  ${EndIf}
  ClearErrors
  Rename "$INSTDIR\staging" "$INSTDIR\app"
  IfErrors restore
  ${If} $AutoUpdate == 1
    ; Check startup with a disposable database before retiring the prior app.
    nsExec::ExecToStack /TIMEOUT=45000 '"$INSTDIR\app\node.exe" --no-warnings "$INSTDIR\app\server\desktop.js" --probe'
    Pop $0
    Pop $1
    StrCmp $0 "0" +2
    Goto rollback
  ${EndIf}
  ClearErrors
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  IfErrors rollback
  ${If} $AutoUpdate == 1
    ClearErrors
    Exec '"$INSTDIR\app\SalmonReview.exe" --no-browser'
    IfErrors rollback
  ${EndIf}
  CreateShortcut "$SMPROGRAMS\Salmon Review.lnk" "$INSTDIR\app\SalmonReview.exe"
  ${IfNot} ${Silent}
    ${IfNot} ${FileExists} "$DESKTOP\Salmon Review.lnk"
      ClearErrors
      CreateShortcut "$DESKTOP\Salmon Review.lnk" "$INSTDIR\app\SalmonReview.exe"
      ${IfNot} ${Errors}
        WriteRegDWORD HKCU "${UninstallKey}" "DesktopShortcut" 1
      ${EndIf}
    ${EndIf}
  ${EndIf}
  WriteRegStr HKCU "${UninstallKey}" "DisplayName" "${Product}"
  WriteRegStr HKCU "${UninstallKey}" "DisplayVersion" "${Version}"
  WriteRegStr HKCU "${UninstallKey}" "DisplayIcon" "$INSTDIR\app\SalmonReview.exe"
  WriteRegStr HKCU "${UninstallKey}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UninstallKey}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UninstallKey}" "Publisher" "Awewlife"
  WriteRegDWORD HKCU "${UninstallKey}" "NoModify" 1
  WriteRegDWORD HKCU "${UninstallKey}" "NoRepair" 1
  !insertmacro RemoveProgram "previous"
  Goto done
  rollback:
    !insertmacro RemoveProgram "app"
  restore:
    Rename "$INSTDIR\previous" "$INSTDIR\app"
  failed:
    SetErrorLevel 4
    Abort
  done:
SectionEnd

Section "Uninstall"
  !insertmacro CheckRunning
  !insertmacro RemoveProgram "app"
  !insertmacro RemoveProgram "staging"
  !insertmacro RemoveProgram "previous"
  ReadRegDWORD $0 HKCU "${UninstallKey}" "DesktopShortcut"
  ${If} $0 == 1
    Delete "$DESKTOP\Salmon Review.lnk"
  ${EndIf}
  Delete "$SMPROGRAMS\Salmon Review.lnk"
  DeleteRegKey HKCU "${UninstallKey}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
