"""Celery worker for Content Analytics OS.

Mounted into the container at /worker_src with PYTHONPATH including both
this directory and the API package at /app, so tasks can import:

    from app.db.session import AsyncSessionFactory  # api code
    from celery_app.worker import celery_app        # worker code
"""
