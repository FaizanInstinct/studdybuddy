import os
import logging
import hashlib
import secrets
from html import escape
if __package__:
    from .mailer import DeliveryError, send_gmail_email, setting
else:
    from mailer import DeliveryError, send_gmail_email, setting
from flask import Flask, jsonify, request, session, send_from_directory
from flask_sqlalchemy import SQLAlchemy
from flask_login import LoginManager, UserMixin, login_user, logout_user, login_required, current_user
from sqlalchemy import event
from sqlalchemy.exc import IntegrityError
import re
import bcrypt
import pandas as pd
import matplotlib
matplotlib.use('Agg')
from matplotlib.figure import Figure
from threading import Lock
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
import textwrap

chart_lock = Lock()
import io
import base64
from datetime import date, datetime, timedelta, timezone
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

SUBJECT_ICON_OPTIONS = ("∑", "⌘", "⚛", "⚗", "▦", "✦", "◉", "◈")
DEFAULT_SUBJECT_ICON = "◈"
REMINDER_LEAD_HOUR_OPTIONS = (24, 48, 72, 168)

app = Flask(__name__, static_folder="../frontend/dist", static_url_path="")
app.config["SQLALCHEMY_DATABASE_URI"] = os.environ.get("STUDYBUDDY_DATABASE_URI") or "sqlite:///" + os.path.join(os.path.abspath(os.path.dirname(__file__)), "..", "instance", "studybuddy.db")
# SQLite is local and lightweight, but browser refreshes can overlap requests.
# A short busy timeout lets writes wait briefly instead of failing immediately.
app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {"connect_args": {"timeout": 15}}
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

os.makedirs(os.path.join(os.path.dirname(__file__), "..", "instance"), exist_ok=True)
os.makedirs(os.path.join(os.path.dirname(__file__), "..", "backend", "static", "charts"), exist_ok=True)

def session_key():
    if os.getenv("SECRET_KEY"):
        return os.environ["SECRET_KEY"]
    if app.config["SQLALCHEMY_DATABASE_URI"].endswith(":memory:"):
        return secrets.token_hex(32)
    path = os.path.join(app.instance_path, ".session-key")
    os.makedirs(app.instance_path, exist_ok=True)
    try:
        with open(path, "x", encoding="ascii") as output:
            output.write(secrets.token_hex(32))
    except FileExistsError:
        pass
    with open(path, encoding="ascii") as source:
        key = source.read().strip()
    if not key:
        raise RuntimeError("Empty local session key")
    return key


app.config.update(
    SECRET_KEY=session_key(),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=setting("STUDYBUDDY_PUBLIC_URL").startswith("https://"),
    PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
    SESSION_REFRESH_EACH_REQUEST=True,
)

db = SQLAlchemy(app)
login_manager = LoginManager()
login_manager.init_app(app)

with app.app_context():
    @event.listens_for(db.engine, "connect")
    def enable_foreign_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

class User(UserMixin, db.Model):
    """
    User Model (SQLAlchemy ORM):
    Represents a learner or administrator account. Inherits from UserMixin
    to integrate seamlessly with Flask-Login session management.
    """
    id = db.Column(db.Integer, primary_key=True)
    session_version = db.Column(db.Integer, nullable=False, default=0, server_default="0")
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), default="user")
    status = db.Column(db.String(20), default="PENDING")
    timezone = db.Column(db.String(50), default="UTC")
    created_at = db.Column(db.DateTime, server_default=db.func.now())


class PasswordResetToken(db.Model):
    """One-time, time-limited password recovery token stored only as a hash."""
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    token_hash = db.Column(db.String(64), unique=True, nullable=False, index=True)
    expires_at = db.Column(db.DateTime, nullable=False)
    used_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None))

class StudyPlan(db.Model):
    """
    StudyPlan Model:
    Represents an academic study milestone or goal. Owned by a single user
    and can group multiple tasks via a foreign key relationship.
    """
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text)
    subject_id = db.Column(db.Integer, db.ForeignKey("subject.id", ondelete="SET NULL"))
    subject = db.Column(db.String(100))
    start_date = db.Column(db.String(50))
    end_date = db.Column(db.String(50))
    status = db.Column(db.String(20), default="ACTIVE")

class Task(db.Model):
    """
    Task Model:
    Represents a concrete assignment or checklist item. Can be linked
    to an optional study plan (plan_id).
    """
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    plan_id = db.Column(db.Integer, db.ForeignKey('study_plan.id'), nullable=True)
    plan = db.relationship("StudyPlan", backref=db.backref("tasks", lazy=True))
    title = db.Column(db.String(200), nullable=False)
    subject_id = db.Column(db.Integer, db.ForeignKey("subject.id", ondelete="SET NULL"))
    subject = db.Column(db.String(100))
    priority = db.Column(db.String(20), default="MEDIUM")
    due_date = db.Column(db.String(50))
    due_time = db.Column(db.String(5))
    completed = db.Column(db.Boolean, default=False)
    # Stores the last successful email reminder time so a repeated scheduler
    # call cannot send the same deadline reminder over and over.
    email_claim_until = db.Column(db.DateTime, nullable=True)
    email_reminder_sent_at = db.Column(db.DateTime, nullable=True)
    email_reminder_24h_sent_at = db.Column(db.DateTime, nullable=True)
    email_reminder_12h_sent_at = db.Column(db.DateTime, nullable=True)
    in_app_reminder_24h_created_at = db.Column(db.DateTime, nullable=True)

class StudyLog(db.Model):
    """
    StudyLog Model:
    Stores focused study session records (subject, hours, date) used by Pandas
    and Matplotlib to compute weekly momentum and generate analytics charts.
    """
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    subject_id = db.Column(db.Integer, db.ForeignKey("subject.id", ondelete="SET NULL"))
    subject = db.Column(db.String(100), nullable=False)
    hours = db.Column(db.Float, nullable=False)
    date = db.Column(db.String(50), nullable=False)

class Subject(db.Model):
    """
    Subject Model:
    Stores user-owned subject catalog items including display color and selectable icon/logo.
    """
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    name = db.Column(db.String(100), nullable=False)
    color = db.Column(db.String(20), default="#3b82f6")
    icon = db.Column(db.String(20), default=DEFAULT_SUBJECT_ICON)

class Note(db.Model):
    """
    Note Model:
    Stores saved study explanations, formulas, or reminders categorized by optional subject.
    """
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    title = db.Column(db.String(200), nullable=False)
    pinned = db.Column(db.Boolean, nullable=False, default=False, server_default="0")
    content = db.Column(db.Text, nullable=False, default="")
    subject_id = db.Column(db.Integer, db.ForeignKey("subject.id", ondelete="SET NULL"))
    subject = db.Column(db.String(100))
    created_at = db.Column(db.DateTime, server_default=db.func.now())
    updated_at = db.Column(db.DateTime, server_default=db.func.now(), onupdate=db.func.now())

class EmailEvent(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    kind = db.Column(db.String(32), nullable=False)
    accepted = db.Column(db.Boolean, nullable=False)
    created_at = db.Column(db.DateTime, server_default=db.func.now())


def deliver(user, kind, subject, plain, html):
    # Store only the category and outcome, never reset URLs or message bodies.
    event = EmailEvent(user_id=user.id, kind=kind, accepted=False)
    try:
        send_gmail_email(user.email, subject, plain, html)
        event.accepted = True
    finally:
        db.session.add(event)


@app.get("/api/email/history")
@login_required
def email_history():
    rows = EmailEvent.query.filter_by(user_id=current_user.id).order_by(EmailEvent.id.desc()).limit(30)
    return jsonify([dict(id=row.id, kind=row.kind, accepted=row.accepted,
                         created_at=row.created_at.isoformat() + "Z") for row in rows])


@app.post("/api/email/test")
@login_required
def test_email():
    last = EmailEvent.query.filter_by(user_id=current_user.id, kind="Test email").order_by(EmailEvent.id.desc()).first()
    if last and datetime.now(timezone.utc).replace(tzinfo=None) - last.created_at < timedelta(minutes=1):
        return jsonify(error="Wait one minute between test emails."), 429
    body = "Your StudyBuddy email connection is working. No settings have changed."
    try:
        deliver(current_user, "Test email", "StudyBuddy email test", body, f"<h2>Email test</h2><p>{body}</p>")
    except DeliveryError as error:
        db.session.commit()
        return jsonify(error=str(error)), 502
    db.session.commit()
    return jsonify(message="Gmail accepted your test email. Check your inbox and spam folder.")


class Notification(db.Model):
    """
    Notification Model:
    Stores in-app reminders, account updates, and read states for the current user.
    """
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    title = db.Column(db.String(200), nullable=False)
    message = db.Column(db.Text, nullable=False)
    kind = db.Column(db.String(30), default="info")
    read = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, server_default=db.func.now())

class Preference(db.Model):
    """
    Preference Model:
    Stores workspace settings, daily/weekly/monthly targets, and email reminder
    choices with a 1:1 user relationship.
    """
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), unique=True, nullable=False)
    theme = db.Column(db.String(10), default="light")
    timezone = db.Column(db.String(50), default="UTC")
    daily_goal_hours = db.Column(db.Float, default=4.0)
    weekly_goal_hours = db.Column(db.Float, default=28.0)
    monthly_goal_hours = db.Column(db.Float, default=120.0)
    email_deadline_reminders = db.Column(db.Boolean, default=False)
    reminder_lead_hours = db.Column(db.Integer, default=24)

def ensure_sqlite_schema():
    """Apply small additive migrations needed by the local SQLite project."""
    with db.engine.begin() as connection:
        connection.exec_driver_sql("BEGIN IMMEDIATE")
        # Keep the text as a historical label for free-form or deleted subjects.
        for table in ("study_plan", "task", "note", "study_log"):
            columns = {r[1] for r in connection.exec_driver_sql(f"PRAGMA table_info({table})")}
            if "subject_id" not in columns:
                connection.exec_driver_sql(
                    f"ALTER TABLE {table} ADD COLUMN subject_id INTEGER REFERENCES subject(id) ON DELETE SET NULL")
                connection.exec_driver_sql(f"""
                    UPDATE {table} SET subject_id = (
                        SELECT min(s.id) FROM subject s WHERE s.user_id = {table}.user_id
                        AND lower(trim(s.name)) = lower(trim({table}.subject))
                        HAVING count(*) = 1)
                """)
            connection.exec_driver_sql(f"CREATE INDEX IF NOT EXISTS ix_{table}_subject ON {table}(subject_id)")
        # Preserve legacy duplicate rows, but reject new collisions.
        for operation in ("INSERT", "UPDATE OF name, user_id"):
            event = operation.split()[0]
            exclude = "AND id != OLD.id" if event == "UPDATE" else ""
            connection.exec_driver_sql(f"""
                CREATE TRIGGER IF NOT EXISTS unique_subject_{event}
                BEFORE {operation} ON subject
                WHEN EXISTS (SELECT 1 FROM subject WHERE user_id = NEW.user_id
                    AND lower(trim(name)) = lower(trim(NEW.name)) {exclude})
                BEGIN SELECT RAISE(ABORT, 'duplicate subject'); END
            """)
        if "session_version" not in {r[1] for r in connection.exec_driver_sql("PRAGMA table_info(user)")}:
            connection.exec_driver_sql("ALTER TABLE user ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0")
        plan_columns = {row[1] for row in connection.execute(text("PRAGMA table_info(study_plan)"))}
        if "start_date" not in plan_columns:
            connection.execute(text("ALTER TABLE study_plan ADD COLUMN start_date VARCHAR(50)"))
        if "end_date" not in plan_columns:
            connection.execute(text("ALTER TABLE study_plan ADD COLUMN end_date VARCHAR(50)"))
        if "target_date" in plan_columns:
            connection.execute(text("UPDATE study_plan SET end_date = target_date WHERE (end_date IS NULL OR end_date = '') AND target_date IS NOT NULL AND target_date != ''"))
            connection.execute(text("ALTER TABLE study_plan DROP COLUMN target_date"))
        if "pinned" not in {row[1] for row in connection.exec_driver_sql("PRAGMA table_info(note)")}:
            connection.exec_driver_sql("ALTER TABLE note ADD COLUMN pinned BOOLEAN NOT NULL DEFAULT 0")
        task_columns = {row[1] for row in connection.execute(text("PRAGMA table_info(task)"))}
        if "due_time" not in task_columns:
            connection.exec_driver_sql("ALTER TABLE task ADD COLUMN due_time VARCHAR(5)")
        if "email_claim_until" not in task_columns:
            connection.execute(text("ALTER TABLE task ADD COLUMN email_claim_until DATETIME"))
        if "email_reminder_sent_at" not in task_columns:
            connection.execute(text("ALTER TABLE task ADD COLUMN email_reminder_sent_at DATETIME"))
        if "email_reminder_24h_sent_at" not in task_columns:
            connection.execute(text("ALTER TABLE task ADD COLUMN email_reminder_24h_sent_at DATETIME"))
        if "email_reminder_12h_sent_at" not in task_columns:
            connection.execute(text("ALTER TABLE task ADD COLUMN email_reminder_12h_sent_at DATETIME"))
        if "in_app_reminder_24h_created_at" not in task_columns:
            connection.execute(text("ALTER TABLE task ADD COLUMN in_app_reminder_24h_created_at DATETIME"))
        preference_columns = {row[1] for row in connection.execute(text("PRAGMA table_info(preference)"))}
        if "weekly_goal_hours" not in preference_columns:
            connection.execute(text("ALTER TABLE preference ADD COLUMN weekly_goal_hours FLOAT DEFAULT 28.0"))
        if "monthly_goal_hours" not in preference_columns:
            connection.execute(text("ALTER TABLE preference ADD COLUMN monthly_goal_hours FLOAT DEFAULT 120.0"))
        if "email_deadline_reminders" not in preference_columns:
            connection.execute(text("ALTER TABLE preference ADD COLUMN email_deadline_reminders BOOLEAN DEFAULT 0"))
        if "reminder_lead_hours" not in preference_columns:
            connection.execute(text("ALTER TABLE preference ADD COLUMN reminder_lead_hours INTEGER DEFAULT 24"))
        subject_columns = {row[1] for row in connection.execute(text("PRAGMA table_info(subject)"))}
        if "icon" not in subject_columns:
            connection.execute(text("ALTER TABLE subject ADD COLUMN icon VARCHAR(20) DEFAULT '◈'"))
        connection.execute(text("UPDATE subject SET icon = '◈' WHERE icon IS NULL OR icon = ''"))

with app.app_context():
    db.create_all()
    ensure_sqlite_schema()

@login_manager.user_loader
def load_user(user_id):
    user = db.session.get(User, int(user_id))
    return user if user and user.status == "ACTIVE" and session.get("version", 0) == user.session_version else None


def validate_input(data):
    endpoint = request.endpoint
    for field in ("title", "name", "content", "subject", "description", "email",
                  "password", "current_password", "new_password", "confirmation"):
        if field in data and not isinstance(data[field], str):
            return f"{field.replace('_', ' ').capitalize()} must be text."
    for field, limit in (("title", 200), ("name", 100 if endpoint in ("subjects", "subject_detail") else 120),
                         ("subject", 100), ("email", 120)):
        if field in data and len(data[field].strip()) > limit:
            return f"{field.capitalize()} must be at most {limit} characters."
    for field in ("name", "title", "content"):
        if field in data and not data[field].strip():
            return f"{field.capitalize()} cannot be blank."
    if endpoint == "register" and not re.fullmatch(r"[^\s@,;<>:()]+@[^\s@,;<>:()]+\.[^\s@,;<>:()]+", data.get("email", "").strip()):
        return "Enter a valid email address."
    for field in ("password", "current_password", "new_password"):
        if field in data and len(data[field].encode("utf-8")) > 72:
            return "Passwords must fit within 72 UTF-8 bytes."
    new = data.get("password") if endpoint == "register" else data.get("new_password")
    if new is not None and (len(new) < 8 or not new.strip()):
        return "Use at least 8 characters for your password."
    for field in ("start_date", "end_date", "due_date", "date"):
        if field in data and data[field] != "":
            try:
                if date.fromisoformat(data[field]).isoformat() != data[field]:
                    raise ValueError
            except (ValueError, TypeError):
                return "Enter a valid calendar date (YYYY-MM-DD)."
    if endpoint in ("tasks", "task_detail"):
        if "due_time" in data and not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]|", str(data["due_time"])):
            return "Choose a valid deadline time."
        plan_id = data.get("plan_id")
        if plan_id not in (None, "", 0, "0") and not re.fullmatch(r"[1-9][0-9]{0,17}", str(plan_id)):
            return "Choose a valid plan."
        if str(data.get("priority", "MEDIUM")).upper() not in ("LOW", "MEDIUM", "HIGH"):
            return "Select low, medium or high priority."
        if "completed" in data and not isinstance(data["completed"], bool):
            return "Task completion must be true or false."
    if endpoint == "admin_update_user":
        if data.get("role", "user") not in ("admin", "user") or data.get("status", "ACTIVE") not in ("ACTIVE", "PENDING", "SUSPENDED"):
            return "Invalid role or account status."
    if endpoint in ("subjects", "subject_detail"):
        if "name" in data and current_user.is_authenticated:
            own_id = (request.view_args or {}).get("subject_id")
            names = Subject.query.with_entities(Subject.id, Subject.name).filter_by(user_id=current_user.id)
            if any(row.id != own_id and row.name.strip().casefold() == data["name"].strip().casefold() for row in names):
                return ("You already have a subject with this name.", 409)
        if "color" in data and not re.fullmatch(r"#[0-9a-fA-F]{6}", str(data["color"])):
            return "Choose a valid subject color."
    if isinstance(data.get("hours"), bool):
        return "Enter numeric study hours."


@app.errorhandler(IntegrityError)
def integrity_error(error):
    db.session.rollback()
    if "duplicate subject" in str(error.orig):
        return jsonify(error="You already have a subject with this name."), 409
    return jsonify(error="The record conflicts with existing data. Refresh and try again."), 409


@login_manager.unauthorized_handler
def unauthorized():
    return jsonify(error="Please sign in again."), 401


@app.before_request
def check_workspace():
    if request.method in ("POST", "PATCH", "DELETE") and request.path.startswith("/api/"):
        origin = request.headers.get("Origin")
        if origin and origin not in (request.host_url.rstrip("/"), setting("STUDYBUDDY_PUBLIC_URL").rstrip("/")):
            return jsonify(error="Use the same StudyBuddy origin."), 403
        if request.method != "DELETE" and request.content_length:
            data = request.get_json(silent=True)
            if not isinstance(data, dict):
                return jsonify(error="Expected a JSON object."), 400
            problem = validate_input(data)
            if problem:
                message, status = problem if isinstance(problem, tuple) else (problem, 400)
                return jsonify(error=message), status
    expected = request.headers.get("X-StudyBuddy-User")
    if expected and expected != current_user.get_id():
        return jsonify(error="Account changed. Reload this tab."), 409


@app.after_request
def private_api(response):
    if request.path.startswith("/api/"):
        response.headers["Cache-Control"] = "private, no-store"
    return response


with app.app_context():
    admin_email = os.environ.get("STUDYBUDDY_ADMIN_EMAIL", "").strip().lower()
    local_admin = os.path.join(app.instance_path, "admin-email.txt")
    if not admin_email and os.path.isfile(local_admin):
        with open(local_admin, encoding="utf-8") as source:
            admin_email = source.read().strip().lower()
    if not admin_email:
        admin_email = "admin@studybuddy.local"
    if not User.query.filter_by(email=admin_email).first():
        # Fresh installs can use password reset instead of a shared default password.
        admin_password = os.environ.get("STUDYBUDDY_ADMIN_PASSWORD") or secrets.token_urlsafe(32)
        hashed = bcrypt.hashpw(admin_password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
        admin_user = User(name="StudyBuddy Administrator", email=admin_email, password_hash=hashed, role="admin", status="ACTIVE")
        db.session.add(admin_user)
        db.session.commit()

@app.route("/api/auth/register", methods=["POST"])
def register():
    """
    User Registration Endpoint:
    Validates name, email, and password, checks uniqueness, hashes passwords with bcrypt,
    and stores new accounts as PENDING until approved by an administrator.
    """
    data = request.get_json() or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if not name or not email or not password:
        return jsonify({"error": "Name, email, and password are required."}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists in this Flask/SQLite project. Try signing in or use another email."}), 400

    hashed = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    # First user or specific email gets active/admin if needed, others pending admin approval
    is_first = User.query.count() == 0
    new_user = User(
        name=name,
        email=email,
        password_hash=hashed,
        role="admin" if is_first else "user",
        status="ACTIVE" if is_first else "PENDING"
    )
    db.session.add(new_user)
    db.session.commit()
    return jsonify({"message": "Registration successful. Account requires administrator approval."}), 201

@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json() or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    user = User.query.filter_by(email=email).first()
    if not user or not bcrypt.checkpw(password.encode('utf-8'), user.password_hash.encode('utf-8')):
        return jsonify({"error": "Invalid email or password."}), 401

    if user.status != "ACTIVE":
        return jsonify({"error": f"Account status is {user.status}. Please wait for administrator approval."}), 403

    session.clear()
    session.permanent = True
    session["version"] = user.session_version
    login_user(user)
    return jsonify({"ok": True, "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role, "status": user.status}})


def _password_reset_token_hash(token):
    """Hash reset secrets so a database copy cannot be used to reset accounts."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _password_reset_url(token):
    """Use the configured app origin and keep reset tokens out of HTTP access logs."""
    base_url = (setting("STUDYBUDDY_PUBLIC_URL") or "http://127.0.0.1:5000").rstrip("/")
    return f"{base_url}/#reset_token={token}"


@app.route("/api/auth/password-reset/request", methods=["POST"])
def request_password_reset():
    """Create a one-time 30-minute reset token and send its link to the account email."""
    data = request.get_json() or {}
    email = str(data.get("email", "")).strip().lower()
    if not email:
        return jsonify({"error": "Email address is required."}), 400

    # The public message remains deliberately generic so the endpoint does not
    # reveal whether a particular email address has an account.
    generic_message = "If an account matches that email address, a password-reset link has been sent. Check your inbox and spam folder."
    user = User.query.filter_by(email=email).first()
    if not user:
        return jsonify({"message": generic_message})

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    PasswordResetToken.query.filter_by(user_id=user.id, used_at=None).update({"used_at": now})
    raw_token = secrets.token_urlsafe(32)
    reset_token = PasswordResetToken(
        user_id=user.id,
        token_hash=_password_reset_token_hash(raw_token),
        expires_at=now + timedelta(minutes=30),
    )
    db.session.add(reset_token)
    db.session.commit()

    reset_url = _password_reset_url(raw_token)
    subject = "Reset your StudyBuddy password"
    safe_name = escape(user.name or "Student")
    text_body = (
        f"Hi {user.name or 'Student'},\n\n"
        "We received a request to reset your StudyBuddy password. "
        f"Use this one-time link within 30 minutes:\n{reset_url}\n\n"
        "If you did not request a reset, you can ignore this email."
    )
    html_body = (
        "<h2>Reset your StudyBuddy password</h2>"
        f"<p>Hi {safe_name},</p>"
        "<p>We received a request to reset your password. This one-time link expires in 30 minutes:</p>"
        f'<p><a href="{escape(reset_url, quote=True)}">Reset my password</a></p>'
        "<p>If you did not request this reset, you can safely ignore this email.</p>"
    )

    try:
        deliver(user, "Password reset", subject, text_body, html_body)
        db.session.commit()
    except DeliveryError as error:
        reset_token.used_at = datetime.now(timezone.utc).replace(tzinfo=None)
        db.session.commit()
        app.logger.warning("Password reset email unavailable: %s", error)
    return jsonify({"message": generic_message})


@app.route("/api/auth/password-reset/confirm", methods=["POST"])
def confirm_password_reset():
    """Validate a one-time reset token and replace the account password safely."""
    data = request.get_json() or {}
    token = str(data.get("token", "")).strip()
    new_password = str(data.get("new_password", ""))
    confirmation = str(data.get("confirmation", ""))
    if not token or not new_password or not confirmation:
        return jsonify({"error": "Reset link, new password, and confirmation are required."}), 400
    if len(new_password) < 8:
        return jsonify({"error": "New password must be at least 8 characters."}), 400
    if new_password != confirmation:
        return jsonify({"error": "New password and confirmation do not match."}), 400

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    reset_token = PasswordResetToken.query.filter_by(token_hash=_password_reset_token_hash(token), used_at=None).first()
    if not reset_token or reset_token.expires_at < now:
        return jsonify({"error": "This password-reset link is invalid or expired. Request a new link."}), 400

    user = db.session.get(User, reset_token.user_id)
    if not user:
        reset_token.used_at = now
        db.session.commit()
        return jsonify({"error": "This password-reset link is invalid or expired. Request a new link."}), 400

    if len(new_password.encode("utf-8")) > 72:
        return jsonify(error="Password must fit within 72 UTF-8 bytes."), 400
    hashed = bcrypt.hashpw(new_password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
    claimed = PasswordResetToken.query.filter_by(id=reset_token.id, used_at=None).update({"used_at": now})
    if not claimed:
        db.session.rollback()
        return jsonify(error="This reset link has already been used."), 400
    user.session_version += 1
    user.password_hash = hashed
    PasswordResetToken.query.filter_by(user_id=user.id, used_at=None).update({"used_at": now})
    db.session.commit()
    return jsonify({"message": "Your password has been reset. You can now sign in with the new password."})

@app.route("/api/auth/logout", methods=["POST"])
@login_required
def logout():
    logout_user()
    session.clear()
    return jsonify({"ok": True})

@app.route("/api/auth/me", methods=["GET"])
def me():
    if not current_user.is_authenticated:
        return jsonify({"user": None}), 401
    return jsonify({
        "user": {
            "id": current_user.id,
            "name": current_user.name,
            "email": current_user.email,
            "role": current_user.role,
            "status": current_user.status,
            "timezone": current_user.timezone
        }
    })

@app.route("/api/profile", methods=["GET", "PATCH"])
@login_required
def profile():
    if request.method == "PATCH":
        data = request.get_json() or {}
        name = str(data.get("name", "")).strip()
        if not name:
            return jsonify({"error": "Name is required."}), 400
        if len(name) > 120:
            return jsonify({"error": "Name must be 120 characters or fewer."}), 400
        current_user.name = name
        db.session.commit()
    return jsonify({
        "id": current_user.id,
        "name": current_user.name,
        "email": current_user.email,
        "role": current_user.role,
        "status": current_user.status,
        "timezone": current_user.timezone or "UTC",
    })

@app.route("/api/profile/password", methods=["POST"])
@login_required
def profile_password():
    data = request.get_json() or {}
    current_password = str(data.get("current_password", ""))
    new_password = str(data.get("new_password", ""))
    confirmation = str(data.get("confirmation", ""))
    if not current_password or not new_password or not confirmation:
        return jsonify({"error": "Current password, new password, and confirmation are required."}), 400
    if not bcrypt.checkpw(current_password.encode("utf-8"), current_user.password_hash.encode("utf-8")):
        return jsonify({"error": "Current password is incorrect."}), 400
    if len(new_password) < 8:
        return jsonify({"error": "New password must be at least 8 characters."}), 400
    if new_password != confirmation:
        return jsonify({"error": "New password and confirmation do not match."}), 400
    current_user.session_version += 1
    session["version"] = current_user.session_version
    PasswordResetToken.query.filter_by(user_id=current_user.id, used_at=None).update({"used_at": datetime.now(timezone.utc).replace(tzinfo=None)})
    current_user.password_hash = bcrypt.hashpw(new_password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
    db.session.commit()
    return jsonify({"message": "Password updated successfully."})

@app.route("/api/admin/users", methods=["GET"])
@login_required
def admin_users():
    if current_user.role != "admin":
        return jsonify({"error": "Forbidden"}), 403
    users = User.query.all()
    return jsonify([{
        "id": u.id,
        "name": u.name,
        "email": u.email,
        "role": u.role,
        "status": u.status
    } for u in users])

@app.route("/api/admin/users/<int:user_id>", methods=["PATCH"])
@login_required
def admin_update_user(user_id):
    if current_user.role != "admin":
        return jsonify({"error": "Forbidden"}), 403
    data = request.get_json() or {}
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({"error": "User not found."}), 404
    if "status" in data:
        if data["status"] != user.status:
            user.session_version += 1
        user.status = data["status"]
    if "role" in data:
        user.role = data["role"]
    db.session.commit()
    return jsonify({"message": "User updated successfully."})

def parse_payload(*required):
    data = request.get_json() or {}
    missing = [field for field in required if not str(data.get(field, "")).strip()]
    if missing:
        return None, jsonify({"error": f"Required fields: {', '.join(missing)}."}), 400
    return data, None, None


SUBJECT_RECORDS = (StudyPlan, Task, Note, StudyLog)


def link_subject(record):
    name = (record.subject or "").strip()
    record.subject_id = None
    if name:
        matches = Subject.query.filter_by(user_id=record.user_id).filter(
            db.func.lower(db.func.trim(Subject.name)) == db.func.lower(name)).limit(2).all()
        if len(matches) == 1:
            record.subject_id = matches[0].id
            record.subject = matches[0].name


def attach_existing_labels(subject):
    for model in SUBJECT_RECORDS:
        model.query.filter_by(user_id=subject.user_id, subject_id=None).filter(
            db.func.lower(db.func.trim(model.subject)) == db.func.lower(subject.name)
        ).update({"subject_id": subject.id, "subject": subject.name}, synchronize_session=False)


def plan_payload(plan):
    related_tasks = sorted(plan.tasks or [], key=lambda task: task.id, reverse=True)
    return {
        "id": plan.id,
        "title": plan.title,
        "description": plan.description or "",
        "subject_id": plan.subject_id, "subject": plan.subject or "",
        "start_date": plan.start_date or "",
        "end_date": plan.end_date or "",
        "status": plan.status,
        "tasks": [task_payload(task) for task in related_tasks],
    }


def deadline_at(task, zone):
    """Return a UTC instant. A date without a time includes the entire local day."""
    try:
        day = date.fromisoformat(task.due_date or "")
        if task.due_time:
            local = datetime.strptime(f"{day} {task.due_time}", "%Y-%m-%d %H:%M").replace(tzinfo=zone)
        else:
            local = datetime.combine(day + timedelta(days=1), datetime.min.time(), zone)
        instant = local.astimezone(timezone.utc)
        if task.due_time and instant.astimezone(zone) != local:
            return None
        return instant
    except (ValueError, OverflowError):
        return None


def task_payload(task):
    end = deadline_at(task, user_zone(current_user.timezone))
    return {"id": task.id, "plan_id": task.plan_id, "plan_title": task.plan.title if task.plan else "", "title": task.title, "subject_id": task.subject_id, "subject": task.subject or "", "priority": task.priority, "due_date": task.due_date or "", "due_time": task.due_time or "", "deadline_at": end.isoformat() if end else None, "completed": task.completed}


def subject_payload(subject):
    return {"id": subject.id, "name": subject.name, "color": subject.color, "icon": subject.icon or DEFAULT_SUBJECT_ICON}


def note_payload(note):
    return {"id": note.id, "pinned": note.pinned, "title": note.title, "content": note.content, "subject_id": note.subject_id, "subject": note.subject or "", "created_at": note.created_at.isoformat() if note.created_at else None, "updated_at": note.updated_at.isoformat() if note.updated_at else None}


def notification_payload(notification):
    return {"id": notification.id, "title": notification.title, "message": notification.message, "kind": notification.kind, "read": notification.read, "created_at": notification.created_at.replace(tzinfo=timezone.utc).isoformat() if notification.created_at else None}


def preference_payload(preference):
    """Return the settings consumed by ProfilePage and the dashboard shell."""
    return {
        "theme": preference.theme,
        "timezone": preference.timezone,
        "daily_goal_hours": preference.daily_goal_hours,
        "weekly_goal_hours": preference.weekly_goal_hours,
        "monthly_goal_hours": preference.monthly_goal_hours,
        "email_deadline_reminders": bool(preference.email_deadline_reminders),
        "reminder_lead_hours": preference.reminder_lead_hours,
    }


def user_zone(name):
    try:
        return ZoneInfo(name or "UTC")
    except (ZoneInfoNotFoundError, ValueError):
        return timezone.utc


def send_deadline_reminders_for_user(user, now=None):
    """Check upcoming deadlines in the owner’s selected timezone."""
    summary = {"eligible": 0, "emails_sent": 0, "in_app_created": 0, "skipped": 0, "errors": []}
    if user.status != "ACTIVE":
        return summary
    uid = user.id
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    pref = Preference.query.filter_by(user_id=uid).first()
    zone = user_zone(pref.timezone if pref else user.timezone)
    lead = (pref.reminder_lead_hours or 24) if pref else 24
    tasks = Task.query.filter_by(user_id=uid, completed=False).all()
    for task in tasks:
        end = deadline_at(task, zone)
        if end is None:
            continue
        due = f"{task.due_date} at {task.due_time}" if task.due_time else f"the end of {task.due_date}"
        remaining = (end.astimezone(timezone.utc) - now.astimezone(timezone.utc)).total_seconds()
        if not 0 < remaining <= lead * 3600:
            continue
        summary["eligible"] += 1
        owned = Task.query.filter_by(id=task.id, user_id=uid, completed=False, due_date=task.due_date, due_time=task.due_time)
        label = f"{lead}h" if remaining > 43200 else "12h"
        title = f"Deadline reminder ({label}): {task.title}"
        message = (f"Task '{task.title}' (Subject: {task.subject or 'General'}, "
                   f"Priority: {task.priority or 'MEDIUM'}) is due by {due} ({zone}).")
        created = False
        if not task.in_app_reminder_24h_created_at:
            created = owned.filter_by(in_app_reminder_24h_created_at=None).update(
                {"in_app_reminder_24h_created_at": now}, synchronize_session=False)
            if created:
                db.session.add(Notification(user_id=uid, title=title, message=message, kind="deadline", read=False))
                summary["in_app_created"] += 1
            db.session.commit()  # Release SQLite's writer lock before contacting Gmail.

        # Legacy 24h columns track the configurable first reminder.
        field = "email_reminder_12h_sent_at" if remaining <= 43200 else "email_reminder_24h_sent_at"
        if (not pref or not pref.email_deadline_reminders or user.status != "ACTIVE"
                or getattr(task, field) or not owned.first()):
            if not created:
                summary["skipped"] += 1
            continue
        # Claim before SMTP so a manual check and the worker cannot both send.
        # If a worker exits mid-request, another can retry after five minutes.
        started = datetime.now(timezone.utc).replace(tzinfo=None)
        until = started + timedelta(minutes=5)
        claimed = owned.filter(getattr(Task, field).is_(None),
                               db.or_(Task.email_claim_until.is_(None), Task.email_claim_until < started)
                               ).update({"email_claim_until": until}, synchronize_session=False)
        db.session.commit()
        if not claimed:
            summary["skipped"] += 1
            continue
        changes = {"email_claim_until": None}
        body = f"Hi {user.name},\n\n{message}"
        try:
            deliver(user, "Deadline reminder", title, body, f"<h2>StudyBuddy deadline</h2><p>Hi {escape(user.name)},</p><p>{escape(message)}</p>")
        except DeliveryError as error:
            summary["errors"].append(str(error))
        else:
            changes.update({field: now, "email_reminder_sent_at": now})
            summary["emails_sent"] += 1
        Task.query.filter_by(id=task.id, user_id=uid, email_claim_until=until).update(
            changes, synchronize_session=False)
        db.session.commit()
    return summary


def _dashboard_date_label(value, today):
    if value == today.isoformat():
        return "Today"
    if value == (today + timedelta(days=1)).isoformat():
        return "Tomorrow"
    try:
        parsed = date.fromisoformat(value)
        if parsed.year == today.year:
            return f"{parsed:%b} {parsed.day}"
        return f"{parsed:%b} {parsed.day}, {parsed.year}"
    except (TypeError, ValueError):
        return value


@app.route("/api/dashboard", methods=["GET"])
@login_required
def dashboard():
    zone = user_zone(current_user.timezone)
    now = datetime.now(timezone.utc)
    today = now.astimezone(zone).date()
    week_start = today - timedelta(days=today.weekday())
    plans = StudyPlan.query.filter_by(user_id=current_user.id).all()
    tasks = Task.query.filter_by(user_id=current_user.id).all()
    logs = StudyLog.query.filter_by(user_id=current_user.id).all()
    preference = Preference.query.filter_by(user_id=current_user.id).first()
    daily_goal = float(preference.daily_goal_hours if preference and preference.daily_goal_hours else 4.0)
    weekly_goal = float(preference.weekly_goal_hours if preference and preference.weekly_goal_hours else daily_goal * 7)
    monthly_goal = float(preference.monthly_goal_hours if preference and preference.monthly_goal_hours else daily_goal * 30)
    month_start = today.replace(day=1)

    log_rows = [{"date": log.date, "hours": float(log.hours or 0)} for log in logs]
    frame = pd.DataFrame(log_rows, columns=["date", "hours"])
    if frame.empty:
        hours_by_date = {}
        total_hours = 0.0
        distinct_log_dates = set()
    else:
        frame["parsed_date"] = pd.to_datetime(frame["date"], errors="coerce").dt.date
        frame = frame.dropna(subset=["parsed_date"])
        frame = frame[frame["parsed_date"] <= today]
        grouped = frame.groupby("parsed_date", as_index=False)["hours"].sum()
        hours_by_date = {row["parsed_date"].isoformat(): round(float(row["hours"]), 2) for _, row in grouped.iterrows()}
        total_hours = round(float(frame["hours"].sum()), 2)
        distinct_log_dates = set(hours_by_date)

    weekly = []
    for offset in range(7):
        current_day = week_start + timedelta(days=offset)
        iso_day = current_day.isoformat()
        weekly.append({"day": current_day.strftime("%a"), "date": iso_day, "hours": hours_by_date.get(iso_day, 0.0)})
    weekly_hours = round(sum(item["hours"] for item in weekly), 2)
    monthly_hours = round(sum(hours for iso_day, hours in hours_by_date.items() if month_start.isoformat() <= iso_day <= today.isoformat()), 2)
    today_hours = round(hours_by_date.get(today.isoformat(), 0.0), 2)
    goal_percent = round(min(100.0, (today_hours / daily_goal) * 100), 1) if daily_goal > 0 else 0.0
    weekly_percent = round(min(100.0, (weekly_hours / weekly_goal) * 100), 1) if weekly_goal > 0 else 0.0
    monthly_percent = round(min(100.0, (monthly_hours / monthly_goal) * 100), 1) if monthly_goal > 0 else 0.0

    streak = 0
    cursor = today if today.isoformat() in distinct_log_dates else today - timedelta(days=1)
    while cursor.isoformat() in distinct_log_dates:
        streak += 1
        cursor -= timedelta(days=1)

    upcoming, overdue = [], []
    for task in tasks:
        end = deadline_at(task, zone)
        if task.completed or end is None:
            continue
        label = _dashboard_date_label(task.due_date, today)
        if task.due_time:
            label += f" · {task.due_time}"
        target = overdue if end <= now else upcoming
        target.append(dict(id=task.id, title=task.title, subject_id=task.subject_id,
                           subject=task.subject or "General study", date=task.due_date,
                           date_label=label, priority=task.priority, instant=end.isoformat()))
    upcoming.sort(key=lambda row: row["instant"])
    overdue.sort(key=lambda row: row["instant"])
    grouped = {}
    for task in tasks:
        if task.plan_id:
            grouped.setdefault(task.plan_id, []).append(task.completed)

    return jsonify({
        "stats": {
            "active_plans": sum(1 for plan in plans if plan.status != "COMPLETED" and not (grouped.get(plan.id) and all(grouped[plan.id]))),
            "total_plans": len(plans),
            "completed_tasks": sum(1 for task in tasks if task.completed),
            "total_tasks": len(tasks),
            "open_tasks": sum(1 for task in tasks if not task.completed),
            "study_hours": total_hours,
            "current_streak": streak,
            "weekly_percent": weekly_percent,
            "monthly_percent": monthly_percent,
        },
        "weekly": weekly,
        "goal": {"hours": today_hours, "goal_hours": daily_goal, "percent": goal_percent},
        "weekly_goal": {"hours": weekly_hours, "goal_hours": weekly_goal, "percent": weekly_percent},
        "monthly_goal": {"hours": monthly_hours, "goal_hours": monthly_goal, "percent": monthly_percent},
        "deadlines": upcoming[:5],
        "overdue": overdue[:5], "overdue_count": len(overdue), "timezone": str(zone),
        "has_data": bool(plans or tasks or logs),
    })


@app.route("/api/plans", methods=["GET", "POST"])
@login_required
def plans():
    """
    Study Plans API:
    GET returns all study plans owned by the current user along with related tasks.
    POST creates a new study plan with start and end dates.
    """
    if request.method == "GET":
        return jsonify([plan_payload(plan) for plan in StudyPlan.query.filter_by(user_id=current_user.id).order_by(StudyPlan.id.desc()).all()])
    data, error, status = parse_payload("title")
    if error:
        return error, status
    start_date = str(data.get("start_date", "")).strip()
    end_date = str(data.get("end_date", "")).strip()
    if start_date and end_date and start_date > end_date:
        return jsonify({"error": "End date must be on or after the start date."}), 400
    plan = StudyPlan(user_id=current_user.id, title=data["title"].strip(), description=str(data.get("description", "")).strip(), subject=str(data.get("subject", "")).strip(), start_date=start_date, end_date=end_date, status=str(data.get("status", "ACTIVE")).upper())
    link_subject(plan)
    db.session.add(plan)
    db.session.commit()
    return jsonify(plan_payload(plan)), 201


@app.route("/api/plans/<int:plan_id>", methods=["PATCH", "DELETE"])
@login_required
def plan_detail(plan_id):
    plan = StudyPlan.query.filter_by(id=plan_id, user_id=current_user.id).first_or_404()
    if request.method == "DELETE":
        policy = request.args.get("tasks", "keep")
        if policy not in ("keep", "delete"):
            return jsonify(error="Choose whether to keep or delete linked tasks."), 400
        linked = Task.query.filter_by(user_id=current_user.id, plan_id=plan.id)
        if policy == "delete":
            linked.delete(synchronize_session=False)
        else:
            linked.update({"plan_id": None}, synchronize_session=False)
        db.session.delete(plan)
        db.session.commit()
        return jsonify({"message": "Study plan deleted."})
    data = request.get_json() or {}
    for field in ("title", "description", "subject", "status"):
        if field in data:
            setattr(plan, field, str(data[field]).strip())
    if "start_date" in data:
        plan.start_date = str(data["start_date"]).strip()
    if "end_date" in data:
        plan.end_date = str(data["end_date"]).strip()
    if plan.start_date and plan.end_date and plan.start_date > plan.end_date:
        return jsonify({"error": "End date must be on or after the start date."}), 400
    if "subject" in data:
        link_subject(plan)
    db.session.commit()
    return jsonify(plan_payload(plan))


@app.route("/api/tasks", methods=["GET", "POST"])
@login_required
def tasks():
    """
    Tasks API:
    GET returns tasks owned by the current user.
    POST creates a new task with optional priority, due date, and study-plan assignment.
    """
    if request.method == "GET":
        return jsonify([task_payload(task) for task in Task.query.filter_by(user_id=current_user.id).order_by(Task.id.desc()).all()])
    data, error, status = parse_payload("title")
    if error:
        return error, status
    plan_id = data.get("plan_id")
    plan = None
    if plan_id not in (None, "", 0, "0"):
        plan = StudyPlan.query.filter_by(id=int(plan_id), user_id=current_user.id).first()
        if not plan:
            return jsonify({"error": "Select a study plan that belongs to your account."}), 400
    task = Task(user_id=current_user.id, due_time=data.get("due_time", ""), plan_id=plan.id if plan else None, title=data["title"].strip(), subject=str(data.get("subject", "")).strip(), priority=str(data.get("priority", "MEDIUM")).upper(), due_date=str(data.get("due_date", "")).strip(), completed=bool(data.get("completed", False)))
    if task.due_time and not deadline_at(task, user_zone(current_user.timezone)):
        return jsonify(error="Choose a date and a valid local time for the deadline."), 400
    link_subject(task)
    db.session.add(task)
    db.session.commit()
    return jsonify(task_payload(task)), 201


@app.route("/api/tasks/<int:task_id>", methods=["PATCH", "DELETE"])
@login_required
def task_detail(task_id):
    task = Task.query.filter_by(id=task_id, user_id=current_user.id).first_or_404()
    if request.method == "DELETE":
        db.session.delete(task)
        db.session.commit()
        return jsonify({"message": "Task deleted."})
    data = request.get_json() or {}
    previous_deadline = (task.due_date or "", task.due_time or "")
    if "plan_id" in data:
        plan_id = data.get("plan_id")
        if plan_id in (None, "", 0, "0"):
            task.plan_id = None
        else:
            plan = StudyPlan.query.filter_by(id=int(plan_id), user_id=current_user.id).first()
            if not plan:
                return jsonify({"error": "Select a study plan that belongs to your account."}), 400
            task.plan_id = plan.id
    for field in ("title", "subject", "priority", "due_date", "due_time"):
        if field in data:
            setattr(task, field, str(data[field]).strip())
    if "due_date" in data and not task.due_date and "due_time" not in data:
        task.due_time = ""
    if task.due_time and not deadline_at(task, user_zone(current_user.timezone)):
        return jsonify(error="Choose a date and a valid local time for the deadline."), 400
    if previous_deadline != (task.due_date or "", task.due_time or ""):
        # A changed deadline is a new reminder opportunity.
        task.email_claim_until = None
        task.email_reminder_sent_at = None
        task.email_reminder_24h_sent_at = None
        task.email_reminder_12h_sent_at = None
        task.in_app_reminder_24h_created_at = None
    if "completed" in data:
        task.completed = bool(data["completed"])
    if "subject" in data:
        link_subject(task)
    db.session.commit()
    return jsonify(task_payload(task))


@app.route("/api/subjects", methods=["GET", "POST"])
@login_required
def subjects():
    """
    Subjects API:
    GET returns all subjects owned by the current user.
    POST creates a new subject with color swatch and selectable icon/logo.
    """
    if request.method == "GET":
        return jsonify([subject_payload(subject) for subject in Subject.query.filter_by(user_id=current_user.id).order_by(Subject.name.asc()).all()])
    data, error, status = parse_payload("name")
    if error:
        return error, status
    icon = str(data.get("icon", DEFAULT_SUBJECT_ICON)).strip()
    if icon not in SUBJECT_ICON_OPTIONS:
        return jsonify({"error": "Choose one of the available subject logos."}), 400
    subject = Subject(user_id=current_user.id, name=data["name"].strip(), color=str(data.get("color", "#3b82f6")), icon=icon)
    db.session.add(subject)
    db.session.flush()
    attach_existing_labels(subject)
    db.session.commit()
    return jsonify(subject_payload(subject)), 201


@app.route("/api/subjects/<int:subject_id>", methods=["PATCH", "DELETE"])
@login_required
def subject_detail(subject_id):
    subject = Subject.query.filter_by(id=subject_id, user_id=current_user.id).first_or_404()
    if request.method == "DELETE":
        db.session.delete(subject)
        db.session.commit()
        return jsonify({"message": "Subject deleted."})
    data = request.get_json() or {}
    if "name" in data:
        name = data["name"].strip()
        if name != subject.name:
            subject.name = name
            db.session.flush()
            for model in SUBJECT_RECORDS:
                model.query.filter_by(user_id=current_user.id, subject_id=subject.id).update(
                    {"subject": name}, synchronize_session=False)
            attach_existing_labels(subject)
    if "color" in data:
        subject.color = str(data["color"])
    if "icon" in data:
        icon = str(data["icon"]).strip()
        if icon not in SUBJECT_ICON_OPTIONS:
            return jsonify({"error": "Choose one of the available subject logos."}), 400
        subject.icon = icon
    db.session.commit()
    return jsonify(subject_payload(subject))


@app.route("/api/notes", methods=["GET", "POST"])
@login_required
def notes():
    """
    Notes API:
    GET returns all study notes owned by the current user.
    POST creates a new study note with title, content, and optional subject.
    """
    if request.method == "GET":
        return jsonify([note_payload(note) for note in Note.query.filter_by(user_id=current_user.id).order_by(Note.id.desc()).all()])
    data, error, status = parse_payload("title", "content")
    if error:
        return error, status
    note = Note(user_id=current_user.id, title=data["title"].strip(), content=data["content"], subject=str(data.get("subject", "")).strip())
    link_subject(note)
    db.session.add(note)
    try:
        db.session.commit()
    except OperationalError as database_error:
        # SQLite can briefly reject concurrent writes. Roll back the failed
        # transaction, record the root exception, and let the React form retry.
        db.session.rollback()
        logging.getLogger("studybuddy.notes").exception("Transient note save failure for user_id=%s", current_user.id)
        return jsonify({"error": "The note could not be saved because the local database is busy. Please try again."}), 503
    return jsonify(note_payload(note)), 201


@app.route("/api/notes/<int:note_id>", methods=["PATCH", "DELETE"])
@login_required
def note_detail(note_id):
    note = Note.query.filter_by(id=note_id, user_id=current_user.id).first_or_404()
    if request.method == "DELETE":
        db.session.delete(note)
        db.session.commit()
        return jsonify({"message": "Note deleted."})
    data = request.get_json() or {}
    if "pinned" in data and len(data) == 1:
        if not isinstance(data["pinned"], bool):
            return jsonify(error="Invalid pin setting."), 400
        note.pinned = data["pinned"]
    for field in ("title", "content", "subject"):
        if field in data:
            setattr(note, field, str(data[field]))
    if "subject" in data:
        link_subject(note)
    db.session.commit()
    return jsonify(note_payload(note))


@app.route("/api/notifications", methods=["GET", "PATCH"])
@login_required
def notifications():
    """
    Notifications API:
    GET returns all in-app notifications for the current user.
    PATCH marks a specific notification read or marks all notifications as read.
    """
    if request.method == "GET":
        return jsonify([notification_payload(notification) for notification in Notification.query.filter_by(user_id=current_user.id).order_by(Notification.id.desc()).all()])
    data = request.get_json() or {}
    query = Notification.query.filter_by(user_id=current_user.id)
    if data.get("mark_all_read"):
        query.update({"read": True})
    elif data.get("id"):
        notification = query.filter_by(id=int(data["id"])).first_or_404()
        notification.read = bool(data.get("read", True))
    db.session.commit()
    return jsonify({"message": "Notifications updated."})


def log_payload(log):
    return dict(id=log.id, subject_id=log.subject_id, subject=log.subject, hours=log.hours, date=log.date)


def save_log(log, creating=False):
    data = request.get_json() or {}
    subject = data.get("subject", log.subject)
    try:
        hours = float(data.get("hours", log.hours))
        day = date.fromisoformat(data.get("date", log.date))
        if not 0 < hours <= 24 or not subject or not subject.strip():
            raise ValueError
        if day > datetime.now(user_zone(current_user.timezone)).date():
            raise ValueError
    except (ValueError, TypeError):
        return jsonify(error="Choose a subject, a valid date through today and more than 0 up to 24 hours."), 400
    log.hours, log.date, log.subject = hours, day.isoformat(), subject.strip()
    link_subject(log)
    db.session.add(log)
    db.session.commit()
    return jsonify(log_payload(log)), 201 if creating else 200


@app.route("/api/study-logs", methods=["GET", "POST"])
@login_required
def study_logs():
    if request.method == "GET":
        logs = StudyLog.query.filter_by(user_id=current_user.id).order_by(StudyLog.date.desc(), StudyLog.id.desc())
        return jsonify([log_payload(log) for log in logs])
    return save_log(StudyLog(user_id=current_user.id), creating=True)


@app.route("/api/study-logs/<int:log_id>", methods=["PATCH", "DELETE"])
@login_required
def study_log_detail(log_id):
    log = StudyLog.query.filter_by(id=log_id, user_id=current_user.id).first_or_404()
    if request.method == "DELETE":
        db.session.delete(log)
        db.session.commit()
        return jsonify(message="Session deleted.")
    return save_log(log)


@app.delete("/api/notifications/<int:notification_id>")
@login_required
def delete_notification(notification_id):
    item = Notification.query.filter_by(id=notification_id, user_id=current_user.id).first_or_404()
    db.session.delete(item)
    db.session.commit()
    return jsonify(message="Notification deleted.")


@app.delete("/api/notifications")
@login_required
def clear_notifications():
    Notification.query.filter_by(user_id=current_user.id).delete()
    db.session.commit()
    return jsonify(message="Notifications cleared.")


@app.route("/api/preferences", methods=["GET", "PATCH"])
@login_required
def preferences():
    """Read or update the user's theme, goal frequencies, and reminder settings."""
    preference = Preference.query.filter_by(user_id=current_user.id).first()
    if not preference:
        preference = Preference(user_id=current_user.id, timezone=current_user.timezone or "UTC")
        db.session.add(preference)
        db.session.commit()
    if request.method == "PATCH":
        data = request.get_json() or {}
        if "theme" in data and data["theme"] in ("light", "dark"):
            preference.theme = data["theme"]
        if "timezone" in data:
            try:
                ZoneInfo(str(data["timezone"]))
            except (ValueError, ZoneInfoNotFoundError):
                return jsonify(error="Choose a valid timezone."), 400
            preference.timezone = str(data["timezone"])
            current_user.timezone = preference.timezone
        numeric_fields = {
            "daily_goal_hours": "Daily goal",
            "weekly_goal_hours": "Weekly goal",
            "monthly_goal_hours": "Monthly goal",
        }
        for field, label in numeric_fields.items():
            if field in data:
                try:
                    value = float(data[field])
                    maximum = {"daily_goal_hours": 24, "weekly_goal_hours": 168, "monthly_goal_hours": 744}[field]
                    if isinstance(data[field], bool) or not 0.5 <= value <= maximum:
                        return jsonify(error=f"{label} must be between 0.5 and {maximum} hours."), 400
                    setattr(preference, field, value)
                except (TypeError, ValueError):
                    return jsonify({"error": f"{label} must be a number."}), 400
        if "email_deadline_reminders" in data:
            if not isinstance(data["email_deadline_reminders"], bool):
                return jsonify(error="Choose whether to receive email reminders."), 400
            preference.email_deadline_reminders = data["email_deadline_reminders"]
        if "reminder_lead_hours" in data:
            try:
                lead_hours = int(data["reminder_lead_hours"])
            except (TypeError, ValueError):
                return jsonify({"error": "Reminder lead time must be a whole number of hours."}), 400
            if lead_hours not in REMINDER_LEAD_HOUR_OPTIONS:
                return jsonify({"error": "Choose a supported reminder lead time."}), 400
            preference.reminder_lead_hours = lead_hours
        db.session.commit()
    return jsonify(preference_payload(preference))


@app.route("/api/reminders/send", methods=["POST"])
@login_required
def send_reminders():
    """Check this user's upcoming tasks and deliver email/in-app reminders."""
    summary = send_deadline_reminders_for_user(current_user)
    summary["message"] = (f"New in-app reminders: {summary['in_app_created']}. "
                          f"Emails accepted by Gmail: {summary['emails_sent']}.")
    if summary["errors"]:
        summary["message"] += " " + summary["errors"][0]
    return jsonify(summary)


@app.route("/api/analytics", methods=["GET"])
@login_required
def analytics():
    """
    Analytics API Endpoint:
    Aggregates user study sessions using Pandas, generates a Matplotlib
    bar chart visualizing study hours per subject, and returns the plot
    as a base64-encoded PNG image string for frontend rendering.
    """
    query = StudyLog.query.filter_by(user_id=current_user.id)
    if "start" in request.args or "end" in request.args:
        try:
            start = date.fromisoformat(request.args.get("start", ""))
            end = date.fromisoformat(request.args.get("end", ""))
            if start > end:
                raise ValueError
        except ValueError:
            return jsonify(error="Choose a valid start and end date."), 400
        query = query.filter(StudyLog.date.between(start.isoformat(), end.isoformat()))
    logs = query.order_by(StudyLog.date.desc(), StudyLog.id.desc()).all()
    if not logs:
        return jsonify({"total_hours": 0.0, "sessions": [], "by_subject": [], "chart_base64": "", "has_data": False, "message": "Log a study session to create your first progress snapshot."})

    df = pd.DataFrame([{"subject": l.subject, "hours": l.hours} for l in logs])
    df = df.groupby("subject", as_index=False)["hours"].sum().sort_values("hours", ascending=False)
    labels = [textwrap.fill(name, width=24) for name in df["subject"]]
    values = df["hours"].tolist()
    # Matplotlib's font cache is shared even when figures are request-local.
    with chart_lock:
        height = 1.2 + sum(max(.58, .26 * (1 + name.count("\n"))) for name in labels)
        fig = Figure(figsize=(8, height), dpi=120, layout="constrained")
        ax = fig.subplots()
        bars = ax.barh(range(len(values)), values, color="#386bda", height=.56)
        ax.set_yticks(range(len(values)), labels, parse_math=False)
        ax.invert_yaxis()
        ax.set_xlim(0, max(values) * 1.3)
        ax.set_xlabel("Hours studied")
        ax.set_axisbelow(True)
        ax.grid(axis="x", color="#e6edf6")
        ax.spines[:].set_visible(False)
        ax.tick_params(length=0, pad=8)
        ax.bar_label(bars, labels=[f"{v:g} h" for v in values], padding=5)
        img_io = io.BytesIO()
        fig.savefig(img_io, format="png")
        chart_url = base64.b64encode(img_io.getvalue()).decode("ascii")
        fig.clear()

    return jsonify({
        "total_hours": round(float(df["hours"].sum()), 2),
        "sessions": [log_payload(log) for log in logs],
        "by_subject": df.to_dict("records"),
        "chart_base64": f"data:image/png;base64,{chart_url}",
        "has_data": True,
        "message": "Study hours aggregated from your logged sessions."
    })

@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve(path):
    if path != "" and os.path.exists(os.path.join(app.static_folder, path)):
        return send_from_directory(app.static_folder, path)
    return send_from_directory(app.static_folder, "index.html")

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
