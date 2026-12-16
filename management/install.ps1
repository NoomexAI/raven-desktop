& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'

    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
        throw 'Run this build script in PowerShell on Windows.'
    }

    $location = Get-Location
    if ($location.Provider.Name -ne 'FileSystem') {
        throw 'Change to the folder where you want the Raven ZIP before running this script.'
    }
    $outputDirectory = (Get-Item -LiteralPath $location.ProviderPath).FullName

    $architecture = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString().ToLowerInvariant()
    $nodeVersion = '24.24.0'
    $nodeHashes = @{
        x64   = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
        arm64 = 'e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f'
    }
    if (!$nodeHashes.ContainsKey($architecture)) {
        throw "Raven requires Windows x64 or ARM64. Detected architecture: $architecture."
    }

    $buildName = '.raven-build-' + [Guid]::NewGuid().ToString('N').Substring(0, 12)
    $buildDirectory = (New-Item -ItemType Directory -Path (Join-Path $outputDirectory $buildName)).FullName
    $previousEnvironment = @{}

    try {
        $nodeFolder = "node-v$nodeVersion-win-$architecture"
        $nodeArchive = Join-Path $buildDirectory "$nodeFolder.zip"
        Write-Host "Downloading portable Node.js $nodeVersion ($architecture)..."
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 600 -OutFile $nodeArchive `
            -Uri "https://nodejs.org/dist/v$nodeVersion/$nodeFolder.zip"
        if ((Get-FileHash -LiteralPath $nodeArchive -Algorithm SHA256).Hash -ne $nodeHashes[$architecture]) {
            throw 'The Node.js archive failed SHA-256 verification.'
        }
        Expand-Archive -LiteralPath $nodeArchive -DestinationPath $buildDirectory
        $nodeDirectory = Join-Path $buildDirectory $nodeFolder
        $node = Join-Path $nodeDirectory 'node.exe'
        $npm = Join-Path $nodeDirectory 'node_modules/npm/bin/npm-cli.js'

        $archive = Join-Path $buildDirectory 'source.zip'
        Write-Host 'Downloading Raven source from the main branch...'
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 600 -OutFile $archive `
            -Uri 'https://codeload.github.com/NoomexAI/raven-desktop/zip/refs/heads/main'
        Expand-Archive -LiteralPath $archive -DestinationPath $buildDirectory
        $sourceDirectory = Join-Path $buildDirectory 'src'
        [IO.Directory]::Move((Join-Path $buildDirectory 'raven-desktop-main'), $sourceDirectory)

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
            Write-Host 'Installing Raven build dependencies...'
            & $node $npm ci
            if ($LASTEXITCODE -ne 0) { throw "npm ci failed (exit code $LASTEXITCODE)." }

            Write-Host 'Building the Raven ZIP...'
            & $node $npm run package
            if ($LASTEXITCODE -ne 0) { throw "npm run package failed (exit code $LASTEXITCODE)." }
        } finally {
            Pop-Location
        }

        $dist = Join-Path $sourceDirectory 'dist'
        $packages = @(Get-ChildItem -LiteralPath $dist -File -Filter "raven-desktop-*-win-$architecture-*.zip")
        if ($packages.Count -ne 1 -or $packages[0].Length -eq 0) {
            throw 'Expected one Raven ZIP from the packaging command.'
        }
        $output = Join-Path $outputDirectory $packages[0].Name
        [IO.File]::Move($packages[0].FullName, $output)
        Write-Host "Raven ZIP saved to $output"
    } finally {
        foreach ($variable in $previousEnvironment.Keys) {
            [Environment]::SetEnvironmentVariable($variable, $previousEnvironment[$variable], 'Process')
        }

        try {
            $created = Get-Item -LiteralPath $buildDirectory -Force
            if (!$created.PSIsContainer -or $created.Name -ne $buildName -or
                $created.Parent.FullName -ne $outputDirectory -or
                ($created.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                throw 'The build directory no longer points to the directory created by this script.'
            }
            Remove-Item -LiteralPath $created.FullName -Recurse -Force
        } catch {
            Write-Warning "Could not clean up $buildDirectory. $($_.Exception.Message)"
        }
    }
}
