"""Run in its own process with python -m unittest discover -s tests."""
from urllib.parse import parse_qs, urlsplit
import smtplib
import os
import unittest
from datetime import datetime, timezone, timedelta
from unittest.mock import patch

os.environ["STUDYBUDDY_DATABASE_URI"] = "sqlite:///:memory:"
from backend.app import (app, db, ensure_sqlite_schema, User, Task, Preference,
                         send_deadline_reminders_for_user)


class WorkspaceTests(unittest.TestCase):
    def setUp(self):
        self.assertEqual(app.config["SQLALCHEMY_DATABASE_URI"], "sqlite:///:memory:")
        app.testing = True
        with app.app_context():
            db.drop_all()
            db.create_all()
            ensure_sqlite_schema()
            for uid in (1, 2):
                db.session.add(User(id=uid, name=str(uid), email=f"{uid}@example.org",
                                    password_hash="unused", status="ACTIVE"))
                db.session.flush()
                db.session.add(Preference(user_id=uid, email_deadline_reminders=True,
                                          reminder_lead_hours=48, timezone="Asia/Karachi"))
                db.session.add(Task(user_id=uid, title="Report", subject=f"Class {uid}",
                                    due_date="2026-03-03"))
            db.session.commit()
        self.a, self.b = app.test_client(), app.test_client()
        for uid, client in enumerate((self.a, self.b), 1):
            with client.session_transaction() as session:
                session["_user_id"] = str(uid)
        self.transport = patch("backend.mailer.smtplib.SMTP_SSL")
        self.smtp = self.transport.start().return_value
        self.addCleanup(self.transport.stop)
        self.send = self.smtp.send_message
        self.send.return_value = {}
        env = patch.dict(os.environ, GMAIL_EMAIL="sender@gmail.com", GMAIL_APP_PASSWORD="fake",
                         STUDYBUDDY_PUBLIC_URL="https://study.example.org")
        env.start()
        self.addCleanup(env.stop)

    def check(self, uid, day=2, hour=4):
        with app.app_context():
            return send_deadline_reminders_for_user(db.session.get(User, uid),
                now=datetime(2026, 3, day, hour, tzinfo=timezone.utc))

    def test_owners_and_windows(self):
        self.assertEqual(self.check(1, 1, 18)["eligible"], 0)
        self.assertEqual(self.check(1)["emails_sent"], 1)
        self.assertEqual(self.check(1)["emails_sent"], 0)
        self.assertEqual(self.b.get("/api/notifications").json, [])
        notice = self.a.get("/api/notifications").json[0]
        self.assertIn("Class 1", notice["message"])
        self.assertEqual(self.b.patch("/api/notifications", json={"id": notice["id"]}).status_code, 404)
        self.assertEqual(self.b.post("/api/reminders/send", headers={"X-StudyBuddy-User":"1"}, json={}).status_code, 409)
        self.assertEqual(self.check(2, 3, 8)["emails_sent"], 1)
        self.assertEqual(self.check(1, 3, 19)["eligible"], 0)
        self.assertEqual(self.send.call_count, 2)
        for uid, call in enumerate(self.send.call_args_list, 1):
            msg = call.args[0]
            self.assertEqual(call.kwargs["to_addrs"], [f"{uid}@example.org"])
            self.assertEqual(str(msg["To"]), f"{uid}@example.org")
            self.assertIn(f"Class {uid}", msg.get_body().get_content())
            self.assertEqual(call.kwargs["from_addr"], "sender@gmail.com")

    def test_retry_and_reschedule(self):
        self.send.side_effect = TimeoutError()
        result = self.check(1)
        self.assertTrue(result["errors"])
        self.assertEqual(result["in_app_created"], 1)
        self.send.side_effect = None
        self.assertEqual(self.check(1)["emails_sent"], 1)
        self.assertEqual(self.check(1, 3, 10)["emails_sent"], 1)
        self.assertEqual(self.check(1, 3, 11)["emails_sent"], 0)
        self.a.patch("/api/tasks/1", json={"due_date":"2026-03-04"})
        self.assertEqual(self.check(1, 3)["in_app_created"], 1)
        self.assertEqual(len(self.a.get("/api/notifications").json), 2)

    def test_opt_out_and_same_title(self):
        self.a.patch("/api/preferences", json={"email_deadline_reminders":False})
        self.a.post("/api/tasks", json={"title":"Report", "due_date":"2026-03-03"})
        self.a.post("/api/tasks", json={"title":"Done", "due_date":"2026-03-03", "completed":True})
        self.assertEqual(self.check(1)["in_app_created"], 2)
        self.send.assert_not_called()

    def test_manual_then_scheduled(self):
        from scripts.send_deadline_reminders import sweep
        from zoneinfo import ZoneInfo
        due = datetime.now(ZoneInfo("Asia/Karachi")).date() + timedelta(days=1)
        with app.app_context():
            Task.query.update({"due_date": due.isoformat()})
            db.session.commit()
        response = self.a.post("/api/reminders/send", json={"user_id":2, "email":"2@example.org"})
        self.assertEqual(response.json["emails_sent"], 1)
        self.assertEqual(self.b.get("/api/notifications").json, [])
        sweep()
        sweep()
        self.assertEqual(self.send.call_count, 2)
        for i, client in enumerate((self.a, self.b), 1):
            self.assertEqual(len(client.get("/api/notifications").json), 1)
            self.assertEqual(self.send.call_args_list[i-1].kwargs["to_addrs"], [f"{i}@example.org"])

    def test_reset(self):
        client = app.test_client()
        url = "/api/auth/password-reset/request"
        confirm = "/api/auth/password-reset/confirm"
        for uid in (1, 2):
            email = f"{uid}@example.org"
            response = client.post(url, json={"email": email})
            self.assertNotIn("reset_token", response.get_data(as_text=True))
            call = self.send.call_args
            self.assertEqual(call.kwargs["to_addrs"], [email])
            body = call.args[0].get_body(preferencelist=("plain",)).get_content()
            link = next(line for line in body.splitlines() if line.startswith("https://"))
            self.assertEqual(urlsplit(link).hostname, "study.example.org")
            token = parse_qs(urlsplit(link).fragment)["reset_token"][0]
            password = f"new-password-{uid}"
            data = dict(token=token, new_password=password, confirmation=password)
            self.assertEqual(client.post(confirm, json=data).status_code, 200)
            self.assertEqual((self.a if uid == 1 else self.b).get("/api/tasks").status_code, 401)
            self.assertEqual(client.post(confirm, json=data).status_code, 400)
            login = client.post("/api/auth/login", json=dict(email=email, password=password))
            self.assertEqual(login.json["user"]["id"], uid)
            client.post("/api/auth/logout")
        self.assertEqual(self.send.call_count, 2)

    def test_failed_login_no_reset_link(self):
        self.smtp.login.side_effect = smtplib.SMTPAuthenticationError(535, b"denied")
        url = "/api/auth/password-reset/request"
        response = self.a.post(url, json={"email":"1@example.org"})
        self.assertEqual(response.json, self.a.post(url, json={"email":"missing@example.org"}).json)
        self.assertEqual(set(response.json), {"message"})
        self.assertTrue(self.check(1)["errors"])
        self.send.assert_not_called()

    def test_overlap(self):
        def concurrent_check(*args, **kwargs):
            self.assertEqual(self.check(1)["emails_sent"], 0)
            return {}
        self.send.side_effect = concurrent_check
        self.assertEqual(self.check(1)["emails_sent"], 1)
        self.send.assert_called_once()

    def test_subject_links(self):
        subject = self.a.post("/api/subjects", json={"name":"Physics"}).json
        self.assertEqual(self.a.post("/api/subjects", json={"name":" physics "}).status_code, 409)
        self.assertEqual(self.b.post("/api/subjects", json={"name":"Physics"}).status_code, 201)
        records = {"plans": {"title":"Revision"}, "tasks":{"title":"Quiz"},
                   "notes":{"title":"Forces", "content":"Review"},
                   "study-logs":{"hours":1, "date":"2025-01-01"}}
        ids = {}
        for route, data in records.items():
            response = self.a.post("/api/"+route, json=dict(data, subject="physics"))
            self.assertEqual(response.status_code, 201)
            self.assertEqual(response.json["subject_id"], subject["id"])
            ids[route] = response.json["id"]
        path = f"/api/subjects/{subject['id']}"
        self.assertEqual(self.b.patch(path, json={"name":"Other"}).status_code, 404)
        self.assertEqual(self.a.patch(path, json={"name":"Mechanics"}).status_code, 200)
        self.assertEqual(self.b.get("/api/subjects").json[0]["name"], "Physics")
        for linked in (True, False):
            if not linked:
                self.assertEqual(self.a.delete(path).status_code, 200)
            for route, uid in ids.items():
                record = next(r for r in self.a.get("/api/"+route).json if r["id"] == uid)
                self.assertEqual(record["subject"], "Mechanics")
                self.assertEqual(record["subject_id"], subject["id"] if linked else None)

    def test_plan_delete_choices(self):
        for choice in ("", "?tasks=delete"):
            plan = self.a.post("/api/plans", json={"title":"Exam"}).json
            path = f"/api/plans/{plan['id']}"
            task = self.a.post("/api/tasks", json={"title":"Read", "plan_id":str(plan["id"])}).json
            self.assertEqual(self.b.delete(path + "?tasks=delete").status_code, 404)
            self.assertEqual(self.a.delete(path+"?tasks=invalid").status_code, 400)
            self.assertEqual(self.a.delete(path+choice).status_code, 200)
            remaining = {t["id"]: t for t in self.a.get("/api/tasks").json}
            if choice:
                self.assertNotIn(task["id"], remaining)
            else:
                self.assertIsNone(remaining[task["id"]]["plan_id"])
            self.assertIn(1, remaining)

    def test_invalid_input(self):
        for path, data in [
            ("tasks", dict(title="Quiz", due_date="2026-02-30")),
            ("tasks", dict(title="Quiz", plan_id="abc")),
            ("tasks", dict(title="Quiz", priority="other")),
            ("plans", dict(title="Exam", start_date="2026-01-02", end_date="2026-01-01")),
            ("notes", dict(title="  ", content="text")),
            ("auth/register", dict(name="Student", email="bad", password="longpassword")),
            ("auth/register", dict(name="Student", email="student@example.org", password="short")),
            ("auth/register", dict(name="Student", email="student@example.org", password="a"*73)),
        ]:
            self.assertEqual(self.a.post("/api/"+path, json=data).status_code, 400, path)
        self.assertEqual(self.a.patch("/api/tasks/1", json={"title":" "}).status_code, 400)
        self.assertEqual(self.a.patch("/api/preferences", json={"daily_goal_hours":25}).status_code, 400)
        self.assertEqual(self.a.post("/api/tasks", json={"title":"Quiz"}, headers={"Origin":"https://other.example"}).status_code, 403)

    def test_session_lifetime(self):
        import bcrypt
        from unittest.mock import patch
        import time
        with app.app_context():
            db.session.get(User, 1).password_hash = bcrypt.hashpw(b"temporary", bcrypt.gensalt(4)).decode()
            db.session.commit()
        client = app.test_client()
        response = client.post("/api/auth/login", json={"email":"1@example.org","password":"temporary"})
        self.assertEqual(response.status_code, 200)
        self.assertIn("HttpOnly", response.headers["Set-Cookie"])
        self.assertIn("SameSite=Lax", response.headers["Set-Cookie"])
        self.assertEqual(client.get("/api/tasks").status_code, 200)
        with patch("time.time", return_value=time.time()+9*3600):
            self.assertEqual(client.get("/api/tasks").status_code, 401)

    def test_log_history_and_range(self):
        for day in ("2025-01-02", "2025-01-31", "2025-02-01"):
            response = self.a.post("/api/study-logs", json=dict(hours=2, subject="Art", date=day))
            self.assertEqual(response.status_code, 201)
        path = "/api/study-logs/" + str(response.json["id"])
        self.assertEqual(self.b.patch(path, json={"hours":4}).status_code, 404)
        self.assertEqual(self.b.delete(path).status_code, 404)
        self.assertEqual(self.a.patch(path, json={"hours":0}).status_code, 400)
        self.assertEqual(self.a.patch(path, json=dict(hours=1.25, subject="Math", date="2025-01-02")).status_code, 200)
        result = self.a.get("/api/analytics?start=2025-01-02&end=2025-01-02").json
        self.assertEqual(result["total_hours"], 3.25)
        self.assertEqual(len(result["sessions"]), 2)
        self.assertEqual(len(result["by_subject"]), 2)
        self.assertFalse(self.a.get("/api/analytics?start=2025-02-01&end=2025-02-28").json["has_data"])
        self.assertEqual(self.a.get("/api/analytics?start=2025-02-01&end=2025-01-01").status_code, 400)
        self.assertEqual(self.a.delete(path).status_code, 200)
        self.assertEqual(self.a.get("/api/dashboard").json["stats"]["study_hours"], 4)

    def test_notification_controls(self):
        self.check(1)
        self.check(2)
        path = "/api/notifications"
        nid = self.a.get(path).json[0]["id"]
        for read in (True, False):
            self.a.patch(path, json={"id":nid, "read":read})
            self.assertEqual(self.a.get(path).json[0]["read"], read)
        self.assertEqual(self.b.delete(f"{path}/{nid}").status_code, 404)
        self.assertEqual(self.a.delete(f"{path}/{nid}").status_code, 200)
        self.assertEqual(self.check(1)["in_app_created"], 0)
        self.assertEqual(self.a.get(path).json, [])
        self.assertEqual(len(self.b.get(path).json), 1)
        self.assertEqual(self.b.delete(path).status_code, 200)
        self.assertEqual(self.b.get(path).json, [])

    def test_timed_deadline(self):
        self.a.patch("/api/preferences", json={"timezone":"Asia/Karachi"})
        path = "/api/tasks/1"
        self.assertEqual(self.a.patch(path, json={"due_time":"25:01"}).status_code, 400)
        self.assertEqual(self.a.post("/api/tasks", json=dict(title="X", due_time="12:00")).status_code, 400)
        result = self.a.patch(path, json={"due_time":"14:00"}).json
        self.assertEqual(result["deadline_at"], "2026-03-03T09:00:00+00:00")
        self.assertEqual(self.check(1,1,8)["eligible"], 0)
        self.assertEqual(self.check(1,1,9)["emails_sent"], 1)
        self.assertIn("14:00", self.send.call_args.args[0].get_body().get_content())
        self.assertEqual(self.check(1,2,21)["emails_sent"], 1)
        self.assertEqual(self.check(1,3,9)["eligible"], 0)
        self.a.patch(path, json={"due_time":"16:00"})
        self.assertEqual(self.check(1,3,9)["emails_sent"], 1)
        self.assertEqual(self.a.patch(path, json={"due_time":""}).json["deadline_at"], "2026-03-03T19:00:00+00:00")

    def test_dashboard_streak_deadlines_and_plans(self):
        today = datetime.now(timezone.utc).date()
        for offset in (6, 5):
            self.a.post("/api/study-logs", json=dict(subject="Art", hours=2, date=(today-timedelta(days=offset)).isoformat()))
        self.assertEqual(self.a.get("/api/dashboard").json["stats"]["current_streak"], 0)
        for offset in (2, 1):
            self.a.post("/api/study-logs", json=dict(subject="Art", hours=2, date=(today-timedelta(days=offset)).isoformat()))
        self.assertEqual(self.a.get("/api/dashboard").json["stats"]["current_streak"], 2)
        self.a.post("/api/study-logs", json=dict(subject="Art", hours=5, date=today.isoformat()))
        plan = self.a.post("/api/plans", json={"title":"Finals"}).json
        self.a.patch("/api/tasks/1", json={"plan_id":plan["id"], "due_date":(today-timedelta(days=1)).isoformat()})
        self.a.post("/api/tasks", json={"title":"Upcoming","due_date":(today+timedelta(days=2)).isoformat()})
        result = self.a.get("/api/dashboard").json
        self.assertEqual(result["stats"]["current_streak"], 3)
        self.assertEqual(result["goal"]["percent"], 100)
        self.assertEqual(result["overdue_count"], 1)
        self.assertEqual(len(result["deadlines"]), 1)
        self.assertEqual(result["stats"]["active_plans"], 1)
        self.a.patch("/api/tasks/1", json={"completed":True})
        self.assertEqual(self.a.get("/api/dashboard").json["stats"]["active_plans"], 0)
        self.a.patch("/api/tasks/1", json={"completed":False})
        self.assertEqual(self.a.get("/api/dashboard").json["stats"]["active_plans"], 1)

    def test_theme_only_patch(self):
        path = "/api/preferences"
        before = self.a.get(path).json
        self.a.patch(path, json={"theme":"dark"})
        self.assertEqual(self.a.get(path).json, dict(before, theme="dark"))
        self.assertEqual(self.b.get(path).json["theme"], "light")

    def test_email_history_isolation(self):
        self.assertEqual(self.a.post("/api/email/test", json={"email":"2@example.org"}).status_code, 200)
        self.assertEqual(self.send.call_args.kwargs["to_addrs"], ["1@example.org"])
        self.assertEqual(self.a.post("/api/email/test").status_code, 429)
        self.assertEqual(self.b.get("/api/email/history").json, [])
        self.check(1)
        self.a.post("/api/auth/password-reset/request", json={"email":"1@example.org"})
        rows = self.a.get("/api/email/history").json
        self.assertEqual([r["kind"] for r in rows], ["Password reset", "Deadline reminder", "Test email"])
        self.assertTrue(all(r["accepted"] for r in rows))
        self.assertNotIn("reset_token", str(rows))
        self.send.side_effect = TimeoutError()
        self.assertEqual(self.b.post("/api/email/test").status_code, 502)
        self.assertFalse(self.b.get("/api/email/history").json[0]["accepted"])

    def test_note_pin(self):
        note = self.a.post("/api/notes", json={"title":"A","content":"Text"}).json
        path = "/api/notes/" + str(note["id"])
        self.assertFalse(note["pinned"])
        self.assertEqual(self.b.patch(path,json={"pinned":True}).status_code,404)
        self.assertTrue(self.a.patch(path,json={"pinned":True}).json["pinned"])
        self.assertTrue(self.a.patch(path,json={"title":"B"}).json["pinned"])
        self.assertFalse(self.a.patch(path,json={"pinned":False}).json["pinned"])

    def test_charts(self):
        self.assertFalse(self.a.get("/api/analytics").json["has_data"])
        for client, subject, hours in [(self.a,"Math",1.25),(self.a,"Math",2),(self.b,"Art",5)]:
            r = client.post("/api/study-logs", json=dict(subject=subject, hours=hours, date="2025-01-01"))
            self.assertEqual(r.status_code, 201)
        for client, subject, hours in [(self.a,"Math",3.25),(self.b,"Art",5)]:
            result = client.get("/api/analytics").json
            self.assertEqual(result["by_subject"], [{"subject":subject,"hours":hours}])
            self.assertEqual(result["total_hours"], hours)
            self.assertTrue(result["chart_base64"].startswith("data:image/png;base64,iVBOR"))
        for value in ("NaN", "inf", -1, 25):
            self.assertEqual(self.a.post("/api/study-logs", json=dict(subject="Math", hours=value, date="2025-01-01")).status_code, 400)
