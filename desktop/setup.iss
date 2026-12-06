#define AppName "A2Ez Live Overlay"

[Setup]
AppId=A2Ez.LiveOverlay
AppName={#AppName}
AppVersion={#BuildVersion}
AppPublisher=A2Ez
DefaultDirName={localappdata}\Programs\A2Ez
DefaultGroupName={#AppName}
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#OutputDirectory}
OutputBaseFilename=A2Ez-Setup-{#BuildVersion}-x64
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
UninstallDisplayIcon={app}\A2Ez.exe
CloseApplications=yes

[Files]
Source: "{#WebViewBootstrapper}"; DestName: "MicrosoftEdgeWebview2Setup.exe"; Flags: dontcopy
Source: "{#PublishDirectory}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\A2Ez.exe"
Name: "{userdesktop}\{#AppName}"; Filename: "{app}\A2Ez.exe"; Tasks: desktopicon
Name: "{group}\Uninstall {#AppName}"; Filename: "{uninstallexe}"

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"

[Run]
Filename: "{app}\A2Ez.exe"; Description: "Open {#AppName}"; Flags: nowait postinstall skipifsilent

[Code]
const
  WebViewKey = 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';

function HasRuntimeAt(RootKey: Integer): Boolean;
var
  Version: String;
begin
  Result := RegQueryStringValue(RootKey, WebViewKey, 'pv', Version) and
    (Version <> '') and (Version <> '0.0.0.0');
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
begin
  Result := '';
  if HasRuntimeAt(HKLM32) or HasRuntimeAt(HKCU) then
    Exit;

  ExtractTemporaryFile('MicrosoftEdgeWebview2Setup.exe');
  if not Exec(ExpandConstant('{tmp}\MicrosoftEdgeWebview2Setup.exe'), '/silent /install', '',
      SW_HIDE, ewWaitUntilTerminated, Code) then
    Result := 'Setup could not start the Microsoft Edge WebView2 Runtime installer.'
  else if (Code <> 0) and not (HasRuntimeAt(HKLM32) or HasRuntimeAt(HKCU)) then
    Result := 'Setup could not install the Microsoft Edge WebView2 Runtime. Check your internet connection and run Setup again.';
end;
