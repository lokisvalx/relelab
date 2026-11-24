!define RELEASE_VERSION "1.1.1"
Unicode true
ManifestDPIAware true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "LogicLib.nsh"
Name "РелеЛаб"
OutFile "ReleLab-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\ReleLab"
InstallDirRegKey HKCU "Software\ReleLab" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "${RELEASE_VERSION}.0"
VIAddVersionKey /LANG=1049 "ProductName" "РелеЛаб"
VIAddVersionKey /LANG=1049 "FileDescription" "Установщик РелеЛаб для Windows"
VIAddVersionKey /LANG=1049 "FileVersion" "${RELEASE_VERSION}"
VIAddVersionKey /LANG=1049 "LegalCopyright" "РелеЛаб"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\ReleLab.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Запустить РелеЛаб"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"

Function .onInit
 System::Call 'kernel32::OpenMutexW(i 1048576, i 0, w "Local\ReleLabRunning") p .r0'
 ${If} $0 != 0
  System::Call 'kernel32::CloseHandle(p r0)'
  MessageBox MB_ICONSTOP "Закройте все окна РелеЛаб перед обновлением."
  Abort
 ${EndIf}
 SetRegView 64
 ReadRegStr $0 HKCU "Software\ReleLab" "InstallDir"
 ${If} $0 != ""
  StrCpy $INSTDIR $0
 ${EndIf}

 ${IfNot} ${RunningX64}
  MessageBox MB_ICONSTOP "Установщик рассчитан на 64-разрядную Windows."
  Abort
 ${EndIf}
 ${IfNot} ${AtLeastWin10}
  MessageBox MB_ICONSTOP "Для РелеЛаб требуется Windows 10 или 11."
  Abort
 ${EndIf}
FunctionEnd

Function HasWebView
 StrCpy $0 ""
 !define WVKEY "SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
 SetRegView 32
 ReadRegStr $0 HKLM "${WVKEY}" "pv"
 ${If} $0 == ""
 ${OrIf} $0 == "0.0.0.0"
  ReadRegStr $0 HKCU "${WVKEY}" "pv"
 ${EndIf}
 ${If} $0 == ""
 ${OrIf} $0 == "0.0.0.0"
  SetRegView 64
  ReadRegStr $0 HKLM "${WVKEY}" "pv"
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
   ReadRegStr $0 HKCU "${WVKEY}" "pv"
  ${EndIf}
 ${EndIf}
 SetRegView 64
FunctionEnd

Section
 Call HasWebView
 ${If} $0 == ""
 ${OrIf} $0 == "0.0.0.0"
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "MicrosoftEdgeWebview2Setup.exe"
  DetailPrint "Установка Microsoft Edge WebView2 Runtime"
  ExecWait '"$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe" /silent /install'
  Call HasWebView
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
   MessageBox MB_ICONSTOP "Не удалось установить WebView2 Runtime. Проверьте подключение к интернету, установите WebView2 Runtime с сайта Microsoft и повторите установку."
   SetErrorLevel 1
   Abort
  ${EndIf}
 ${EndIf}
 SetOutPath "$INSTDIR"
 File "ReleLab.exe"
 File "THIRD-PARTY.txt"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateDirectory "$SMPROGRAMS\РелеЛаб"
 CreateShortCut "$SMPROGRAMS\РелеЛаб\РелеЛаб.lnk" "$INSTDIR\ReleLab.exe"
 WriteRegStr HKCU "Software\ReleLab" "InstallDir" "$INSTDIR"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ReleLab" "DisplayName" "РелеЛаб"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ReleLab" "DisplayVersion" "${RELEASE_VERSION}"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ReleLab" "DisplayIcon" "$INSTDIR\ReleLab.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ReleLab" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ReleLab" "NoModify" 1
 WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ReleLab" "NoRepair" 1
 WriteRegStr HKCU "Software\Classes\ReleLab.Scheme" "" "Схема РелеЛаб"
 WriteRegStr HKCU "Software\Classes\ReleLab.Scheme\DefaultIcon" "" "$INSTDIR\ReleLab.exe,0"
 WriteRegStr HKCU "Software\Classes\ReleLab.Scheme\shell\open\command" "" '"$INSTDIR\ReleLab.exe" "%1"'
 WriteRegStr HKCU "Software\Classes\.relelab\OpenWithProgids" "ReleLab.Scheme" ""
 ReadRegStr $0 HKCU "Software\Classes\.relelab" ""
 ${If} $0 == ""
  WriteRegStr HKCU "Software\Classes\.relelab" "" "ReleLab.Scheme"
 ${EndIf}
 System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section "Uninstall"
 SetRegView 64
 Delete "$SMPROGRAMS\РелеЛаб\РелеЛаб.lnk"
 RMDir "$SMPROGRAMS\РелеЛаб"
 Delete "$INSTDIR\ReleLab.exe"
 Delete "$INSTDIR\THIRD-PARTY.txt"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
 DeleteRegKey HKCU "Software\ReleLab"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ReleLab"
 DeleteRegKey HKCU "Software\Classes\ReleLab.Scheme"
 DeleteRegValue HKCU "Software\Classes\.relelab\OpenWithProgids" "ReleLab.Scheme"
 DeleteRegKey /ifempty HKCU "Software\Classes\.relelab\OpenWithProgids"
 ReadRegStr $0 HKCU "Software\Classes\.relelab" ""
 ${If} $0 == "ReleLab.Scheme"
  DeleteRegValue HKCU "Software\Classes\.relelab" ""
 ${EndIf}
 DeleteRegKey /ifempty HKCU "Software\Classes\.relelab"
 System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
