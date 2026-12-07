"""SQLite setup and seed data for HakkaDaily."""
import os
import sqlite3
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.getenv("DATABASE_PATH", os.path.join(BASE_DIR, "hakkadaily.db"))

LESSONS = [
    ("遠距開會訊號不好", "不好意思，我這邊訊號不太穩，可以再說一次嗎？", "失禮，𠊎這片个訊號無恁穩當，做得過講一擺無？", "Shidˋ liˊ, ngaiˇ liaˋ pienˇ ge sin hoˊ moˇ anˋ, zoˋ dedˋ goˋ gongˋ rhidˋ paiˊ moˇ?", "失禮＝不好意思；訊號＝sin hoˊ；過講一擺＝再說一次", "職場"),
    ("咖啡廳點美式不加糖", "請給我一杯美式咖啡，不加糖，謝謝。", "請分𠊎一杯美式咖啡，毋好加糖，承蒙你。", "Qinˋ bunˊ ngaiˇ rhidˋ buiˊ miˊ shidˋ kaˊ fiˊ, mˇ hoˋ gaˊ tongˇ, shin mungˇ ngiˇ.", "請分𠊎＝請給我；毋好＝不要；承蒙你＝謝謝", "日常"),
    ("週末要加班無法回家", "這禮拜工作比較忙，週末沒辦法回家，下次再回去。", "這禮拜頭路較忙，禮拜日無法度轉屋下，下擺正轉去。", "Liˋ baiˊ gibˋ teu luˊ kaˋ mongˇ, liˋ baiˊ ngidˋ moˇ fabˋ tuˊ zhonˋ vugˋ haˊ, haˋ baiˋ zhangˋ zhonˋ hiˊ.", "頭路＝工作；轉屋下＝回家；下擺＝下次", "家庭"),
    ("同事問午餐吃什麼", "中午一起去吃飯嗎？我想吃附近那間麵店。", "暗晡頭共下去食飯無？𠊎想食附近該間麵店。", "Amˋ buˊ teu kiung haˊ hiˊ shid fanˊ moˇ? Ngaiˇ siongˋ shid funˋ kiˊ geˋ gienˊ mien dianˋ.", "共下＝一起；該間＝那間；食飯＝吃飯", "職場"),
    ("下班去市場買菜", "下班後想去市場買一些青菜，今天有新鮮的嗎？", "下班了想去市場買兜青菜，今晡日有鮮个無？", "Haˊ banˊ liauˊ siongˋ hiˊ shiˊ chongˊ maiˊ deuˊ qiangˊ coiˋ, gimˊ buˊ ngidˋ iuˊ xienˊ geˋ moˇ?", "買兜＝買一些；今晡日＝今天；鮮＝新鮮", "日常"),
    ("下雨提醒家人帶傘", "外面下雨了，出門記得帶傘喔。", "外背落水咧，出門記得擎遮喔。", "Ngai boiˊ logˋ suiˋ leˊ, chud munˇ giˋ dedˋ kiangˇ zaˊ o.", "外背＝外面；落水＝下雨；擎遮＝撐傘", "家庭"),
]


@contextmanager
def get_db():
    os.makedirs(os.path.dirname(os.path.abspath(DB_PATH)), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    with get_db() as db:
        db.execute("""CREATE TABLE IF NOT EXISTS lessons (
            id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, mandarin TEXT NOT NULL,
            hakka TEXT NOT NULL, romanization TEXT NOT NULL, vocabulary TEXT NOT NULL, category TEXT NOT NULL)""")
        db.execute("""CREATE TABLE IF NOT EXISTS mission_state (
            id INTEGER PRIMARY KEY CHECK (id = 1), streak INTEGER NOT NULL DEFAULT 0,
            last_completed TEXT, completed_weeks TEXT NOT NULL DEFAULT '')""")
        if db.execute("SELECT COUNT(*) FROM lessons").fetchone()[0] == 0:
            db.executemany("INSERT INTO lessons (title, mandarin, hakka, romanization, vocabulary, category) VALUES (?, ?, ?, ?, ?, ?)", LESSONS)
        db.execute("INSERT OR IGNORE INTO mission_state (id, streak, last_completed, completed_weeks) VALUES (1, 0, NULL, '')")


def update_mission(today=None):
    today = today or datetime.now(ZoneInfo("Asia/Taipei")).date()
    week = today.isocalendar()
    week_key = f"{week.year}-W{week.week:02d}"
    with get_db() as db:
        row = db.execute("SELECT * FROM mission_state WHERE id=1").fetchone()
        weeks = [item for item in row["completed_weeks"].split(",") if item]
        if week_key in weeks:
            return {"streak": row["streak"], "completed": True, "already_completed": True, "last_completed": row["last_completed"]}
        last = date.fromisoformat(row["last_completed"]) if row["last_completed"] else None
        last_week = last.isocalendar() if last else None
        last_monday = last - timedelta(days=last.isoweekday() - 1) if last else None
        this_monday = today - timedelta(days=today.isoweekday() - 1)
        consecutive = bool(last_monday and (this_monday - last_monday).days == 7)
        streak = row["streak"] + 1 if consecutive else 1
        weeks.append(week_key)
        db.execute("UPDATE mission_state SET streak=?, last_completed=?, completed_weeks=? WHERE id=1", (streak, today.isoformat(), ",".join(weeks[-104:])))
    return {"streak": streak, "completed": True, "already_completed": False, "last_completed": today.isoformat()}
