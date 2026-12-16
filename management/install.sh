#!/bin/sh

raven_build() (
    set -eu

    output_dir=$(pwd -P)
    log_file=$output_dir/installation.log
    if ! build_dir=$(mktemp -d "${output_dir%/}/.raven-build-XXXXXXXX" 2>&1); then
        printf 'Could not create a temporary build folder. %s\n' "$build_dir" >&2
        printf 'Could not create a temporary build folder. %s\n' "$build_dir" >> "$log_file" || :
        exit 1
    fi
    build_log=$build_dir/build.log
    stage='Preparing the Raven build'
    worker_pid=''
    archive=''
    animate=false
    if [ -t 1 ] && [ "${TERM:-dumb}" != dumb ]; then
        animate=true
    fi

    log() {
        printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S %z')" "$*" >> "$build_log"
    }

    finish() {
        status=$?
        trap - 0 HUP INT TERM
        if [ -n "$worker_pid" ]; then
            kill "$worker_pid" 2>/dev/null || :
            wait "$worker_pid" 2>/dev/null || :
            printf '\r  %s\n' "$stage"
        fi
        if [ "$status" -ne 0 ]; then
            printf 'Build failed during %s (exit code %s).\n' "$stage" "$status" >&2
            log "Build failed during $stage (exit code $status)." || :
        fi

        printf 'Cleaning up the build folder\n'
        cd "$output_dir" || :
        log 'Cleaning up the build folder' || :
        if cat "$build_log" >> "$log_file"; then
            log_saved=true
        else
            log_saved=false
        fi

        cleanup_error=''
        resolved_dir=$(CDPATH= cd -P "$build_dir" 2>/dev/null && pwd -P) || resolved_dir=''
        if [ "$resolved_dir" = "$build_dir" ] && [ "${build_dir%/*}" = "${output_dir%/}" ] &&
            cleanup_error=$(rm -rf "$build_dir" 2>&1); then
            cleanup_result='Temporary build folder removed.'
        else
            cleanup_result="Could not clean up $build_dir. $cleanup_error"
            printf '%s\n' "$cleanup_result" >&2
        fi
        if [ "$status" -eq 0 ]; then
            printf 'Raven ZIP saved to %s\n' "$archive"
        fi
        if [ "$log_saved" = true ]; then
            printf '%s\n\n' "$cleanup_result" >> "$log_file" || :
            printf 'Installation log saved to %s\n' "$log_file"
        else
            printf 'Could not save %s.\n' "$log_file" >&2
        fi
        exit "$status"
    }

    run_step() {
        stage=$1
        shift
        log "$stage"
        if [ "$animate" = false ]; then
            printf '%s\n' "$stage"
            "$@" </dev/null >> "$build_log" 2>&1
            return
        fi

        "$@" </dev/null >> "$build_log" 2>&1 &
        worker_pid=$!
        while kill -0 "$worker_pid" 2>/dev/null; do
            for frame in ⠋ ⠙ ⠹ ⠸ ⠼ ⠴ ⠦ ⠧ ⠇ ⠏; do
                kill -0 "$worker_pid" 2>/dev/null || break
                printf '\r%s %s' "$frame" "$stage"
                sleep 0.09
            done
        done
        printf '\r  %s\n' "$stage"
        step_status=0
        wait "$worker_pid" || step_status=$?
        worker_pid=''
        return "$step_status"
    }

    verify_node() {
        if command -v sha256sum >/dev/null 2>&1; then
            checksum=$(sha256sum < "$node_archive")
        elif command -v shasum >/dev/null 2>&1; then
            checksum=$(shasum -a 256 < "$node_archive")
        else
            printf 'Install sha256sum or shasum to verify Node.js.\n' >&2
            return 1
        fi
        printf 'Node.js archive SHA-256 %s\n' "${checksum%% *}"
        if [ "${checksum%% *}" != "$node_hash" ]; then
            printf 'The Node.js archive failed SHA-256 verification.\n' >&2
            return 1
        fi
        tar -xzf "$node_archive" -C "$build_dir"
    }

    trap finish 0
    trap 'exit 130' INT
    trap 'exit 143' HUP TERM
    log "Output folder $output_dir"
    log "Host $(uname -srm)"
    printf '%s\n' "$stage"

    case $(uname -s) in
        Darwin) platform=darwin; target=mac ;;
        Linux) platform=linux; target=linux ;;
        *) log 'Run this script on macOS or Linux.'; exit 1 ;;
    esac
    machine=$(uname -m)
    if [ "$platform" = darwin ] && [ "$machine" = x86_64 ] &&
        [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ]; then
        machine=arm64
    fi
    case $machine in
        x86_64|amd64) architecture=x64 ;;
        aarch64|arm64) architecture=arm64 ;;
        *) log "Unsupported CPU architecture $machine"; exit 1 ;;
    esac

    node_version=24.24.0
    case $platform-$architecture in
        darwin-x64) node_hash=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272 ;;
        darwin-arm64) node_hash=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14 ;;
        linux-x64) node_hash=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937 ;;
        linux-arm64) node_hash=b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8 ;;
    esac
    node_name=node-v$node_version-$platform-$architecture
    node_dir=$build_dir/$node_name
    node_archive=$build_dir/$node_name.tar.gz
    run_step "Downloading Node.js $node_version ($architecture)" \
        curl -fsSL --retry 2 --connect-timeout 15 --max-time 600 \
        -o "$node_archive" "https://nodejs.org/dist/v$node_version/$node_name.tar.gz"
    run_step 'Verifying and extracting Node.js' verify_node

    source_archive=$build_dir/source.tar.gz
    source_dir=$build_dir/raven-desktop-main
    run_step 'Downloading Raven source' curl -fsSL --retry 2 --connect-timeout 15 --max-time 600 \
        -o "$source_archive" https://codeload.github.com/NoomexAI/raven-desktop/tar.gz/refs/heads/main
    run_step 'Extracting Raven source' tar -xzf "$source_archive" -C "$build_dir"

    stage='Setting up the build environment'
    mkdir "$build_dir/temp" 2>> "$build_log"
    export PATH="$node_dir/bin:$PATH"
    export TMPDIR="$build_dir/temp" TMP="$build_dir/temp" TEMP="$build_dir/temp"
    export npm_config_cache="$build_dir/npm-cache"
    export ELECTRON_CACHE="$build_dir/electron-cache"
    export ELECTRON_BUILDER_CACHE="$build_dir/builder-cache"
    CDPATH= cd "$source_dir/raven-ui" 2>> "$build_log"

    npm=$node_dir/lib/node_modules/npm/bin/npm-cli.js
    run_step 'Installing build dependencies' "$node_dir/bin/node" "$npm" ci
    run_step 'Building the Raven ZIP' "$node_dir/bin/node" "$npm" run package

    stage='Saving the ZIP'
    set -- "$source_dir"/dist/raven-desktop-*-"$target-$architecture"-*.zip
    if [ "$#" -ne 1 ] || [ ! -f "$1" ] || [ ! -s "$1" ]; then
        log 'Expected one nonempty Raven ZIP from the packaging command.'
        exit 1
    fi
    archive=$output_dir/${1##*/}
    if [ -e "$archive" ] || [ -L "$archive" ]; then
        log "The destination already exists at $archive"
        exit 1
    fi
    mv -n "$1" "$archive" 2>> "$build_log"
    if [ -e "$1" ]; then
        log "Could not move the Raven ZIP to $archive"
        exit 1
    fi
    log "Raven ZIP saved to $archive"
)

raven_build
