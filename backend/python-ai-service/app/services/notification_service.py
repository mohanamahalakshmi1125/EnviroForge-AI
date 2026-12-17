from __future__ import annotations

import smtplib
from email.message import EmailMessage
from typing import Optional

from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.models import Notification


def dispatch_email_if_configured(recipient: str, subject: str, body: str) -> str:
    settings = get_settings()
    if not settings.smtp_host or not settings.smtp_user or not settings.smtp_password:
        return "smtp_unconfigured"
    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.smtp_from
        msg["To"] = recipient
        msg.set_content(body)
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            server.starttls()
            server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(msg)
        return "sent"
    except Exception:
        return "failed"


def create_notification(
    db: Session,
    category: str,
    title: str,
    message: str,
    severity: str = "info",
    user_id: Optional[str] = None,
    recipient_email: Optional[str] = None,
) -> Notification:
    email_status = "not_sent"
    if recipient_email:
        email_status = dispatch_email_if_configured(recipient_email, f"[EnviroForge AI] {title}", message)

    notif = Notification(
        user_id=user_id,
        category=category,
        severity=severity,
        title=title,
        message=message,
        email_status=email_status,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return notif
