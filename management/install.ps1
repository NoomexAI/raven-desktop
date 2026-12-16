& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'

    $diagnostics = [System.Collections.Generic.List[string]]::new()
    $stage = 'Initialization'
    $outputDirectory = $null
    $buildDirectory = $null
    $previousEnvironment = @{}
    $warnings = [System.Collections.Generic.List[string]]::new()
    $result = $null
    $steps = [System.Collections.Concurrent.ConcurrentQueue[string]]::new()
    $finished = [System.Threading.ManualResetEventSlim]::new($false)
    $spinnerRunspace = $null
    $spinner = $null
    $animation = $null

    function Write-InstallLog([string]$Message) {
        $line = '[{0:yyyy-MM-dd HH:mm:ss zzz}] {1}' -f (Get-Date), $Message
        $diagnostics.Add($line)
    }

    function Write-BuildStep([string]$Title) {
        Write-InstallLog $Title
        if ($animation) { $steps.Enqueue($Title) }
        else { Write-Host $Title }
    }

    function Invoke-BuildNpm([string[]]$NpmArguments) {
        # Windows PowerShell can turn redirected native stderr into non-terminating errors.
        $ErrorActionPreference = 'Continue'
        $PSNativeCommandUseErrorActionPreference = $false
        Write-InstallLog "Running npm $($NpmArguments -join ' ')"
        $previousEncoding = [Console]::OutputEncoding
        try {
            # npm and Electron Builder emit UTF-8 even in a legacy Windows console.
            [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
            & $node $npm @NpmArguments 2>&1 | ForEach-Object { Write-InstallLog ([string]$_) }
            $exitCode = $LASTEXITCODE
        } finally {
            [Console]::OutputEncoding = $previousEncoding
        }
        if ($exitCode -ne 0) {
            throw "npm $($NpmArguments -join ' ') failed (exit code $exitCode)."
        }
    }

    try {
        if ($Host.Name -eq 'ConsoleHost' -and ![Console]::IsOutputRedirected -and [Console]::WindowWidth -ge 50) {
            try {
                # The build can block while downloading or compressing. Keep the renderer on its own runspace.
                $spinnerRunspace = [RunspaceFactory]::CreateRunspace($Host)
                $spinnerRunspace.Open()
                $spinner = [PowerShell]::Create()
                $spinner.Runspace = $spinnerRunspace
                [void]$spinner.AddScript({
                    param($steps, $finished)
                    $frames = [char[]]@(0x280B, 0x2819, 0x2839, 0x2838, 0x283C, 0x2834, 0x2826, 0x2827, 0x2807, 0x280F)
                    $frame = 0
                    $title = ''
                    $next = ''
                    while ($true) {
                        $isFinished = $finished.IsSet
                        while ($steps.TryDequeue([ref]$next)) {
                            if ($title) { $Host.UI.WriteLine("`r  $title") }
                            $title = $next
                        }
                        if ($isFinished) { break }
                        if ($title) {
                            $Host.UI.Write("`r$($frames[$frame]) $title")
                            $frame = ($frame + 1) % $frames.Length
                        }
                        [void]$finished.Wait(90)
                    }
                    if ($title) { $Host.UI.WriteLine("`r  $title") }
                }).AddArgument($steps).AddArgument($finished)
                $animation = $spinner.BeginInvoke()
            } catch {
                Write-InstallLog "Could not start the progress indicator. $($_.Exception.Message)"
            }
        }

        $location = Get-Location
        if ($location.Provider.Name -ne 'FileSystem') {
            throw 'Change to the folder where you want the Raven ZIP before running this script.'
        }
        $outputDirectory = (Get-Item -LiteralPath $location.ProviderPath).FullName
        Write-InstallLog "Output folder $outputDirectory"
        Write-InstallLog "PowerShell $($PSVersionTable.PSVersion) on $([Environment]::OSVersion)"
        Write-BuildStep 'Preparing the Raven build'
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
        Write-InstallLog "Temporary build folder $buildDirectory"

        $stage = 'Node.js download'
        $nodeFolder = "node-v$nodeVersion-win-$architecture"
        $nodeArchive = Join-Path $buildDirectory "$nodeFolder.zip"
        Write-BuildStep "Downloading Node.js $nodeVersion ($architecture)"
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 600 -OutFile $nodeArchive `
            -Uri "https://nodejs.org/dist/v$nodeVersion/$nodeFolder.zip"
        $stage = 'Node.js checksum verification'
        $hash = (Get-FileHash -LiteralPath $nodeArchive -Algorithm SHA256).Hash
        Write-InstallLog "Node.js archive SHA-256 $hash"
        if ($hash -ne $nodeHashes[$architecture]) {
            throw 'The Node.js archive failed SHA-256 verification.'
        }
        $stage = 'Node.js extraction'
        Write-BuildStep 'Extracting Node.js'
        # Extract directly so PowerShell's archive progress panel cannot overlap the spinner.
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::ExtractToDirectory($nodeArchive, $buildDirectory)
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
        Write-BuildStep 'Downloading Raven source'
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 600 -OutFile $archive `
            -Uri 'https://codeload.github.com/NoomexAI/raven-desktop/zip/refs/heads/main'
        $stage = 'Raven source extraction'
        Write-BuildStep 'Extracting Raven source'
        [IO.Compression.ZipFile]::ExtractToDirectory($archive, $buildDirectory)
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
            Write-BuildStep 'Installing build dependencies'
            Invoke-BuildNpm -NpmArguments @('ci')
            $stage = 'Electron packaging'
            Write-BuildStep 'Building the Raven ZIP'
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
        $result = "Raven ZIP saved to $output"
        Write-InstallLog $result
    } catch {
        $result = "Build failed during $stage."
        Write-InstallLog $result
        Write-InstallLog $_.Exception.ToString()
        Write-InstallLog "Error ID $($_.FullyQualifiedErrorId)"
        Write-InstallLog $_.InvocationInfo.PositionMessage
        Write-InstallLog $_.ScriptStackTrace
        throw
    } finally {
        foreach ($variable in $previousEnvironment.Keys) {
            try {
                [Environment]::SetEnvironmentVariable($variable, $previousEnvironment[$variable], 'Process')
            } catch {
                $warning = "Could not restore $variable. $($_.Exception.Message)"
                Write-InstallLog $warning
                $warnings.Add($warning)
            }
        }

        if ($buildDirectory) {
            Write-BuildStep 'Cleaning up the build folder'
            try {
                $created = Get-Item -LiteralPath $buildDirectory -Force
                if (!$created.PSIsContainer -or $created.Name -ne $buildName -or
                    $created.Parent.FullName -ne $outputDirectory -or
                    ($created.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                    throw 'The build directory no longer points to the directory created by this script.'
                }
                Remove-Item -LiteralPath $created.FullName -Recurse -Force
                Write-InstallLog 'Temporary build folder removed.'
            } catch {
                $warning = "Could not clean up $buildDirectory. $($_.Exception.Message)"
                Write-InstallLog $warning
                $warnings.Add($warning)
            }
        }

        $finished.Set()
        try {
            if ($animation) { [void]$spinner.EndInvoke($animation) }
        } catch {
            Write-InstallLog "Could not finish the progress indicator. $($_.Exception.Message)"
        } finally {
            if ($spinner) { $spinner.Dispose() }
            if ($spinnerRunspace) { $spinnerRunspace.Dispose() }
            $finished.Dispose()
        }
        if ($result) { Write-Host $result }
        foreach ($warning in $warnings) { Write-Warning $warning -WarningAction Continue }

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
