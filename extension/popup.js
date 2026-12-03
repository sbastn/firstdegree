import * as store from "./store.js";

const $ = s => document.querySelector(s);
const parse = s => s.split(",").map(n => n.trim()).filter(Boolean);

async function show() {
  const { me = [] } = await chrome.storage.local.get("me");
  $("#who").hidden = me.length > 0;
  $("#ready").hidden = !me.length;
  if (!me.length) { $("#me").focus(); return; }
  $("#name").textContent = me.join(", ");
  const data = await store.get("kv", "data");
  if (data?.capturedAt) {
    const when = new Date(/T\d\d:\d\d$/.test(data.capturedAt) ? data.capturedAt + "Z" : data.capturedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    $("#last").textContent = `Last capture ${when}. ${data.people.length} people so far.`;
  }
}

$("#who").addEventListener("submit", async e => {
  e.preventDefault();
  const me = parse($("#me").value);
  if (!me.length) return;
  await chrome.storage.local.set({ me });
  show();
});
$("#change").addEventListener("click", async e => {
  e.preventDefault();
  const { me = [] } = await chrome.storage.local.get("me");
  $("#me").value = me.join(", ");
  $("#who").hidden = false; $("#ready").hidden = true; $("#me").focus();
});
$("#capture").addEventListener("click", async () => { await chrome.runtime.sendMessage({ type: "start" }); window.close(); });
$("#view").addEventListener("click", async () => { await chrome.runtime.sendMessage({ type: "view" }); window.close(); });

show();
