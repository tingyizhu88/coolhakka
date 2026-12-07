# HakkaDaily｜客語日日練

為都市客家上班族設計的手機優先客語練習 Web App。使用 Flask、SQLite 與原生 JavaScript；首次啟動會自動建表並寫入六組生活情境題庫。沒有 OpenAI API Key 時，口說教練會切換到內建情境回覆。

## 本機啟動

需要 Python 3.11 或更新版本。

```bash
python -m venv .venv
# macOS / Linux
source .venv/bin/activate
# Windows PowerShell：改用 .venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

開啟 http://localhost:5000。SQLite 資料庫 `hakkadaily.db` 會在首次啟動時建立。可選擇將 `.env.example` 複製為 `.env`，加入 `OPENAI_API_KEY` 與選用的 `OPENAI_MODEL`；沒有金鑰時使用本機規則引擎。請勿將 `.env` 提交至 GitHub。

## 功能

- 今日微學習：六組職場、家庭與生活情境，含國語、客語漢字、拼音與詞彙說明；瀏覽器 SpeechSynthesis 播放，並提供麥克風錄音／模擬評分回饋。
- AI 教練：家庭電話與市場買菜角色扮演，支援文字及瀏覽器語音辨識；設定 OpenAI 金鑰後使用模型生成接話及道地說法，呼叫失敗會自動回退至規則引擎。
- 親情任務：SQLite 記錄每週電話打卡與連續週數。腔調與提醒時段保存在本機瀏覽器。

## GitHub 與 Render 部署

1. 在 GitHub 建立 repository，於本專案目錄執行 `git init`（若尚未初始化）、`git add .`、`git commit -m "Build HakkaDaily app"`，再設定 GitHub remote 並推送。
2. 在 Render 選擇 **New → Blueprint**，連接 GitHub repository 並套用根目錄的 `render.yaml`。設定 `OPENAI_API_KEY` 為 Render 環境變數；可留空而使用內建回覆。
3. Render 會依序執行 `pip install -r requirements.txt` 和 `gunicorn app:app`。部署完成後即可用 Render 提供的 URL 開啟。

Render Web Service 的本機檔案系統預設為暫存空間，重啟或重新部署後 SQLite 資料可能重置。正式保留使用者打卡時，請為服務掛載 Render Persistent Disk，並設定環境變數 `DATABASE_PATH=/var/data/hakkadaily.db`；磁碟功能依 Render 方案而定。種子題庫會在資料表為空時自動補入。

## API

- `GET /api/lessons`：取得情境題庫。
- `POST /api/coach`：JSON `{ "message": "...", "scene": "family" }`，`scene` 可用 `family` 或 `market`。
- `GET /api/mission`：取得任務進度。
- `POST /api/mission/complete`：完成本週親情任務；同一週重複呼叫不會重複增加週數。

## 注意

語音示範使用裝置與瀏覽器提供的語音音色，發音品質依平台而異。錄音按鈕會在瀏覽器允許時取得麥克風並提供模擬分數，不會上傳或儲存錄音；不支援錄音的環境會展示降級互動。語音輸入依賴瀏覽器 Speech Recognition 支援。
