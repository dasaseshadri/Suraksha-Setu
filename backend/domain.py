"""Pure domain rules shared by the volunteer API and the agent tools. No FastAPI, no database: just dates and vocabulary."""
from datetime import UTC, date, datetime, timedelta
from typing import Literal

RENEWAL_WINDOW_DAYS = 30
# Why a family needs action, most urgent first. The families table sorts by the first reason a family has.
REASONS = ("deadline_running", "lapsed", "renewal_due", "visit_task", "unreviewed")

PolicyStatus = Literal["lapsed", "renewal_due", "active"]


def today() -> date:
    return datetime.now(UTC).date()


def now_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def policy_status(renewal_date: str, on: date) -> PolicyStatus:
    """`lapsed` once the renewal date has passed, `renewal_due` within RENEWAL_WINDOW_DAYS of it, otherwise `active`."""
    renewal = date.fromisoformat(renewal_date)
    if renewal < on:
        return "lapsed"
    return "renewal_due" if renewal <= on + timedelta(days=RENEWAL_WINDOW_DAYS) else "active"
