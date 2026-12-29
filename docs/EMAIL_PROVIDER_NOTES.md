# Gmail SMTP for StudyBuddy

Set GMAIL_EMAIL to the sender address and GMAIL_APP_PASSWORD to a Google app password for that sender. Use Windows User Variables or environment variables for the Flask process. Restart the application after changes. Keep credentials out of source files. Only the sender needs Gmail.

Flask authenticates over TLS to smtp.gmail.com on port 465. It sends a separate message to each registered recipient. SMTP acceptance does not guarantee inbox placement. Check Gmail sending limits, spam folders and the Flask logs if a message is missing.

## Password recovery

Forgot password works independently of reminder preferences. Only the latest link works and expires after 30 minutes. The default app address is http://127.0.0.1:5000 so open the link on the server computer. For other devices, set STUDYBUDDY_PUBLIC_URL to the app's reachable HTTPS origin before requesting a new link. This variable does not publish the app.

## Deadlines

Each active user chooses a timezone, lead time and email opt-in in Profile. An optional task time uses the timezone saved in Profile. Changing the time resets the reminder schedule. Date-only tasks expire at the end of that day locally. The first reminder window opens 24, 48, 72 or 168 hours before expiry. During the last 12 hours only the final email is eligible. In-app notices work independently of email.

run.py checks active accounts at startup and every 15 minutes while running. An external scheduler can run python scripts/send_deadline_reminders.py every 15 minutes instead. Set STUDYBUDDY_REMINDER_WORKER=0 in the launching process to disable the local loop. A manual check in Notifications processes only the current account.

A five-minute database claim prevents concurrent checks from sending the same milestone. Failed deliveries remain eligible within the window. If the server loses connectivity after Gmail accepts a message but before acceptance is recorded, a retry could duplicate it.
