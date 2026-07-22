(() => {
  const board = document.getElementById("scoreboard");
  const updated = document.getElementById("scoreUpdated");
  const status = document.getElementById("scoreStatus");
  const form = document.getElementById("scoreForm");
  const refreshBtn = document.getElementById("refreshScores");

  if (!board || !form) return;

  const SCORES_URL = "api/scores.json";
  const SUBMIT_URL = "api/score.php";
  const LOCAL_KEY = "bikelife.leaderboard.v1";

  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return "";
    }
  }

  function render(entries, sourceLabel) {
    const top = [...entries]
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);

    if (!top.length) {
      board.innerHTML = "<li><div class='rider'><strong>No scores yet</strong><span>Be the first to post.</span></div></li>";
      return;
    }

    board.innerHTML = top
      .map((entry, i) => {
        const rank = String(i + 1).padStart(2, "0");
        return `<li>
          <span class="rank">${rank}</span>
          <div class="rider">
            <strong>${escapeHtml(entry.name)}</strong>
            <span>${escapeHtml(entry.bike)} · ${formatDate(entry.at)}</span>
          </div>
          <span class="pts">${Number(entry.score).toLocaleString()}</span>
        </li>`;
      })
      .join("");

    if (updated) {
      updated.textContent = sourceLabel || "Live board";
    }
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function readLocal() {
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function writeLocal(payload) {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(payload));
  }

  async function loadScores() {
    try {
      const res = await fetch(`${SCORES_URL}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Could not load scores");
      const data = await res.json();
      const entries = Array.isArray(data.entries) ? data.entries : [];
      writeLocal({ entries, updatedAt: data.updatedAt || new Date().toISOString() });
      render(entries, `Updated ${formatDate(data.updatedAt || new Date().toISOString())}`);
    } catch {
      const local = readLocal();
      if (local?.entries?.length) {
        render(local.entries, "Showing cached board");
      } else {
        render([], "Board offline — submit still saves locally");
      }
    }
  }

  function setStatus(message, isError) {
    if (!status) return;
    status.textContent = message;
    status.classList.toggle("error", Boolean(isError));
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = String(form.name.value || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9 _\-.]/g, "")
      .slice(0, 16);
    const bike = String(form.bike.value || "UBEE");
    const score = Number(form.score.value);

    if (name.length < 2) {
      setStatus("Name needs at least 2 characters.", true);
      return;
    }
    if (!Number.isFinite(score) || score < 100 || score > 9_999_999) {
      setStatus("Enter a score between 100 and 9,999,999.", true);
      return;
    }

    const entry = {
      name,
      bike,
      score: Math.round(score),
      at: new Date().toISOString(),
    };

    setStatus("Posting…");

    try {
      const res = await fetch(SUBMIT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry),
      });

      if (res.ok) {
        const data = await res.json();
        const entries = Array.isArray(data.entries) ? data.entries : [];
        writeLocal({ entries, updatedAt: data.updatedAt });
        render(entries, `Updated ${formatDate(data.updatedAt)}`);
        form.reset();
        setStatus("Posted to the live board.");
        return;
      }

      // PHP missing (local preview / static-only host) — merge locally.
      if (res.status === 404 || res.status === 405) {
        throw new Error("NO_PHP");
      }

      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Submit failed");
    } catch (err) {
      const local = readLocal() || { entries: [] };
      const entries = [...(local.entries || []), entry]
        .sort((a, b) => b.score - a.score)
        .slice(0, 50);
      const payload = { entries, updatedAt: new Date().toISOString() };
      writeLocal(payload);
      render(entries, "Saved on this device (enable PHP on GoDaddy for the public board)");
      form.reset();
      setStatus(
        err.message === "NO_PHP"
          ? "Saved locally. Upload api/score.php to GoDaddy for a shared board."
          : "Saved on this device. Public board needs the PHP API on your host.",
        false
      );
    }
  });

  refreshBtn?.addEventListener("click", () => {
    setStatus("");
    loadScores();
  });

  loadScores();
})();
