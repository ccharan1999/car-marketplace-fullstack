from .models import ActivityLog


def log_activity(actor, action, target=None, **meta):
    """Record an action. `target` is any model instance (its class name and pk are stored)."""
    return ActivityLog.objects.create(
        actor=actor if getattr(actor, "is_authenticated", False) else None,
        action=action,
        target_type=target.__class__.__name__.lower() if target is not None else "",
        target_id=getattr(target, "pk", None),
        meta=meta,
    )
