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
Source: "{#PublishDirectory}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\A2Ez.exe"
Name: "{group}\Uninstall {#AppName}"; Filename: "{uninstallexe}"

[Run]
Filename: "{app}\A2Ez.exe"; Description: "Open {#AppName}"; Flags: nowait postinstall skipifsilent
