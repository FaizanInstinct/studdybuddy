import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy import inspect, text
from backend.app import app, db

with app.app_context():
    inspector = inspect(db.engine)
    columns = {column["name"] for column in inspector.get_columns("task")}
    if "plan_id" not in columns:
        with db.engine.begin() as connection:
            connection.execute(text("ALTER TABLE task ADD COLUMN plan_id INTEGER REFERENCES study_plan(id)"))
        print("Added nullable task.plan_id column")
    else:
        print("task.plan_id already exists")
