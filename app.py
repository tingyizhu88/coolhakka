"""HakkaDaily Flask application."""
import json
import os
from datetime import datetime
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request
from flask_cors import CORS

from database import get_db, init_db, update_mission

load_dotenv()
app = Flask(__name__)
CORS(app)

with app.app_context():
    init_db()


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/api/lessons")
def lessons():
    with get_db() as db:
        rows = db.execute("SELECT * FROM lessons ORDER BY id").fetchall()
    return jsonify([dict(row) for row in rows])


def local_coach_reply(message, scene):
    if scene == "market":
        return {"reply": "好啊，恁想食麼个？這兜菜都當新鮮，慢慢看無要緊。", "suggestion": "試講：「阿姨，請問這个仰般賣？做得請你摎𠊎秤半斤無？」", "source": "local"}
    if any(word in message for word in ("冷", "天氣", "穿", "好無", "食飽")):
        return {"reply": "有啦，毋使掛心！你自家在都市上班也愛照顧身體，毋好忒輓正睡。", "suggestion": "關心屋下人可以講：「天時恁冷，衫褲愛著燒兜，毋好冷著咧！」", "source": "local"}
    if any(word in message for word in ("你好", "食飽", "媽", "阿姆", "電話")):
        return {"reply": "喂，聽著你个聲當歡喜喔！最近頭路有較輕鬆無？有閒就轉來食飯。", "suggestion": "可以加一句：「阿姆，你最近身體好無？有閒𠊎就轉屋下看你。」", "source": "local"}
    return {"reply": "係喔，恁樣！你慢慢講，𠊎有在聽。這禮拜有食飽睡好無？", "suggestion": "接話時可以講：「係喔，𠊎知咧。你最近過得好無？」讓對話更自然。", "source": "local"}


def generate_coach_reply(message, scene):
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        return local_coach_reply(message, scene)
    try:
        from openai import OpenAI
        client = OpenAI(api_key=api_key)
        scene_name = "傳統市場買菜" if scene == "market" else "和在老家的媽媽通電話"
        response = client.chat.completions.create(
            model=os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
            messages=[
                {"role": "system", "content": f"你是親切、疼惜子女的客家長輩，正在進行「{scene_name}」角色扮演。請用簡短自然的客語（可混用客語漢字）接話。回覆必須是 JSON，欄位 reply 是長輩說的話，suggestion 是一句更道地客語建議。"},
                {"role": "user", "content": message},
            ], response_format={"type": "json_object"}, temperature=0.7,
        )
        result = json.loads(response.choices[0].message.content)
        return {"reply": result.get("reply", "係喔，你慢慢講。"), "suggestion": result.get("suggestion", "試著用客語多講一兩句。"), "source": "openai"}
    except Exception:
        app.logger.exception("OpenAI coach unavailable; using local fallback")
        return local_coach_reply(message, scene)


@app.post("/api/coach")
def coach():
    payload = request.get_json(silent=True) or {}
    message = str(payload.get("message", "")).strip()
    scene = str(payload.get("scene", "family"))
    if not message:
        return jsonify({"error": "請先輸入一句話，再和教練練習喔。"}), 400
    if len(message) > 1000:
        return jsonify({"error": "訊息請控制在 1000 字以內。"}), 400
    return jsonify(generate_coach_reply(message, scene))


@app.post("/api/mission/complete")
def mission_complete():
    return jsonify(update_mission(datetime.now(ZoneInfo("Asia/Taipei")).date()))


@app.get("/api/mission")
def mission_status():
    with get_db() as db:
        row = db.execute("SELECT * FROM mission_state WHERE id = 1").fetchone()
    return jsonify(dict(row))


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=os.getenv("FLASK_DEBUG") == "1")
