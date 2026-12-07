$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

function Assert-GuideIcon($file) {
    $actual = if ([IO.Path]::GetExtension($file) -ieq '.ico') {
        [System.Drawing.Icon]::new($file)
    } else {
        [System.Drawing.Icon]::ExtractAssociatedIcon($file)
    }
    if (!$actual) { throw "No icon was found in $file" }
    $expected = [System.Drawing.Icon]::new((Resolve-Path '.generated/icon.ico').Path, $actual.Size)
    $actualBitmap = $actual.ToBitmap()
    $expectedBitmap = $expected.ToBitmap()
    try {
        $matched = 0
        for ($y = 0; $y -lt $actual.Height; $y++) {
            for ($x = 0; $x -lt $actual.Width; $x++) {
                $a = $actualBitmap.GetPixel($x, $y)
                $e = $expectedBitmap.GetPixel($x, $y)
                if (($a.A -eq 0 -and $e.A -eq 0) -or
                    ([Math]::Abs($a.A - $e.A) -lt 24 -and
                     [Math]::Abs($a.R - $e.R) -lt 24 -and
                     [Math]::Abs($a.G - $e.G) -lt 24 -and
                     [Math]::Abs($a.B - $e.B) -lt 24)) {
                    $matched++
                }
            }
        }
        if ($matched -lt $actual.Width * $actual.Height * 0.8) {
            throw "The icon in $file differs from the guide icon"
        }
    } finally {
        $actualBitmap.Dispose()
        $expectedBitmap.Dispose()
        $actual.Dispose()
        $expected.Dispose()
    }
}

function Invoke-Installer($file, $arguments, $expected = 0) {
    $process = Start-Process -FilePath $file -ArgumentList $arguments -PassThru
    if (!$process.WaitForExit(90000)) {
        Stop-Process -Id $process.Id -Force
        throw "Installer timed out: $file"
    }
    if ($process.ExitCode -ne $expected) {
        throw "Installer returned $($process.ExitCode), expected $expected"
    }
}

$setup = @(Get-ChildItem 'out/packages' -Filter '*.Setup.exe')
if ($setup.Count -ne 1) { throw 'Expected one NSIS installer' }
Assert-GuideIcon $setup[0].FullName

# Use the last published Squirrel installer, verified against its GitHub release digest.
$legacyInstaller = Join-Path $env:RUNNER_TEMP 'foodguide-squirrel.exe'
$legacyUrl = 'https://github.com/bluehexagons/foodguide-app/releases/download/v1.2.7-app.3/foodguide-app-1.2.7-app.3.Setup.exe'
Invoke-WebRequest -Uri $legacyUrl -OutFile $legacyInstaller
$legacyHash = '348cbb4a9805df7af354da50931c522c1510dd675fb0bd0cdc7c412e1f996751'
if ((Get-FileHash $legacyInstaller -Algorithm SHA256).Hash -ine $legacyHash) {
    throw 'Unexpected legacy installer SHA-256'
}

Invoke-Installer $legacyInstaller '--silent'
$legacyRoot = Join-Path $env:LOCALAPPDATA 'foodguide_app'
$legacyUpdater = Join-Path $legacyRoot 'Update.exe'
$legacyExe = Get-ChildItem $legacyRoot -Directory -Filter 'app-*' |
    ForEach-Object { Get-ChildItem $_.FullName -Filter 'foodguide-app.exe' } |
    Select-Object -First 1
if (!$legacyExe) { throw 'The legacy installation did not complete' }

$profile = Join-Path $env:APPDATA 'foodguide-app'
$layout = Join-Path $profile 'window-layout.json'
New-Item -ItemType Directory -Path $profile -Force | Out-Null
Set-Content $layout '{"bounds":{"x":20,"y":30,"width":840,"height":680},"zoomFactor":1,"maximized":false}'
$profileHash = (Get-FileHash $layout).Hash
Invoke-Installer $setup[0].FullName '/S' 2
Invoke-Installer $legacyUpdater '--uninstall'
Invoke-Installer $setup[0].FullName '/S'
if ((Get-FileHash $layout).Hash -ne $profileHash) { throw 'The desktop update changed the existing profile' }

$programs = [Environment]::GetFolderPath([Environment+SpecialFolder]::Programs)
$shortcuts = @(Get-ChildItem $programs -Recurse -Filter 'foodguide-app.lnk')
if ($shortcuts.Count -ne 1) { throw 'Expected one Food Guide Start menu shortcut after the update' }
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcuts[0].FullName)
$iconPath = [Environment]::ExpandEnvironmentVariables(($shortcut.IconLocation -split ',')[0].Trim('"'))
if (!$iconPath -or !(Test-Path -LiteralPath $iconPath -PathType Leaf)) {
    throw 'The Start menu shortcut does not point to an installed application icon'
}
if ($shortcut.TargetPath.StartsWith($legacyRoot + '\', [StringComparison]::OrdinalIgnoreCase)) {
    throw 'The Start menu shortcut still points to the legacy installation'
}
Assert-GuideIcon $iconPath
Assert-GuideIcon $shortcut.TargetPath
$app = Start-Process -FilePath $shortcut.TargetPath -PassThru
try {
    for ($i = 0; $i -lt 45 -and !$app.HasExited; $i++) {
        $app.Refresh()
        if ($app.MainWindowHandle) { break }
        Start-Sleep -Seconds 1
    }
    if (!$app.MainWindowHandle) { throw 'The installed Food Guide did not open' }
} finally {
    if (!$app.HasExited) { $app.CloseMainWindow() | Out-Null }
}
Write-Host 'Verified the legacy upgrade, its saved profile, and the installer, executable, and Start menu icons.'
