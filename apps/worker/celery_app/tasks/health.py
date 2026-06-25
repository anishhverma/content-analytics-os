"""Worker health tasks.

These exist so we can prove end-to-end (web → api → broker → worker) that
background processing is wired correctly, without depending on any platform
integration. The `heartbeat` task runs every minute via beat; `ping` is
manually triggerable from a shell.
"""
from __future__ import annotations

import datetime as dt
import os
import socket

import structlog

from celery_app.worker import celery_app

log = structlog.get_logger(__name__)


@celery_app.task(name="celery_app.tasks.health.heartbeat", bind=True)
def heartbeat(self) -> dict[str, str]:
    """Emit a heartbeat log line and return a small status payload.

    Wired into beat so it fires every minute. If you don't see these in worker
    logs, beat isn't running or isn't connected to the same broker as the worker.
    """
    payload = {
        "task_id": self.request.id or "",
        "hostname": socket.gethostname(),
        "pid": str(os.getpid()),
        "ts": dt.datetime.now(dt.timezone.utc).isoformat(),
    }
    log.info("worker.heartbeat", **payload)
    return payload


@celery_app.task(name="celery_app.tasks.health.ping")
def ping(message: str = "pong") -> dict[str, str]:
    """Manual ping task. Trigger from a Python shell:

        from celery_app.tasks.health import ping
        ping.delay("hello").get(timeout=5)
    """
    log.info("worker.ping", message=message)
    return {"message": message, "ts": dt.datetime.now(dt.timezone.utc).isoformat()}
