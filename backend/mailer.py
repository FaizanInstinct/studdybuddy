"""One Gmail SMTP envelope per recipient. Never log credentials or email bodies."""
import os
import re
import smtplib
import ssl
from contextlib import contextmanager
from email.message import EmailMessage
from email.utils import formatdate, make_msgid


class DeliveryError(RuntimeError):
    pass


def setting(name):
    if name in os.environ:
        return os.environ[name].strip()
    # An already-open Windows terminal may predate the saved user variables.
    if os.name == "nt":
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as key:
                return winreg.QueryValueEx(key, name)[0].strip()
        except OSError:
            pass
    return ""


def valid_address(value):
    return value.isascii() and re.fullmatch(r"[^\s@,;<>:()]+@[^\s@,;<>:()]+", value)


@contextmanager
def gmail_connection():
    sender = setting("GMAIL_EMAIL")
    password = "".join(setting("GMAIL_APP_PASSWORD").split())
    if not valid_address(sender) or not password:
        raise DeliveryError("Configure GMAIL_EMAIL and GMAIL_APP_PASSWORD on the server.")
    try:
        smtp = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15, context=ssl.create_default_context())
        try:
            smtp.login(sender, password)
            yield smtp, sender
        finally:
            # A failure during QUIT must not cause a retry after acceptance.
            try:
                smtp.quit()
            except OSError:
                smtp.close()
    except smtplib.SMTPAuthenticationError as exc:
        raise DeliveryError("Gmail rejected the sender login. Check the app password.") from exc
    except smtplib.SMTPException as exc:
        raise DeliveryError("Gmail did not accept the email. Check the recipient and sending limits.") from exc
    except (OSError, ValueError) as exc:
        raise DeliveryError("Could not complete the secure connection to Gmail.") from exc


def send_gmail_email(recipient, subject, text_body, html_body):
    if not valid_address(recipient):
        raise DeliveryError("The account email address is invalid.")
    with gmail_connection() as (smtp, sender):
        message = EmailMessage()
        message["From"] = f"StudyBuddy <{sender}>"
        message["To"] = recipient
        message["Subject"] = " ".join(subject.splitlines())
        message["Date"] = formatdate(localtime=True)
        message["Message-ID"] = make_msgid(domain=sender.split("@")[1])
        message.set_content(text_body)
        template = f"""
        <div style="background:#eff4fc;padding:24px;font:16px/1.6 Arial,sans-serif;color:#192947">
          <div style="max-width:550px;margin:auto;background:white;border-radius:16px;overflow:hidden">
            <div style="padding:18px 28px;background:#234fb2;color:white;font-size:22px;font-weight:bold">StudyBuddy</div>
            <div style="padding:10px 28px 24px">{html_body}</div>
            <div style="border-top:1px solid #dae2ef;padding:18px 28px;color:#54647e;font-size:13px">
              Sent to your registered StudyBuddy account. Manage deadline reminders in Profile.
            </div>
          </div>
        </div>"""
        message.add_alternative(template, subtype="html")
        if smtp.send_message(message, from_addr=sender, to_addrs=[recipient]):
            raise DeliveryError("Gmail declined the recipient.")
