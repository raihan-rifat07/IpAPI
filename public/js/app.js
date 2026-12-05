(function () {
  "use strict";

  var LOGO = [
    "██ ██████   ██ ███    ██ ████████ ███████ ██      ",
    "██ ██   ██  ██ ████   ██    ██    ██      ██      ",
    "██ ██████   ██ ██ ██  ██    ██    █████   ██      ",
    "██ ██       ██ ██  ██ ██    ██    ██      ██      ",
    "██ ██       ██ ██   ████    ██    ███████ ███████ "
  ].join("\n");

  var $body = document.getElementById("body");
  var $messages = document.getElementById("messages");
  var $input = document.getElementById("cmd");
  var $inputBox = document.getElementById("inputBox");
  var $inputForm = document.getElementById("inputForm");
  var $logo = document.getElementById("logo");

  $logo.textContent = LOGO;

  var history = [];
  var historyIndex = -1;
  var busy = false;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function scrollToBottom() {
    $body.scrollTop = $body.scrollHeight;
  }

  function addMessage(role, html) {
    var el = document.createElement("div");
    el.className = "msg " + (role === "user" ? "msg-user" : "msg-bot");
    var headLabel = role === "user" ? "you" : "ip-intel";
    el.innerHTML =
      '<span class="line-head"><b>' + headLabel + "</b> \u276F</span>" +
      '<span class="line-body">' + html + "</span>";
    $messages.appendChild(el);
    scrollToBottom();
    return el;
  }

  function addTyping() {
    var el = document.createElement("div");
    el.className = "msg msg-bot";
    el.innerHTML =
      '<span class="line-head"><b>ip-intel</b> \u276F</span>' +
      '<span class="line-body"><span class="typing"><span></span><span></span><span></span></span></span>';
    $messages.appendChild(el);
    scrollToBottom();
    return el;
  }

  function renderBotLine(html) {
    var el = document.createElement("div");
    el.className = "msg msg-bot";
    el.innerHTML = '<span class="line-body">' + html + "</span>";
    $messages.appendChild(el);
    scrollToBottom();
    return el;
  }

  function fmtCoord(lat, lon) {
    if (lat == null || lon == null) return "unknown";
    return lat + ", " + lon;
  }

  function renderResult(d) {
    var lines = [];
    lines.push("<b>" + esc(d.ip || "unknown") + "</b>");

    var flag = d.countryMeta && d.countryMeta.flag ? " " + d.countryMeta.flag : "";
    var loc = [d.city, d.region, d.country].filter(Boolean).join(", ");
    lines.push("  <span class='dim'>location</span>     " + (esc(loc) || "unknown") + flag);
    lines.push("  <span class='dim'>coordinates</span>  " + esc(fmtCoord(d.lat, d.lon)));
    lines.push("  <span class='dim'>timezone</span>     " + esc(d.timezone || "unknown"));

    if (d.localTime) lines.push("  <span class='dim'>local time</span>   " + esc(d.localTime));
    lines.push("  <span class='dim'>isp</span>          " + esc(d.isp || "unknown"));

    if (d.org && d.org !== d.isp) lines.push("  <span class='dim'>organization</span> " + esc(d.org));

    var asn = [d.asn, d.asnName].filter(Boolean).join(" ");
    lines.push("  <span class='dim'>asn</span>          " + (esc(asn) || "unknown"));

    if (d.reverseHost) lines.push("  <span class='dim'>reverse dns</span>  " + esc(d.reverseHost));
    if (d.countryMeta && d.countryMeta.currency) lines.push("  <span class='dim'>currency</span>     " + esc(d.countryMeta.currency));
    if (d.countryMeta && d.countryMeta.callingCode) lines.push("  <span class='dim'>calling code</span> " + esc(d.countryMeta.callingCode));
    if (d.countryMeta && d.countryMeta.languages) lines.push("  <span class='dim'>languages</span>    " + esc(d.countryMeta.languages.join(", ")));
    if (typeof d.mobile === "boolean") lines.push("  <span class='dim'>mobile</span>       " + (d.mobile ? "yes" : "no"));

    if (d.risk) {
      var rc = d.risk.level === "high" ? "err" : d.risk.level === "moderate" ? "warn" : "ok";
      lines.push("  <span class='dim'>risk</span>         <span class='" + rc + "'>" + esc(d.risk.level) + " (" + d.risk.score + "/100)</span>");
      if (d.risk.reasons && d.risk.reasons.length) {
        lines.push("  <span class='dim'>signals</span>      " + esc(d.risk.reasons.join("; ")));
      }
    }

    if (d.distanceFromReferenceKm != null) {
      lines.push("  <span class='dim'>distance</span>     " + esc(d.distanceFromReferenceKm) + " km");
    }

    lines.push("  <span class='dim'>provider</span>     " + esc(d.provider || "unknown") + (d.cached ? " (cached)" : ""));
    return lines.join("\n");
  }

  function helpBlock() {
    return [
      "Available commands:",
      "",
      "  <b>lookup &lt;ip&gt;</b>     full geolocation, ASN, reverse DNS, risk",
      "  <b>&lt;bare ip&gt;</b>       shorthand for lookup, e.g. <span class='dim'>8.8.8.8</span>",
      "  <b>cidr &lt;cidr&gt;</b>     subnet calculator, e.g. <span class='dim'>10.0.0.0/24</span>",
      "  <b>batch &lt;ip1,ip2&gt;</b>  comma-separated batch lookup (max 20)",
      "  <b>whoami</b>            resolve your own public IP",
      "  <b>stats</b>             usage statistics for this instance",
      "  <b>history</b>           show recent command history",
      "  <b>clear</b>             clear the terminal",
      "  <b>/help</b>             show this message"
    ].join("\n");
  }

  function historyBlock() {
    if (history.length === 0) return "<span class='dim'>no commands yet</span>";
    return history.map(function (h, i) {
      return String(i + 1).padStart(3, " ") + "  " + esc(h);
    }).join("\n");
  }

  function streamLookup(ip) {
    return new Promise(function (resolve) {
      var es;
      try {
        es = new EventSource("/api/stream/" + encodeURIComponent(ip));
      } catch (e) {
        resolve("<span class='err'>cannot open stream</span>");
        return;
      }

      var started = performance.now();
      var finished = false;
      var timeout = setTimeout(function () {
        if (finished) return;
        finished = true;
        try { es.close(); } catch (e) {}
        resolve("<span class='err'>lookup timed out after 30s</span>");
      }, 30000);

      es.addEventListener("step", function (e) {
        try {
          var d = JSON.parse(e.data);
          renderBotLine("<span class='dim'>" + esc(d.message) + "</span>");
        } catch (err) {}
      });

      es.addEventListener("result", function (e) {
        try {
          var d = JSON.parse(e.data);
          renderBotLine(renderResult(d));
        } catch (err) {}
      });

      es.addEventListener("done", function () {
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        try { es.close(); } catch (e) {}
        var ms = Math.round(performance.now() - started);
        renderBotLine("<span class='ok'>lookup complete (" + ms + "ms)</span>");
        resolve(null);
      });

      es.addEventListener("error", function (e) {
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        try { es.close(); } catch (err) {}
        var msg = "stream connection lost";
        if (e && e.data) {
          try { msg = JSON.parse(e.data).message; } catch (err) {}
        }
        resolve("<span class='err'>" + esc(msg) + "</span>");
      });
    });
  }

  async function cmdLookup(ip) {
    if (!ip) return "<span class='warn'>usage: lookup &lt;ip&gt;</span>";
    return await streamLookup(ip);
  }

  async function cmdWhoami() {
    try {
      var res = await fetch("/api/lookup/self");
      var d = await res.json();
      if (!d.status) return "<span class='err'>" + esc(d.error || "lookup failed") + "</span>";
      if (d.message) return "<span class='warn'>" + esc(d.message) + "</span>";
      return renderResult(d);
    } catch (e) {
      return "<span class='err'>request failed: " + esc(e.message) + "</span>";
    }
  }

  async function cmdCidr(arg) {
    if (!arg) return "<span class='warn'>usage: cidr &lt;address/prefix&gt;  e.g. cidr 192.168.1.0/24</span>";
    try {
      var res = await fetch("/api/cidr?input=" + encodeURIComponent(arg));
      var d = await res.json();
      if (!d.status) return "<span class='err'>" + esc(d.error || "invalid cidr") + "</span>";

      var lines = [];
      lines.push("input       " + esc(d.input));
      lines.push("version     IPv" + esc(d.version));
      lines.push("network     " + esc(d.network));

      if (d.version === 4) {
        lines.push("broadcast   " + esc(d.broadcast));
        lines.push("netmask     " + esc(d.netmask));
        lines.push("wildcard    " + esc(d.wildcardMask));
        lines.push("first       " + esc(d.firstUsable));
        lines.push("last        " + esc(d.lastUsable));
        lines.push("total       " + esc(String(d.totalHosts)));
        lines.push("usable      " + esc(String(d.usableHosts)));
      } else {
        lines.push("total       " + esc(String(d.totalAddresses)));
        if (d.note) lines.push("note        " + esc(d.note));
      }
      return lines.join("\n");
    } catch (e) {
      return "<span class='err'>request failed: " + esc(e.message) + "</span>";
    }
  }

  async function cmdBatch(arg) {
    if (!arg) return "<span class='warn'>usage: batch &lt;ip1,ip2,ip3,...&gt;</span>";
    try {
      var res = await fetch("/api/batch?ips=" + encodeURIComponent(arg));
      var d = await res.json();
      if (!d.status) return "<span class='err'>" + esc(d.error || "batch failed") + "</span>";

      var lines = [];
      d.results.forEach(function (r) {
        if (r.status) {
          lines.push(renderResult(r));
        } else {
          lines.push("<span class='err'>" + esc(r.ip) + ": " + esc(r.error || "lookup failed") + "</span>");
        }
        lines.push("");
      });
      return lines.join("\n").trim();
    } catch (e) {
      return "<span class='err'>request failed: " + esc(e.message) + "</span>";
    }
  }

  async function cmdStats() {
    try {
      var res = await fetch("/api/stats");
      var d = await res.json();

      var h = Math.floor(d.uptimeSeconds / 3600);
      var m = Math.floor((d.uptimeSeconds % 3600) / 60);

      var lines = [];
      lines.push("uptime       " + h + "h " + m + "m");
      lines.push("total        " + d.totalLookups + " lookups");
      lines.push("cache        " + d.cache.items + " / " + d.cache.maxItems + " entries");

      if (d.topCountries && d.topCountries.length) {
        lines.push("");
        lines.push("<span class='dim'>top countries</span>");
        var max = d.topCountries[0].count || 1;
        d.topCountries.forEach(function (c) {
          var bars = Math.max(1, Math.round((c.count / max) * 20));
          lines.push("  " + String(c.name).padEnd(18) + " " + "\u2588".repeat(bars) + " " + c.count);
        });
      }

      if (d.topIsps && d.topIsps.length) {
        lines.push("");
        lines.push("<span class='dim'>top isps</span>");
        d.topIsps.forEach(function (i) {
          lines.push("  " + String(i.name).padEnd(26) + " " + i.count);
        });
      }

      return lines.join("\n");
    } catch (e) {
      return "<span class='err'>stats unavailable: " + esc(e.message) + "</span>";
    }
  }

  async function respond(raw) {
    var value = raw.trim();
    if (!value) return null;
    var lower = value.toLowerCase();

    if (lower === "clear" || lower === "/clear") {
      $messages.innerHTML = "";
      return null;
    }

    if (lower === "help" || lower === "/help") return helpBlock();
    if (lower === "history") return historyBlock();
    if (lower === "stats") return await cmdStats();
    if (lower === "whoami") return await cmdWhoami();

    var spaceIdx = value.indexOf(" ");
    var cmd = (spaceIdx === -1 ? value : value.slice(0, spaceIdx)).toLowerCase();
    var arg = spaceIdx === -1 ? "" : value.slice(spaceIdx + 1).trim();

    if (cmd === "lookup") return await cmdLookup(arg);
    if (cmd === "cidr") return await cmdCidr(arg);
    if (cmd === "batch") return await cmdBatch(arg);

    if (/^[0-9a-fA-F:.]+$/.test(value) && (value.indexOf(".") !== -1 || value.indexOf(":") !== -1)) {
      return await cmdLookup(value);
    }

    if (value.charAt(0) === "/") {
      return "<span class='err'>unknown command: " + esc(value) + "</span>  <span class='dim'>\u2014 type /help</span>";
    }

    return [
      "I didn't recognize that.",
      "",
      "Try:",
      "  <span class='bullet'>\u2192</span> A bare IP, e.g. <b>8.8.8.8</b>",
      "  <span class='bullet'>\u2192</span> <b>/help</b> for commands",
      "  <span class='bullet'>\u2192</span> <b>cidr 10.0.0.0/24</b> for subnet math"
    ].join("\n");
  }

  async function handle(value) {
    if (busy) return;
    var trimmed = value.trim();
    if (!trimmed) return;

    addMessage("user", esc(trimmed));
    history.push(trimmed);
    historyIndex = history.length;

    var cmd = trimmed.split(/\s+/)[0].toLowerCase();
    var isStreaming =
      cmd === "lookup" ||
      (/^[0-9a-fA-F:.]+$/.test(trimmed) && (trimmed.indexOf(".") !== -1 || trimmed.indexOf(":") !== -1));

    busy = true;
    var typing = isStreaming ? null : addTyping();

    try {
      var reply = await respond(trimmed);
      if (typing && typing.parentNode) typing.remove();
      if (reply != null) addMessage("bot", reply);
    } catch (e) {
      if (typing && typing.parentNode) typing.remove();
      addMessage("bot", "<span class='err'>" + esc(e.message || "error") + "</span>");
    }

    busy = false;
  }

  function submitCommand() {
    var value = $input.value;
    $input.value = "";
    handle(value);
  }

  if ($inputForm) {
    $inputForm.addEventListener("submit", function (e) {
      e.preventDefault();
      submitCommand();
    });
  } else {
    $input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.keyCode === 13) {
        e.preventDefault();
        submitCommand();
      }
    });
  }

  $input.addEventListener("keydown", function (e) {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (historyIndex > 0) {
        historyIndex -= 1;
        $input.value = history[historyIndex];
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIndex < history.length - 1) {
        historyIndex += 1;
        $input.value = history[historyIndex];
      } else {
        historyIndex = history.length;
        $input.value = "";
      }
    } else if (e.key === "l" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      $messages.innerHTML = "";
    }
  });

  $input.addEventListener("focus", function () {
    $inputBox.classList.add("focused");
  });
  $input.addEventListener("blur", function () {
    $inputBox.classList.remove("focused");
  });

  $inputBox.addEventListener("click", function (e) {
    if (e.target.closest(".send-btn")) return;
    $input.focus();
  });

  document.addEventListener("click", function (e) {
    if (!e.target.closest(".input-box") && !e.target.closest("a") && !e.target.closest("button")) {
      $input.focus();
    }
  });
})();
