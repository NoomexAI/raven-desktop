"""Desktop pack storage. Standard library only; never imports or starts RAVEN.

Data commands run only after Electron has stopped its owned backend process.
The manifest allows knowledge and conversation resources, timeline layouts,
custom themes, and explicit JSON attachments.
"""
from pathlib import Path, PurePosixPath
from importlib.metadata import version
from datetime import datetime, timezone
from contextlib import closing
import hashlib
import json
import os
import re
import shutil
import sqlite3
import stat
import sys
import tempfile
import uuid
import zipfile

MAX_BYTES = 8 * 1024 ** 3
MAX_FILES = 100000
PACK_VERSION = 2
TIMELINES_FILE = 'timelines.json'
MAX_TIMELINE_BYTES = 32 * 1024 ** 2
KINDS = {'knowledges': 'knowledge_base', 'conversations': 'conversations'}
TOKENS = ['background', 'background-soft', 'navigation', 'panel', 'resize-handle',
          'resize-highlight', 'border', 'text']


def require(condition, message):
    if not condition:
        raise ValueError(message)


def safe_part(name):
    require(isinstance(name, str) and 0 < len(name) <= 240 and
            name not in ('.', '..') and not re.search(r'[<>:"/\\|?*\x00-\x1f]', name)
            and not name.endswith((' ', '.')) and
            name.split('.')[0].upper() not in {'CON', 'PRN', 'AUX', 'NUL',
                *('COM' + str(i) for i in range(10)), *('LPT' + str(i) for i in range(10))},
            'The pack contains an unsafe file or resource name.')
    return name


def safe_path(name):
    require(isinstance(name, str) and len(name) < 1500 and
            str(PurePosixPath(name)) == name, 'Invalid archive path.')
    for part in name.split('/'):
        safe_part(part)
    return name


def no_links(path):
    # Junctions/reparse points, as well as symlinks, must not escape app storage.
    for entry in (path, *path.parents):
        if entry.exists() or entry.is_symlink():
            info = entry.lstat()
            require(not stat.S_ISLNK(info.st_mode) and
                    not getattr(info, 'st_file_attributes', 0) & 0x400,
                    'Linked folders or files cannot be packed or replaced.')


def read_json(path):
    require(path.stat().st_size <= 32 * 1024 ** 2, 'A JSON file is too large.')
    return json.loads(path.read_text(encoding='utf-8-sig'))


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def versions():
    return {'raven': version('noomexai-raven'), 'qdrant': version('qdrant-client')}


def validate_resource(root, kind, resource):
    identity = safe_part(resource['id'])
    meta = read_json(root / 'metadata.json')
    if kind == 'knowledges':
        require(meta.get('schema_version') == 1 and meta.get('name') == identity,
                'Unsupported knowledge metadata schema or mismatched name.')
        databases = {'file.sqlite3': (1,)}
        require((root / 'file.sqlite3').is_file(), 'Knowledge database is missing.')
    else:
        require(meta.get('schema_version') == 2 and meta.get('conversation_id') == identity
                and isinstance(meta.get('scope'), dict),
                'Unsupported conversation metadata schema or mismatched ID.')
        require((root / 'messages.sqlite3').is_file(), 'Conversation history is missing.')
        databases = {'messages.sqlite3': (1,), 'activities.sqlite3': (0, 1, 2)}
        if (root / 'preferences.json').exists():
            require(read_json(root / 'preferences.json').get('schema_version') == 1,
                    'Unsupported conversation preferences schema.')
    require((root / 'qdrant' / 'meta.json').is_file(), 'Vector index metadata is missing.')
    read_json(root / 'qdrant' / 'meta.json')
    allowed = {'metadata.json', 'qdrant', *databases}
    if kind == 'conversations':
        allowed.add('preferences.json')
    require(all(p.name in allowed for p in root.iterdir()), 'Unexpected resource files.')
    for file in root.rglob('*'):
        if file.is_file() and file.suffix in ('.sqlite', '.sqlite3'):
            with closing(sqlite3.connect(file.as_uri() + '?mode=ro&immutable=1', uri=True)) as db:
                require(db.execute('PRAGMA quick_check').fetchone()[0] == 'ok',
                        'A packed database is damaged.')
                if file.name in databases and file.parent == root:
                    require(db.execute('PRAGMA user_version').fetchone()[0] in databases[file.name],
                            'Unsupported database schema version.')
                if file.name == 'file.sqlite3' and file.parent == root:
                    tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                    require({'files', 'sections'} <= tables, 'Invalid knowledge database tables.')
                if file.name == 'messages.sqlite3' and file.parent == root:
                    tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                    require({'turns', 'messages', 'context_messages', 'settings'} <= tables,
                            'Invalid conversation database tables.')


def catalog(data):
    result = {}
    for kind, folder in KINDS.items():
        result[kind] = []
        parent = data / folder
        no_links(parent)
        if not parent.exists():
            continue
        for root in sorted(parent.iterdir()):
            no_links(root)
            if not root.is_dir():
                continue
            safe_part(root.name)
            meta = read_json(root / 'metadata.json')
            result[kind].append({'id': root.name, 'label':
                meta.get('name', root.name) if kind == 'knowledges' else
                meta.get('title') or 'Untitled conversation'})
    return result


def snapshot(source, target):
    no_links(source)
    target.mkdir(parents=True)
    for file in sorted(source.rglob('*')):
        no_links(file)
        relative = file.relative_to(source)
        for part in relative.parts:
            safe_part(part)
        if not file.is_file() or file.name == '.lock' or file.name.endswith(('-wal', '-shm', '-journal')):
            continue
        out = target / relative
        out.parent.mkdir(parents=True, exist_ok=True)
        if file.suffix in ('.sqlite', '.sqlite3'):
            with closing(sqlite3.connect(file.as_uri() + '?mode=ro', uri=True)) as src:
                with closing(sqlite3.connect(out)) as dest:
                    src.backup(dest)
                    # Backups can inherit WAL mode. Packs carry standalone databases,
                    # never transient sidecars, and validation must not create them.
                    dest.execute('PRAGMA journal_mode=DELETE')
        else:
            shutil.copyfile(file, out)


def export_pack(args):
    data = Path(args['data']).resolve()
    output = Path(args['output']).resolve()
    no_links(output)
    available = catalog(data)
    validate_themes(args['themes'])
    manifest = {'format': 'raven-pack', 'version': PACK_VERSION, 'createdAt':
        datetime.now(timezone.utc).isoformat(), 'sourceProfile': args['profileName'],
        'versions': versions(), 'knowledges': [], 'conversations': [],
        'themes': args['themes'], 'json': [], 'files': []}
    with tempfile.TemporaryDirectory(dir=args['work']) as temporary:
        stage = Path(temporary)
        for kind, folder in KINDS.items():
            for identity in args[kind]:
                entry = next((x for x in available[kind] if x['id'] == identity), None)
                require(entry is not None, 'The selected data changed. Refresh and try again.')
                target = stage / 'data' / folder / safe_part(identity)
                snapshot(data / folder / identity, target)
                validate_resource(target, kind, entry)
                manifest[kind].append(entry)
        if manifest['conversations']:
            timelines = json.dumps(args['timelines'], ensure_ascii=False, separators=(',', ':')).encode('utf-8')
            require(len(timelines) <= MAX_TIMELINE_BYTES, 'The packed timelines are too large.')
            (stage / TIMELINES_FILE).write_bytes(timelines)
        names = set()
        for item in args['json']:
            source = Path(item).resolve()
            no_links(source)
            require(source.suffix.lower() == '.json', 'Only JSON attachments can be included.')
            read_json(source)
            name = safe_part(source.name)
            stem = source.stem
            suffix = 2
            while name.casefold() in names:
                name = f'{stem} ({suffix}).json'
                suffix += 1
            names.add(name.casefold())
            target = stage / 'json' / name
            target.parent.mkdir(exist_ok=True)
            shutil.copyfile(source, target)
            manifest['json'].append(name)
        for file in sorted(stage.rglob('*')):
            if file.is_file():
                manifest['files'].append({'path': file.relative_to(stage).as_posix(),
                    'size': file.stat().st_size, 'sha256': digest(file)})
        require(len(manifest['files']) <= MAX_FILES and
                sum(x['size'] for x in manifest['files']) <= MAX_BYTES, 'The pack is too large.')
        require(any(manifest[k] for k in (*KINDS, 'themes', 'json')), 'Select something to pack.')
        temp_output = output.with_name(output.name + '.' + uuid.uuid4().hex + '.tmp')
        try:
            with zipfile.ZipFile(temp_output, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
                archive.writestr('manifest.json', json.dumps(manifest, ensure_ascii=False))
                for entry in manifest['files']:
                    archive.write(stage / entry['path'], entry['path'])
            os.replace(temp_output, output)
        finally:
            temp_output.unlink(missing_ok=True)
    return {'path': str(output)}


def validate_themes(themes):
    require(isinstance(themes, list) and len(themes) <= 1000, 'Invalid theme list.')
    names = set()
    for theme in themes:
        require(isinstance(theme, dict) and set(theme) == {'label', 'light', 'dark'} and
                isinstance(theme['label'], str) and 0 < len(theme['label'].strip()) <= 64,
                'Invalid custom theme.')
        key = theme['label'].strip().casefold()
        require(key not in names, 'Duplicate custom theme name.')
        names.add(key)
        for mode in ('light', 'dark'):
            palette = theme[mode]
            require(isinstance(palette, dict) and set(palette) == set(TOKENS) and
                    all(isinstance(c, str) and re.fullmatch(r'#[0-9a-fA-F]{6}', c)
                        for c in palette.values()), 'Invalid theme palette.')


def preview_pack(args):
    stage = Path(args['stage'])
    require(not stage.exists(), 'Preview staging directory already exists.')
    stage.mkdir(parents=True)
    try:
        with zipfile.ZipFile(args['archive']) as archive:
            entries = archive.infolist()
            require(len(entries) <= MAX_FILES + 1, 'Too many files in the pack.')
            names = set()
            total = 0
            for entry in entries:
                safe_path(entry.filename)
                key = entry.filename.casefold()
                require(key not in names and not entry.is_dir() and
                        not stat.S_ISLNK(entry.external_attr >> 16) and not entry.flag_bits & 1,
                        'Duplicate, linked, encrypted or invalid archive entry.')
                names.add(key)
                total += entry.file_size
            require(total <= MAX_BYTES, 'The pack exceeds the 8 GiB unpacked limit.')
            info = archive.getinfo('manifest.json')
            require(info.file_size <= 8 * 1024 ** 2, 'The pack manifest is too large.')
            manifest = json.loads(archive.read(info))
            require(manifest.get('format') == 'raven-pack' and manifest.get('version') == PACK_VERSION,
                    'This is not a supported Raven pack.')
            require(isinstance(manifest.get('sourceProfile'), str) and len(manifest['sourceProfile']) <= 80
                    and isinstance(manifest.get('createdAt'), str) and len(manifest['createdAt']) <= 60,
                    'Invalid pack creation details.')
            datetime.fromisoformat(manifest['createdAt'])
            validate_themes(manifest.get('themes'))
            allowed = set()
            for kind, folder in KINDS.items():
                resources = manifest.get(kind)
                require(isinstance(resources, list) and len(resources) <= 10000, 'Invalid resource list.')
                seen = set()
                for resource in resources:
                    identity = safe_part(resource['id'])
                    require(identity.casefold() not in seen and isinstance(resource['label'], str)
                            and len(resource['label']) <= 1000, 'Duplicate or invalid resource.')
                    seen.add(identity.casefold())
                    allowed.add(f'data/{folder}/{identity}/')
            if manifest['knowledges'] or manifest['conversations']:
                require(manifest.get('versions') == versions(),
                        'Incompatible Raven or vector-store version. Use the same package versions to import data.')
            attachments = manifest.get('json')
            require(isinstance(attachments, list) and len(set(x.casefold() for x in attachments)) == len(attachments),
                    'Duplicate JSON attachment.')
            for name in attachments:
                safe_part(name)
                require(name.lower().endswith('.json'), 'Invalid attachment type.')
            files = manifest.get('files')
            require(isinstance(files, list) and len(files) <= MAX_FILES, 'Invalid file inventory.')
            listed = {'manifest.json'}
            extra_files = {'json/' + name for name in attachments}
            if manifest['conversations']:
                extra_files.add(TIMELINES_FILE)
            for item in files:
                path = safe_path(item['path'])
                require(path not in listed and (any(path.startswith(p) for p in allowed) or
                        path in extra_files), 'Unexpected packed file.')
                listed.add(path)
                entry = archive.getinfo(path)
                if path == TIMELINES_FILE:
                    require(entry.file_size <= MAX_TIMELINE_BYTES, 'The packed timelines are too large.')
                require(type(item['size']) is int and item['size'] == entry.file_size and
                        re.fullmatch(r'[a-f0-9]{64}', item['sha256']), 'Invalid file inventory.')
                target = stage / path
                target.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(entry) as src, target.open('xb') as dest:
                    shutil.copyfileobj(src, dest, 1024 * 1024)
                require(digest(target) == item['sha256'], 'Pack checksum verification failed.')
            require(listed == {e.filename for e in entries}, 'Unlisted files in pack.')
            require(not manifest['conversations'] or TIMELINES_FILE in listed,
                    'The pack is missing its conversation timelines.')
        for kind, folder in KINDS.items():
            for resource in manifest[kind]:
                validate_resource(stage / 'data' / folder / resource['id'], kind, resource)
        for name in attachments:
            read_json(stage / 'json' / name)
        (stage / 'manifest.json').write_text(json.dumps(manifest), encoding='utf-8')
        return {**{k: manifest[k] for k in ('createdAt', 'sourceProfile', 'knowledges', 'conversations', 'themes', 'json')},
                'bytes': total}
    except BaseException:
        shutil.rmtree(stage)
        raise


def conflicts(stage, data):
    manifest = read_json(stage / 'manifest.json')
    require(manifest.get('format') == 'raven-pack' and manifest.get('version') == PACK_VERSION,
            'This is not a supported Raven pack.')
    result = {kind: [] for kind in KINDS}
    for kind, folder in KINDS.items():
        parent = data / folder
        no_links(parent)
        existing = {p.name.casefold(): p.name for p in parent.iterdir()} if parent.exists() else {}
        for resource in manifest[kind]:
            if resource['id'].casefold() in existing:
                result[kind].append(existing[resource['id'].casefold()])
    return result


def apply_pack(args):
    stage = Path(args['stage'])
    data = Path(args['data'])
    backup = Path(args['backup'])
    no_links(data)
    no_links(backup)
    manifest = read_json(stage / 'manifest.json')
    if manifest['knowledges'] or manifest['conversations']:
        require(manifest.get('versions') == versions(), 'The installed package versions changed. Preview the pack again.')
    # Recheck staged files before writing: preview is never permission to bypass validation.
    for item in manifest['files']:
        file = stage / safe_path(item['path'])
        no_links(file)
        require(file.stat().st_size == item['size'] and digest(file) == item['sha256'],
                'Staged pack contents changed. Open the pack again.')
    for kind, folder in KINDS.items():
        for resource in manifest[kind]:
            validate_resource(stage / 'data' / folder / resource['id'], kind, resource)
    collision = conflicts(stage, data)
    require(args['force'] or not any(collision.values()),
            'The target changed or contains conflicts. Review the import again.')
    backup.mkdir(parents=True, exist_ok=False)
    journal = []
    json_folder = None
    def save_journal(state):
        (backup / 'transaction.json').write_text(json.dumps({'state': state, 'changes': journal,
            'jsonFolder': json_folder}, indent=2), encoding='utf-8')
    save_journal('applying')
    try:
        for kind, folder in KINDS.items():
            for resource in manifest[kind]:
                identity = resource['id']
                parent = data / folder
                parent.mkdir(parents=True, exist_ok=True)
                existing = next((p for p in parent.iterdir() if p.name.casefold() == identity.casefold()), None)
                target = parent / identity
                no_links(target)
                replacement = parent / ('.pack-' + uuid.uuid4().hex)
                shutil.copytree(stage / 'data' / folder / identity, replacement)
                previous = backup / folder / (existing.name if existing else identity)
                entry = {'target': str(target), 'previous': str(previous) if existing else None,
                         'original': str(existing) if existing else None, 'replacement': str(replacement)}
                journal.append(entry)
                save_journal('applying')
                if existing:
                    no_links(existing)
                    previous.parent.mkdir(parents=True, exist_ok=True)
                    shutil.move(str(existing), str(previous))
                replacement.rename(target)
        if manifest['json']:
            imported = Path(args['imports']) / backup.parent.name
            no_links(imported)
            require(not imported.exists(), 'The JSON import folder already exists.')
            json_folder = str(imported)
            save_journal('applying')
            shutil.copytree(stage / 'json', imported)
        save_journal('data-applied')
        return {'backup': str(backup), 'jsonFolder': json_folder}
    except BaseException:
        rollback(backup)
        raise


def rollback(backup):
    journal_file = backup / 'transaction.json'
    if not journal_file.exists():
        return
    journal = read_json(journal_file)
    if journal['state'] == 'rolled-back':
        return
    for entry in reversed(journal['changes']):
        target = Path(entry['target'])
        previous = Path(entry['previous']) if entry['previous'] else None
        replacement = Path(entry['replacement'])
        # If the replacement still exists, installation never happened.
        installed = not replacement.exists()
        if installed and target.exists():
            shutil.rmtree(target)
        if previous and previous.exists():
            shutil.move(str(previous), entry['original'])
        if replacement.exists():
            shutil.rmtree(replacement)
    if journal.get('jsonFolder') and Path(journal['jsonFolder']).exists():
        shutil.rmtree(journal['jsonFolder'])
    journal_file.write_text(json.dumps({**journal, 'state': 'rolled-back'}, indent=2), encoding='utf-8')


def main(args):
    command = args['command']
    if command == 'catalog':
        return catalog(Path(args['data']))
    if command == 'export':
        return export_pack(args)
    if command == 'preview':
        return preview_pack(args)
    if command == 'conflicts':
        return conflicts(Path(args['stage']), Path(args['data']))
    if command == 'apply':
        return apply_pack(args)
    if command == 'rollback':
        rollback(Path(args['backup']))
        return {}
    raise ValueError('Unknown pack operation.')


if __name__ == '__main__':
    try:
        print(json.dumps({'result': main(json.loads(sys.stdin.buffer.read()))}, ensure_ascii=True))
    except Exception as error:
        print(json.dumps({'error': str(error)}))
        sys.exit(1)
