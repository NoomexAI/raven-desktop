"""Desktop settings bridge validated by the installed RAVEN configuration classes."""

import asyncio
import hashlib
import json
from pathlib import Path

from fastapi import HTTPException
from nraven.core.config import RuntimeConfig, SystemConfig


def desktop_log_level(system_level: str, logging_content: bytes) -> str:
    disabled = json.loads(logging_content).get("disabled")
    if disabled is True:
        return "none"
    if disabled is False:
        return system_level
    return "warning"


def install_configuration_routes(app, home: Path, active: SystemConfig, logging_disabled=False) -> None:
    path = home / "system_settings" / "system_settings.json"
    logging_path = path.with_name("desktop_logging.json")
    active_values = {**active.to_dict(), "log_level": "none" if logging_disabled else active.log_level}
    lock = asyncio.Lock()

    def snapshot():
        content = path.read_bytes()
        logging_content = logging_path.read_bytes() if logging_path.exists() else b"{}"
        saved = SystemConfig.from_dict(json.loads(content)).to_dict()
        saved["log_level"] = desktop_log_level(saved["log_level"], logging_content)
        return {
            "saved": saved,
            "active": active_values,
            "revision": hashlib.sha256(content + b"\n" + logging_content).hexdigest(),
            "restart_required": saved != active_values,
        }

    async def read():
        async with lock:
            return await asyncio.to_thread(snapshot)

    def persist(payload):
        current = snapshot()
        if payload.get("expected_revision") != current["revision"]:
            raise HTTPException(409, "System settings changed. Reload before saving.")
        changes = payload.get("changes")
        if not isinstance(changes, dict) or not changes:
            raise HTTPException(422, "Supply settings to change.")
        if any(key in changes for key in ("schema_version", "host", "port")):
            raise HTTPException(422, "The desktop app manages its server address.")
        values = {**current["saved"], **changes}
        disabled = values.get("log_level") == "none"
        if disabled:
            values["log_level"] = SystemConfig.load(path).log_level
        updated = SystemConfig.from_dict(values)
        for runtime_path in home.glob("*/runtime_settings/runtime_settings.json"):
            RuntimeConfig.load(runtime_path).validate_against(updated)
        updated.save(path)
        if "log_level" in changes:
            temporary = logging_path.with_suffix(".tmp")
            temporary.write_text(json.dumps({"disabled": disabled}), encoding="utf-8")
            temporary.replace(logging_path)
        return snapshot()

    async def update(payload: dict):
        async with lock:
            return await asyncio.to_thread(persist, payload)

    app.add_api_route("/api/v1/desktop/system-settings", read, methods=["GET"])
    app.add_api_route("/api/v1/desktop/system-settings", update, methods=["PATCH"])
