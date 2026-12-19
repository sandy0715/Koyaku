(() => {
  const D = window.MOCK;
  const app = document.getElementById("app");
  const STORE_KEY = "koyaku-mock-state";

  // ---------- 状態（端末内に保存） ----------
  const initial = () => ({ district: null, tab: "candidates", topics: [], hidden: { candidates: [], parties: [] } });
  let state = load();
  function load() {
    try { return Object.assign(initial(), JSON.parse(localStorage.getItem(STORE_KEY)) || {}); }
    catch { return initial(); }
  }
  function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }

  // 画面1の一時状態（保存しない）
  let pending = null;        // 判定済みの選挙区ID
  let choiceList = null;     // 複数選挙区の候補
  let gpsMode = "success";   // モック設定
  // チャット履歴（保存しない）
  let messages = [];

  const STANCE_LABEL = {
    agree: { mark: "○", text: "賛成" },
    oppose: { mark: "×", text: "反対" },
    neutral: { mark: "△", text: "中立" },
    nodata: { mark: "―", text: "データなし" },
  };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const byKana = (a, b) => a.kana.localeCompare(b.kana, "ja");
  const partyName = (id) => (D.parties.find((p) => p.id === id) || { name: "無所属" }).name;
  const unit = (tab) => (tab === "parties" ? "党" : "人");
  const tabNoun = (tab) => (tab === "parties" ? "政党" : "候補者");

  function targets(tab = state.tab) {
    if (tab === "parties") return [...D.parties].sort(byKana);
    return D.candidates.filter((c) => c.district === state.district).sort(byKana);
  }
  function visibleTargets(tab = state.tab) {
    const hidden = state.hidden[tab] || [];
    return targets(tab).filter((t) => !hidden.includes(t.id));
  }

  // ---------- ルーティング ----------
  function route() {
    const hash = location.hash || "";
    if (hash === "#/compare" && state.district) return renderCompare();
    if (!hash && state.district) { location.replace("#/compare"); return; }
    renderStart();
  }
  window.addEventListener("hashchange", route);

  // =====================================================
  // 画面1：初回画面
  // =====================================================
  function renderStart() {
    if (!pending && state.district) pending = state.district;
    app.innerHTML = `
      <main class="s1">
        <h1>あなたの選挙区を調べる</h1>
        <p class="lead">郵便番号を入れるか現在地から調べると、あなたが投票できる候補者と政党を比べられます。</p>

        <div class="field">
          <label for="zip">郵便番号</label>
          <input id="zip" inputmode="numeric" autocomplete="postal-code" placeholder="例：123-4567" maxlength="8" aria-describedby="zipError">
          <p class="error" id="zipError" role="alert"></p>
        </div>

        <div class="or">または</div>

        <button class="btn block" id="gps" type="button">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z"/></svg>
          現在地から入力
        </button>
        <p class="gps-msg" id="gpsMsg" role="status"></p>

        <div id="result"></div>

        <button class="btn primary block" id="confirm" type="button" disabled>この選挙区で比べる</button>
        <p class="privacy">郵便番号と位置情報は選挙区を調べるためだけに使い、保存しません。</p>

        <details class="mockpanel">
          <summary>モックの操作方法</summary>
          <ul>
            <li>7桁の数字を入れると「みなと県 第3区」と判定します</li>
            <li><code>1111111</code>：複数の選挙区にまたがる場合</li>
            <li><code>0000000</code>：存在しない郵便番号の場合</li>
          </ul>
          <div>「現在地から入力」の結果：
            <label><input type="radio" name="gpsmode" value="success" ${gpsMode === "success" ? "checked" : ""}>成功</label>
            <label><input type="radio" name="gpsmode" value="denied" ${gpsMode === "denied" ? "checked" : ""}>許可されない</label>
            <label><input type="radio" name="gpsmode" value="timeout" ${gpsMode === "timeout" ? "checked" : ""}>取得できない</label>
            <label><input type="radio" name="gpsmode" value="abroad" ${gpsMode === "abroad" ? "checked" : ""}>判定できない場所</label>
          </div>
        </details>
      </main>`;

    const zip = app.querySelector("#zip");
    const zipError = app.querySelector("#zipError");
    const gpsMsg = app.querySelector("#gpsMsg");

    const setError = (msg) => {
      zipError.textContent = msg;
      zip.setAttribute("aria-invalid", msg ? "true" : "false");
    };

    zip.addEventListener("input", () => {
      const digits = toHalf(zip.value).replace(/\D/g, "");
      gpsMsg.textContent = "";
      setError("");
      if (digits.length < 7) { pending = null; choiceList = null; drawResult(); return; }
      lookupZip(digits.slice(0, 7));
    });
    zip.addEventListener("blur", () => {
      const digits = toHalf(zip.value).replace(/\D/g, "");
      if (digits.length > 0 && digits.length < 7) setError("郵便番号は7桁で入力してください");
    });

    function lookupZip(z) {
      if (z === "0000000") {
        pending = null; choiceList = null; drawResult();
        setError("この郵便番号は見つかりませんでした。もう一度確かめてください");
        return;
      }
      if (z === "1111111") {
        pending = null; choiceList = ["d3", "d4"]; drawResult();
        return;
      }
      choiceList = null; pending = "d3"; drawResult();
    }

    app.querySelector("#gps").addEventListener("click", () => {
      setError("");
      pending = null; choiceList = null; drawResult();
      gpsMsg.className = "gps-msg";
      gpsMsg.textContent = "現在地を確認しています…";
      setTimeout(() => {
        const fallback = "郵便番号で入力してください。";
        if (gpsMode === "success") {
          gpsMsg.textContent = "現在地から選挙区を判定しました";
          zip.value = "";
          pending = "d3"; drawResult();
          return;
        }
        gpsMsg.className = "gps-msg warn";
        gpsMsg.textContent = {
          denied: "位置情報の利用が許可されませんでした。" + fallback,
          timeout: "現在地を取得できませんでした。" + fallback,
          abroad: "現在地から選挙区を判定できませんでした。" + fallback,
        }[gpsMode];
        zip.focus();
      }, 1200);
    });

    app.querySelectorAll('input[name="gpsmode"]').forEach((r) =>
      r.addEventListener("change", () => { gpsMode = r.value; })
    );

    app.querySelector("#confirm").addEventListener("click", () => {
      if (!pending) return;
      if (state.district !== pending) {
        state.district = pending;
        state.hidden.candidates = [];
      }
      save();
      location.hash = "#/compare";
    });

    drawResult();
  }

  function drawResult() {
    const box = app.querySelector("#result");
    const confirm = app.querySelector("#confirm");
    if (!box) return;
    confirm.disabled = !pending;

    if (choiceList) {
      box.innerHTML = `
        <div class="result">
          <h2>この郵便番号は複数の選挙区にまたがっています。お住まいの地域を選んでください</h2>
          <div class="choices">
            ${choiceList.map((id) => `
              <label class="choice">
                <input type="radio" name="dchoice" value="${id}" ${pending === id ? "checked" : ""}>
                <span><b>${esc(D.districts[id].name)}</b><br><small>${id === "d3" ? "港町1〜3丁目、海浜町" : "港町4〜6丁目、北台"}（架空）</small></span>
              </label>`).join("")}
          </div>
        </div>`;
      box.querySelectorAll('input[name="dchoice"]').forEach((r) =>
        r.addEventListener("change", () => { pending = r.value; app.querySelector("#confirm").disabled = false; })
      );
      return;
    }

    if (!pending) { box.innerHTML = ""; return; }
    const d = D.districts[pending];
    box.innerHTML = `
      <div class="result" aria-live="polite">
        <h2>あなたの選挙区</h2>
        <div class="row">
          <span class="kind">小選挙区</span>
          <span class="val">${esc(d.name)}</span>
          <button class="icon-q" type="button" aria-label="小選挙区とは" data-explain="smd">?</button>
        </div>
        <div class="explain" id="ex-smd" hidden>この地域から1人を選ぶ選挙です。投票用紙には<b>候補者の名前</b>を書きます。比較画面の「議員」タブに並びます。</div>
        <div class="row">
          <span class="kind">比例代表</span>
          <span class="val">${esc(d.block)}</span>
          <button class="icon-q" type="button" aria-label="比例代表とは" data-explain="pr">?</button>
        </div>
        <div class="explain" id="ex-pr" hidden>政党を選ぶ選挙です。投票用紙には<b>政党の名前</b>を書きます。比較画面の「政党」タブに並びます。</div>
      </div>`;
    box.querySelectorAll("[data-explain]").forEach((b) =>
      b.addEventListener("click", () => {
        const ex = box.querySelector("#ex-" + b.dataset.explain);
        ex.hidden = !ex.hidden;
        b.setAttribute("aria-expanded", String(!ex.hidden));
      })
    );
  }

  function toHalf(s) {
    return s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[ー－‐−]/g, "-");
  }

  // =====================================================
  // 画面2：比較画面
  // =====================================================
  function renderCompare() {
    if (messages.length === 0) {
      messages.push({ from: "bot", text: "やりたいことを入力すると、比較表のトピックと、表示する候補者・政党を設定します。" });
    }
    app.innerHTML = `
      <div class="s2">
        <main class="s2-main" id="main"></main>
        <aside class="chat" id="chat" data-open="false" aria-label="AIアシスタント">
          <button class="chat-head" id="chatToggle" type="button" aria-expanded="false" aria-controls="chatBody">
            <span>AIアシスタント<small>モック</small></span>
            <span class="caret" aria-hidden="true">▲</span>
          </button>
          <div class="chat-body" id="chatBody">
            <div class="chat-log" id="chatLog" aria-live="polite"></div>
            <div class="suggest">
              ${["子育てと教育費を比べたい", "同性婚に賛成している政党は？", "家計に関わる政策を見たい", "地元の政策を比べたい"]
                .map((s) => `<button class="chip" type="button" data-suggest="${esc(s)}">${esc(s)}</button>`).join("")}
            </div>
          </div>
          <form class="chat-form" id="chatForm">
            <label for="chatInput" class="sr-only">やりたいこと</label>
            <input id="chatInput" placeholder="やりたいことを入力（例：子育てについて比べたい）" autocomplete="off">
            <button type="submit">送信</button>
          </form>
        </aside>
      </div>`;

    renderMain();
    drawChat();

    const chat = app.querySelector("#chat");
    const toggle = app.querySelector("#chatToggle");
    const setOpen = (open) => {
      chat.dataset.open = String(open);
      toggle.setAttribute("aria-expanded", String(open));
      if (open) scrollChat();
    };
    toggle.addEventListener("click", () => setOpen(chat.dataset.open !== "true"));
    app.querySelector("#chatInput").addEventListener("focus", () => setOpen(true));
    app.querySelector("#chatForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = app.querySelector("#chatInput");
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      setOpen(true);
      send(text);
    });
    app.querySelectorAll("[data-suggest]").forEach((b) =>
      b.addEventListener("click", () => { setOpen(true); send(b.dataset.suggest); })
    );
  }

  function renderMain() {
    const main = app.querySelector("#main");
    if (!main) return;
    const d = D.districts[state.district];
    const all = targets();
    const vis = visibleTargets();
    const tab = state.tab;

    main.innerHTML = `
      <header class="c-head">
        <div>
          <span class="label">あなたの選挙区</span>
          <b>${esc(d.name)}</b><span class="sub">比例：${esc(d.block)}</span>
        </div>
        <a href="#/" class="btn small">変更</a>
      </header>

      <div class="tabs" role="tablist" aria-label="比較する対象">
        <button class="tab" role="tab" type="button" data-tab="candidates" aria-selected="${tab === "candidates"}">議員<small>小選挙区の候補者</small></button>
        <button class="tab" role="tab" type="button" data-tab="parties" aria-selected="${tab === "parties"}">政党<small>比例代表</small></button>
      </div>

      <div class="toolbar">
        <button class="btn" type="button" data-open-sheet="topics">トピック <span class="count">${state.topics.length}件選択中</span></button>
        <button class="btn" type="button" data-open-sheet="targets">表示する${tabNoun(tab)} <span class="count">${all.length}${unit(tab)}中${vis.length}${unit(tab)}</span></button>
      </div>

      ${tableHTML(vis)}

      <button class="reset" type="button" id="reset">モックを最初からやり直す</button>
    `;

    main.querySelectorAll("[data-tab]").forEach((b) =>
      b.addEventListener("click", () => { state.tab = b.dataset.tab; save(); renderMain(); })
    );
    main.querySelectorAll("[data-open-sheet]").forEach((b) =>
      b.addEventListener("click", () => openSheet(b.dataset.openSheet))
    );
    main.querySelector("#reset").addEventListener("click", () => {
      localStorage.removeItem(STORE_KEY);
      state = initial(); pending = null; choiceList = null; messages = [];
      location.hash = "#/";
    });
  }

  function tableHTML(vis) {
    const tab = state.tab;
    if (state.topics.length === 0) {
      return `<div class="empty">
        <p>比較するトピックを選んでください。<br>AIアシスタントに、やりたいことを入力して選ぶこともできます。</p>
        <button class="btn primary" type="button" data-open-sheet="topics">トピックを選ぶ</button>
      </div>`;
    }
    if (vis.length === 0) {
      return `<div class="empty">
        <p>表示する${tabNoun(tab)}が選ばれていません。</p>
        <button class="btn primary" type="button" data-open-sheet="targets">表示する${tabNoun(tab)}を選ぶ</button>
      </div>`;
    }

    const legend = `<div class="legend" aria-label="凡例">
      ${Object.entries(STANCE_LABEL).map(([k, v]) => `<span><span class="st ${k}">${v.mark} ${v.text}</span></span>`).join("")}
    </div>`;

    const head = vis.map((t) => `
      <th scope="col">
        <div class="who">
          <span class="avatar" aria-hidden="true">${esc(t.name[0])}</span>
          <span>${esc(t.name)}</span>
          ${tab === "candidates" ? `<span class="party">${esc(partyName(t.party))}</span>` : ""}
        </div>
      </th>`).join("");

    let body = "";
    for (const cat of D.categories) {
      const rows = D.topics.filter((t) => t.cat === cat.id && state.topics.includes(t.id));
      if (!rows.length) continue;
      body += `<tr class="cat"><th scope="rowgroup">${esc(cat.name)}</th><td colspan="${vis.length}"></td></tr>`;
      for (const tp of rows) {
        body += `<tr><th scope="row" class="topic">${esc(tp.name)}</th>${vis.map((t) => {
          const s = D.stance(t.id, tp.id);
          return `<td><span class="st ${s}">${STANCE_LABEL[s].mark} ${STANCE_LABEL[s].text}</span></td>`;
        }).join("")}</tr>`;
      }
    }

    const hiddenCount = targets().length - vis.length;
    return `${legend}
      <div class="table-wrap">
        <table class="cmp">
          <caption class="sr-only">トピックごとの${tabNoun(tab)}の立場</caption>
          <thead><tr><th class="topic" scope="col">トピック</th>${head}</tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      <p class="table-note">並び順は五十音順です。${hiddenCount ? `非表示の${tabNoun(tab)}が${hiddenCount}${unit(tab)}います。` : ""}</p>`;
  }

  // ---------- シート ----------
  function openSheet(kind) {
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    const tab = state.tab;
    const title = kind === "topics" ? "比較するトピック" : `表示する${tabNoun(tab)}`;
    overlay.innerHTML = `
      <div class="sheet" role="dialog" aria-modal="true" aria-label="${title}">
        <div class="sheet-head"><h2>${title}</h2><button class="linkbtn" type="button" data-close>閉じる</button></div>
        <div class="sheet-body"></div>
        <div class="sheet-foot">
          <button class="btn" type="button" data-bulk>${kind === "topics" ? "すべて解除" : "すべて表示"}</button>
          <button class="btn primary" type="button" data-close>完了</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const body = overlay.querySelector(".sheet-body");

    const draw = () => {
      if (kind === "topics") {
        body.innerHTML = D.categories.map((cat) => `
          <h3>${esc(cat.name)}</h3>
          <div class="chips">
            ${D.topics.filter((t) => t.cat === cat.id).map((t) =>
              `<button class="chip" type="button" data-topic="${t.id}" aria-pressed="${state.topics.includes(t.id)}">${esc(t.name)}</button>`).join("")}
          </div>`).join("");
        body.querySelectorAll("[data-topic]").forEach((b) =>
          b.addEventListener("click", () => {
            const id = b.dataset.topic;
            state.topics = state.topics.includes(id) ? state.topics.filter((x) => x !== id) : [...state.topics, id];
            save(); draw(); renderMain();
          })
        );
      } else {
        const hidden = state.hidden[tab];
        body.innerHTML = targets(tab).map((t) => `
          <label class="check">
            <input type="checkbox" data-target="${t.id}" ${hidden.includes(t.id) ? "" : "checked"}>
            <span>${esc(t.name)}${tab === "candidates" ? `<br><span class="party">${esc(partyName(t.party))}</span>` : ""}</span>
          </label>`).join("");
        body.querySelectorAll("[data-target]").forEach((c) =>
          c.addEventListener("change", () => {
            const id = c.dataset.target;
            state.hidden[tab] = c.checked ? state.hidden[tab].filter((x) => x !== id) : [...state.hidden[tab], id];
            save(); renderMain();
          })
        );
      }
    };
    draw();

    overlay.querySelector("[data-bulk]").addEventListener("click", () => {
      if (kind === "topics") state.topics = [];
      else state.hidden[tab] = [];
      save(); draw(); renderMain();
    });
    const close = () => overlay.remove();
    overlay.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", close));
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    document.addEventListener("keydown", function onKey(e) {
      if (e.key === "Escape") { close(); document.removeEventListener("keydown", onKey); }
    });
    overlay.querySelector("[data-close]").focus();
  }

  // ---------- チャット（キーワードで判定するモック） ----------
  function drawChat() {
    const log = app.querySelector("#chatLog");
    if (!log) return;
    log.innerHTML = messages.map((m) => `<div class="msg ${m.from}${m.typing ? " typing" : ""}">${m.html ? m.text : esc(m.text)}</div>`).join("");
    scrollChat();
  }
  function scrollChat() {
    const log = app.querySelector("#chatLog");
    if (log) log.scrollTop = log.scrollHeight;
  }

  function send(text) {
    messages.push({ from: "user", text });
    const typing = { from: "bot", text: "考えています…", typing: true };
    messages.push(typing);
    drawChat();
    setTimeout(() => {
      messages = messages.filter((m) => m !== typing);
      messages.push({ from: "bot", text: respond(text), html: true });
      drawChat();
    }, 700);
  }

  function respond(text) {
    // 投票先の推薦は行わない
    if (/投票すべき|誰に入れ|どこに入れ|誰に投票|どこに投票|おすすめ|オススメ|推薦|一番いい/.test(text)) {
      return "特定の候補者や政党をおすすめすることはできません。気になるテーマを教えていただければ、各候補者・政党の立場を表に並べます。";
    }

    const found = new Set();
    for (const g of D.groups) if (g.keys.some((k) => text.includes(k))) g.topics.forEach((t) => found.add(t));
    for (const t of D.topics) if (t.keys.some((k) => text.includes(k))) found.add(t.id);
    if (text.includes("国の政策")) D.topics.filter((t) => t.cat === "national").forEach((t) => found.add(t.id));

    let tab = null;
    if (/政党|党/.test(text)) tab = "parties";
    else if (/候補|議員|人/.test(text)) tab = "candidates";

    const filter = /賛成/.test(text) ? "agree" : /反対/.test(text) ? "oppose" : null;

    if (found.size === 0) {
      if (tab) {
        state.tab = tab; save(); renderMain();
        return `「${tabNoun(tab) === "政党" ? "政党" : "議員"}」タブに切り替えました。比べたいテーマも教えてください（例：子育て、物価、同性婚）。`;
      }
      return "ごめんなさい、該当するトピックが見つかりませんでした。「子育て」「物価」「同性婚」「地元の政策」などの言葉で試してみてください。";
    }

    if (tab) state.tab = tab;
    const t = state.tab;
    state.topics = D.topics.filter((x) => found.has(x.id)).map((x) => x.id);
    const names = state.topics.map((id) => `「${esc(D.topics.find((x) => x.id === id).name)}」`).join("");

    let filterMsg = "";
    if (filter) {
      const all = targets(t);
      const match = all.filter((x) => state.topics.some((tp) => D.stance(x.id, tp) === filter));
      const label = STANCE_LABEL[filter].text;
      if (match.length === 0) {
        state.hidden[t] = [];
        filterMsg = `<br>${label}している${tabNoun(t)}は見つからなかったため、すべての${tabNoun(t)}を表示しています。`;
      } else {
        state.hidden[t] = all.filter((x) => !match.includes(x)).map((x) => x.id);
        const any = state.topics.length > 1 ? "いずれかに" : "";
        filterMsg = `<br>${any}${label}している${tabNoun(t)}だけを表示しています（${all.length}${unit(t)}中${match.length}${unit(t)}）。`;
      }
    }

    save();
    renderMain();
    return `${t === "parties" ? "政党" : "議員"}タブで、${names}を比べられるようにしました。${filterMsg}<br>トピックや表示する${tabNoun(t)}は、上のボタンからいつでも変えられます。`;
  }

  route();
})();
