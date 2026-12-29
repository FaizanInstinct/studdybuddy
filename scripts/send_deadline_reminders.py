"""One-shot sweep for external schedulers. Run every 15 minutes."""
import sys
from pathlib import Path

if __name__ == "__main__" and not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.app import User, app, db, send_deadline_reminders_for_user


def sweep():
    with app.app_context():
        ids = [row.id for row in User.query.with_entities(User.id).filter_by(status="ACTIVE")]
        for uid in ids:
            try:
                user = db.session.get(User, uid)
                if user:
                    result = send_deadline_reminders_for_user(user)
                    if result["errors"]:
                        app.logger.warning("Reminder failure for account %s: %s", uid, result["errors"][0])
            except Exception:
                app.logger.exception("Reminder check failed for account %s", uid)
            finally:
                db.session.remove()


if __name__ == "__main__":
    sweep()
