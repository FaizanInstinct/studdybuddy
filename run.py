import os
import threading
import time
from scripts.send_deadline_reminders import sweep
from backend.app import app, db


def reminder_loop():
    while True:
        try:
            sweep()
        except Exception:
            app.logger.exception("Deadline reminder sweep failed")
        time.sleep(900)


if __name__ == "__main__":
    with app.app_context():
        db.create_all()
    # The preview uses one stable Flask worker; debug reloading can create
    # overlapping SQLite processes and is unnecessary for this deliverable.
    if os.getenv("STUDYBUDDY_REMINDER_WORKER", "1") == "1":
        threading.Thread(target=reminder_loop, daemon=True).start()
    app.run(host="0.0.0.0", port=5000, debug=False)
