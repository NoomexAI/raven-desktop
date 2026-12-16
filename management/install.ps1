& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'

    $diagnostics = [System.Collections.Generic.List[string]]::new()
    $stage = 'Initialization'
    $outputDirectory = $null
    $buildDirectory = $null
    $previousEnvironment = @{}

    function Write-InstallLog([string]$Message, [switch]$LogOnly) {
        $line = '[{0:yyyy-MM-dd HH:mm:ss zzz}] {1}' -f (Get-Date), $Message
        $diagnostics.Add($line)
        if (!$LogOnly) { Write-Host $line }
    }

    function Invoke-BuildNpm([string[]]$NpmArguments) {
        # Windows PowerShell can turn redirected native stderr into non-terminating errors.
        $ErrorActionPreference = 'Continue'
        $PSNativeCommandUseErrorActionPreference = $false
        Write-InstallLog "Running npm $($NpmArguments -join ' ')"
        & $node $npm @NpmArguments 2>&1 | ForEach-Object { Write-InstallLog ([string]$_) }
        if ($LASTEXITCODE -ne 0) {
            throw "npm $($NpmArguments -join ' ') failed (exit code $LASTEXITCODE)."
        }
    }

    try {
        $location = Get-Location
        if ($location.Provider.Name -ne 'FileSystem') {
            throw 'Change to the folder where you want the Raven ZIP before running this script.'
        }
        $outputDirectory = (Get-Item -LiteralPath $location.ProviderPath).FullName
        Write-InstallLog "Starting Raven build in $outputDirectory"
        Write-InstallLog "PowerShell $($PSVersionTable.PSVersion) on $([Environment]::OSVersion)" -LogOnly
        if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
            throw 'Run this build script in PowerShell on Windows.'
        }

        $stage = 'Architecture detection'
        # PSReadLine 2.0 can expose a RuntimeInformation type without OSArchitecture.
        $osArchitecture = [System.Runtime.InteropServices.RuntimeInformation, mscorlib]::OSArchitecture
        $architecture = ([string]$osArchitecture).ToLowerInvariant()
        $nodeVersion = '24.24.0'
        $nodeHashes = @{
            x64   = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
            arm64 = 'e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f'
        }
        if (!$nodeHashes.ContainsKey($architecture)) {
            throw "Raven requires Windows x64 or ARM64. Detected architecture: $architecture."
        }

        $stage = 'Workspace creation'
        $buildName = '.raven-build-' + [Guid]::NewGuid().ToString('N').Substring(0, 12)
        $buildDirectory = (New-Item -ItemType Directory -Path (Join-Path $outputDirectory $buildName)).FullName
        Write-InstallLog "Temporary build folder $buildDirectory" -LogOnly

        $stage = 'Node.js download'
        $nodeFolder = "node-v$nodeVersion-win-$architecture"
        $nodeArchive = Join-Path $buildDirectory "$nodeFolder.zip"
        Write-InstallLog "Downloading portable Node.js $nodeVersion ($architecture)..."
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 600 -OutFile $nodeArchive `
            -Uri "https://nodejs.org/dist/v$nodeVersion/$nodeFolder.zip"
        $stage = 'Node.js checksum verification'
        $hash = (Get-FileHash -LiteralPath $nodeArchive -Algorithm SHA256).Hash
        Write-InstallLog "Node.js archive SHA-256 $hash" -LogOnly
        if ($hash -ne $nodeHashes[$architecture]) {
            throw 'The Node.js archive failed SHA-256 verification.'
        }
        $stage = 'Node.js extraction'
        Expand-Archive -LiteralPath $nodeArchive -DestinationPath $buildDirectory
        $nodeDirectory = Join-Path $buildDirectory $nodeFolder
        $node = Join-Path $nodeDirectory 'node.exe'
        $npm = Join-Path $nodeDirectory 'node_modules/npm/bin/npm-cli.js'
        foreach ($file in @($node, $npm)) {
            if (!(Test-Path -LiteralPath $file -PathType Leaf)) {
                throw "The Node.js archive did not contain $file."
            }
        }

        $stage = 'Raven source download'
        $archive = Join-Path $buildDirectory 'source.zip'
        Write-InstallLog 'Downloading Raven source from the main branch...'
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 600 -OutFile $archive `
            -Uri 'https://codeload.github.com/NoomexAI/raven-desktop/zip/refs/heads/main'
        $stage = 'Raven source extraction'
        Expand-Archive -LiteralPath $archive -DestinationPath $buildDirectory
        $sourceDirectory = Join-Path $buildDirectory 'src'
        [IO.Directory]::Move((Join-Path $buildDirectory 'raven-desktop-main'), $sourceDirectory)

        $stage = 'Build environment setup'
        $tempDirectory = (New-Item -ItemType Directory -Path (Join-Path $buildDirectory 'temp')).FullName
        $buildEnvironment = @{
            PATH                   = "$nodeDirectory;$env:PATH"
            TEMP                   = $tempDirectory
            TMP                    = $tempDirectory
            TMPDIR                 = $tempDirectory
            npm_config_cache       = Join-Path $buildDirectory 'npm-cache'
            ELECTRON_CACHE         = Join-Path $buildDirectory 'electron-cache'
            ELECTRON_BUILDER_CACHE = Join-Path $buildDirectory 'builder-cache'
        }
        foreach ($variable in $buildEnvironment.Keys) {
            $previousEnvironment[$variable] = [Environment]::GetEnvironmentVariable($variable, 'Process')
            [Environment]::SetEnvironmentVariable($variable, $buildEnvironment[$variable], 'Process')
        }

        Push-Location -LiteralPath (Join-Path $sourceDirectory 'raven-ui')
        try {
            $stage = 'npm dependency installation'
            Invoke-BuildNpm -NpmArguments @('ci')
            $stage = 'Electron packaging'
            Invoke-BuildNpm -NpmArguments @('run', 'package')
        } finally {
            Pop-Location
        }

        $stage = 'Saving the ZIP'
        $dist = Join-Path $sourceDirectory 'dist'
        $packages = @(Get-ChildItem -LiteralPath $dist -File -Filter "raven-desktop-*-win-$architecture-*.zip")
        if ($packages.Count -ne 1 -or $packages[0].Length -eq 0) {
            throw 'Expected one Raven ZIP from the packaging command.'
        }
        $output = Join-Path $outputDirectory $packages[0].Name
        [IO.File]::Move($packages[0].FullName, $output)
        Write-InstallLog "Raven ZIP saved to $output"
    } catch {
        Write-InstallLog "Build failed during $stage."
        Write-InstallLog $_.Exception.ToString() -LogOnly
        Write-InstallLog "Error ID $($_.FullyQualifiedErrorId)" -LogOnly
        Write-InstallLog $_.InvocationInfo.PositionMessage -LogOnly
        Write-InstallLog $_.ScriptStackTrace -LogOnly
        throw
    } finally {
        foreach ($variable in $previousEnvironment.Keys) {
            try {
                [Environment]::SetEnvironmentVariable($variable, $previousEnvironment[$variable], 'Process')
            } catch {
                $warning = "Could not restore $variable. $($_.Exception.Message)"
                Write-InstallLog $warning -LogOnly
                Write-Warning $warning -WarningAction Continue
            }
        }

        if ($buildDirectory) {
            try {
                $created = Get-Item -LiteralPath $buildDirectory -Force
                if (!$created.PSIsContainer -or $created.Name -ne $buildName -or
                    $created.Parent.FullName -ne $outputDirectory -or
                    ($created.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                    throw 'The build directory no longer points to the directory created by this script.'
                }
                Remove-Item -LiteralPath $created.FullName -Recurse -Force
                Write-InstallLog 'Temporary build folder removed.' -LogOnly
            } catch {
                $warning = "Could not clean up $buildDirectory. $($_.Exception.Message)"
                Write-InstallLog $warning -LogOnly
                Write-Warning $warning -WarningAction Continue
            }
        }

        if ($outputDirectory) {
            $logPath = Join-Path $outputDirectory 'installation.log'
            try {
                Add-Content -LiteralPath $logPath -Value ($diagnostics.ToArray() + '') -Encoding UTF8
                Write-Host "Installation log saved to $logPath"
            } catch {
                Write-Warning "Could not save $logPath. $($_.Exception.Message)" -WarningAction Continue
            }
        }
    }
}
