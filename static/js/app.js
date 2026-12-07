"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = { scene: "family", lessons: [], mission: null, mediaRecorder: null, recordingTimer: null, recognition: null, toastTimer: null };
const settings = { dialect: localStorage.getItem("hd-dialect") || "四縣腔", reminder: localStorage.getItem("hd-reminder") || "20:00" };

function escapeHTML(value) { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function showToast(message) { const toast = $("#toast"); toast.textContent = message; toast.classList.add("visible"); clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => toast.classList.remove("visible"), 2400); }
async function api(url, options = {}) { const response = await fetch(url, { headers: { "Content-Type": "application/json", ...(options.headers || {}) }, ...options }); const body = await response.json(); if (!response.ok) throw new Error(body.error || "連線暫時不穩，請稍後再試。"); return body; }

function renderLessons(lessons) {
  $("#lesson-count").textContent = `${lessons.length} 個情境`;
  $("#lesson-list").innerHTML = lessons.map((lesson, index) => `<article class="lesson-card" data-lesson="${index}"><div class="lesson-top"><span class="category-tag">${escapeHTML(lesson.category)}</span><span class="lesson-number">DAILY ${String(index + 1).padStart(2, "0")}</span></div><h3>${escapeHTML(lesson.title)}</h3><p class="mandarin">${escapeHTML(lesson.mandarin)}</p><p class="hakka-line">${escapeHTML(lesson.hakka)}</p><p class="romanization">${escapeHTML(lesson.romanization)}</p><div class="vocabulary">✦　${escapeHTML(lesson.vocabulary)}</div><div class="lesson-actions"><button class="audio-button" data-action="speak"><span>▶</span> 播放示範</button><button class="record-button" data-action="record">🎙 按住跟讀</button></div></article>`).join("");
}
function applySettings() { $("#dialect-label").textContent = settings.dialect; $("#dialect-select").value = settings.dialect; $("#reminder-time").value = settings.reminder; }
function switchView(name) { $$(".view").forEach(view => view.classList.toggle("active", view.id === `view-${name}`)); $$(".nav-item").forEach(item => item.classList.toggle("active", item.dataset.view === name)); window.scrollTo({ top: 0, behavior: "smooth" }); }

function speak(text) {
  if (!("speechSynthesis" in window)) return showToast("這個瀏覽器目前不支援語音播放，請跟著客語文字練習。");
  window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(text); utterance.lang = "zh-TW"; utterance.rate = 0.82;
  utterance.onstart = () => showToast("正在播放語音示範…"); utterance.onerror = () => showToast("此裝置沒有可用的語音音色，請跟著文字練習。"); window.speechSynthesis.speak(utterance);
}
function setRecordButton(button, recording) { button.classList.toggle("recording", recording); button.innerHTML = recording ? "● 錄音中…" : "🎙 按住跟讀"; }
async function beginRecording(button) {
  if (state.mediaRecorder?.state === "recording") return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { button.dataset.recording = "true"; setRecordButton(button, true); showToast("正在示範跟讀評分…"); state.recordingTimer = setTimeout(() => finishRecording(button), 2200); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const recorder = new MediaRecorder(stream); state.mediaRecorder = recorder;
    recorder.onstop = () => { stream.getTracks().forEach(track => track.stop()); finishRecording(button); };
    recorder.start(); button.dataset.recording = "true"; setRecordButton(button, true); showToast("錄音中，跟著客語讀一次吧！");
  } catch { button.dataset.recording = "true"; setRecordButton(button, true); showToast("無法使用麥克風，改用跟讀示範模式。錄完按一下結束。"); }
}
function finishRecording(button) {
  clearTimeout(state.recordingTimer); button.dataset.recording = "false"; setRecordButton(button, false);
  const score = 78 + Math.floor(Math.random() * 19); showToast(`跟讀完成！模擬熟練度 ${score} 分，慢慢來就很棒。`); state.mediaRecorder = null;
}
function stopRecording(button) { if (state.mediaRecorder?.state === "recording") { state.mediaRecorder.stop(); return; } if (button.dataset.recording === "true") finishRecording(button); }

function addBubble(text, kind, suggestion = "") {
  const row = document.createElement("div"); row.className = `bubble-row ${kind === "outgoing" ? "outgoing" : ""}`;
  if (kind !== "outgoing") { const avatar = document.createElement("span"); avatar.className = "avatar small"; avatar.textContent = "阿"; row.append(avatar); }
  const bubble = document.createElement("div"); bubble.className = `bubble ${kind === "outgoing" ? "outgoing-bubble" : "incoming"}`; bubble.textContent = text;
  if (suggestion) { const note = document.createElement("span"); note.className = "suggestion"; note.textContent = `✦ 道地說法：${suggestion}`; bubble.append(note); }
  row.append(bubble); const container = $("#chat-messages"); container.append(row); container.scrollTop = container.scrollHeight;
}
async function sendMessage(message) {
  const input = $("#chat-input"); if (!message.trim()) return; addBubble(message.trim(), "outgoing"); input.value = ""; input.disabled = true;
  const typing = document.createElement("div"); typing.className = "typing"; typing.textContent = "阿姆正在回話…"; $("#chat-messages").append(typing);
  try { const result = await api("/api/coach", { method: "POST", body: JSON.stringify({ message: message.trim(), scene: state.scene }) }); typing.remove(); addBubble(result.reply, "incoming", result.suggestion); }
  catch (error) { typing.remove(); addBubble("毋使急，𠊎有在聽喔。你慢慢講！", "incoming", "試著講：「你最近過得好無？」"); showToast(error.message); }
  finally { input.disabled = false; input.focus(); }
}

async function loadMission() {
  try { state.mission = await api("/api/mission"); updateMissionUI(); } catch { showToast("任務資料載入失敗，請重新整理試試。"); }
}
function isCurrentISOWeek(isoDate) {
  if (!isoDate) return false;
  const date = new Date(`${isoDate}T12:00:00`);
  const monday = value => { const result = new Date(value); result.setHours(0,0,0,0); result.setDate(result.getDate() - ((result.getDay() + 6) % 7)); return result; };
  return monday(date).getTime() === monday(new Date()).getTime();
}
function updateMissionUI() {
  if (!state.mission) return;
  $("#streak-count").textContent = state.mission.streak;
  const percent = Math.min(100, 12 + state.mission.streak * 8); $("#skill-percent").textContent = `${percent}%`; $("#skill-progress").style.width = `${percent}%`;
  const completed = isCurrentISOWeek(state.mission.last_completed); const button = $("#complete-mission");
  button.disabled = completed; button.textContent = completed ? "✓　本週任務已完成" : "✓　這週打電話回家了";
}
async function completeMission() {
  const button = $("#complete-mission"); button.disabled = true;
  try { const result = await api("/api/mission/complete", { method: "POST", body: "{}" }); state.mission = { ...state.mission, ...result }; updateMissionUI(); $("#completion-note").textContent = result.already_completed ? "這週已經記錄過囉，謝謝你把關心帶回家。" : `已完成！你已連續 ${result.streak} 週打電話回家，真好。`; }
  catch (error) { button.disabled = false; showToast(error.message); }
}

function setupVoiceInput() {
  const button = $("#voice-input"); const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) { button.title = "語音輸入需使用支援語音辨識的瀏覽器"; return; }
  state.recognition = new Recognition(); state.recognition.lang = "zh-TW"; state.recognition.interimResults = false;
  state.recognition.onstart = () => { button.classList.add("recording"); $("#voice-hint").textContent = "正在聆聽，說完後會填入輸入框。"; };
  state.recognition.onresult = event => { $("#chat-input").value = event.results[0][0].transcript; };
  state.recognition.onerror = () => showToast("語音辨識暫時無法使用，請直接輸入文字。");
  state.recognition.onend = () => { button.classList.remove("recording"); $("#voice-hint").textContent = "點麥克風可用語音輸入；無 API Key 時使用本機情境回覆。"; };
  button.addEventListener("click", () => { try { state.recognition.start(); } catch { state.recognition.stop(); } });
}

function setupEvents() {
  $$(".nav-item").forEach(button => button.addEventListener("click", () => switchView(button.dataset.view)));
  $("#settings-open").addEventListener("click", () => $("#settings-dialog").showModal());
  $("#settings-form").addEventListener("submit", event => { if (event.submitter?.id === "save-settings") { settings.dialect = $("#dialect-select").value; settings.reminder = $("#reminder-time").value || "20:00"; localStorage.setItem("hd-dialect", settings.dialect); localStorage.setItem("hd-reminder", settings.reminder); applySettings(); showToast(`設定已儲存，每日提醒時段 ${settings.reminder}`); } });
  $("#lesson-list").addEventListener("click", event => { const button = event.target.closest("button[data-action]"); if (!button) return; const lesson = state.lessons[Number(button.closest(".lesson-card").dataset.lesson)]; if (button.dataset.action === "speak") speak(lesson.hakka); });
  const list = $("#lesson-list"); list.addEventListener("pointerdown", event => { const button = event.target.closest('[data-action="record"]'); if (!button) return; event.preventDefault(); void beginRecording(button); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(name => list.addEventListener(name, event => { const button = event.target.closest?.('[data-action="record"]'); if (button) stopRecording(button); }));
  list.addEventListener("contextmenu", event => { if (event.target.closest('[data-action="record"]')) event.preventDefault(); });
  $$(".scene-button").forEach(button => button.addEventListener("click", () => {
    state.scene = button.dataset.scene; $$(".scene-button").forEach(item => item.classList.toggle("selected", item === button));
    const line = state.scene === "market" ? "妹仔，今晡日想買麼个？這兜青菜當新鮮喔！" : "喂，你食飽吂？這禮拜工作有較輕鬆無？";
    $("#coach-name").textContent = state.scene === "market" ? "市場阿姨" : "阿姆";
    $("#chat-messages").innerHTML = `<div class="bubble-row"><span class="avatar small">阿</span><div class="bubble incoming">${escapeHTML(line)}</div></div>`;
  }));
  $("#chat-form").addEventListener("submit", event => { event.preventDefault(); void sendMessage($("#chat-input").value); });
  $("#clear-chat").addEventListener("click", () => { const line = state.scene === "market" ? "妹仔，今晡日想買麼个？這兜青菜當新鮮喔！" : "喂，你食飽吂？這禮拜工作有較輕鬆無？"; $("#chat-messages").innerHTML = `<div class="bubble-row"><span class="avatar small">阿</span><div class="bubble incoming">${escapeHTML(line)}</div></div>`; });
  $("#complete-mission").addEventListener("click", () => void completeMission());
}
async function init() {
  const today = new Intl.DateTimeFormat("zh-TW", { month: "long", day: "numeric", weekday: "long" }).format(new Date()); $("#today-label").textContent = `${today}　｜　每日一點，日日有進步`;
  applySettings(); setupEvents(); setupVoiceInput();
  try { state.lessons = await api("/api/lessons"); renderLessons(state.lessons); } catch { $("#lesson-list").innerHTML = '<div class="loading-card">練習內容載入失敗，請確認網路後重新整理。</div>'; }
  await loadMission();
}
document.addEventListener("DOMContentLoaded", init);
