"""Promote the configured account and retire the placeholder without moving user data."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.app import User, admin_email, app, db


def migrate():
    with app.app_context():
        admin = User.query.filter_by(email=admin_email).one()
        placeholder = User.query.filter_by(email="admin@studybuddy.local").first()
        admin.role = "admin"
        admin.status = "ACTIVE"
        if placeholder and placeholder.id != admin.id:
            placeholder.role = "user"
            placeholder.status = "SUSPENDED"
        db.session.commit()


if __name__ == "__main__":
    migrate()
