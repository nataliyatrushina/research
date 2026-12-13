/*
 * Knowledge graph of publications, topics and methods.
 * Usage: <div class="kg" data-src="data/knowledge_graph.json"></div>
 * Requires D3 v7 (loaded automatically from the local copy assets/d3.min.js,
 * v7.8.5, if not present).
 */
(function () {
  "use strict";

  var CODE_COLOUR = "var(--green)";
  var MOBILE_WIDTH = 600;

  function evidenceLink(label, url, host) {
    try {
      var parsed = new URL(url);
      if (parsed.origin === "https://" + host && !parsed.username && !parsed.password) {
        var a = el("a", null, label);
        a.href = parsed.href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        return a;
      }
    } catch (_) {
      // Retain the citation as plain text.
    }
    return el("span", null, label);
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function paperCard(p, edge) {
    var d = el("div", "kg-card");
    d.style.setProperty("--kg-edge", edge);
    var m = el("div", "kg-meta");
    m.append(
      el("span", null, "Article " + p.position + " · " + p.year + " · " + p.journal),
      el("span", p.access === "preprint" ? "kg-tag kg-pp" : "kg-tag",
         p.access === "preprint" ? "Preprint" : "Open access")
    );
    var t = el("div", "kg-title");
    t.append(evidenceLink(p.title, p.url, "doi.org"));
    d.append(m, t);
    return d;
  }

  function codeCard(c) {
    var d = el("div", "kg-card kg-code");
    d.style.setProperty("--kg-edge", CODE_COLOUR);
    var m = el("div", "kg-meta");
    m.append(el("span", null, "Code · GitHub"));
    var t = el("div", "kg-title");
    t.append(evidenceLink(c.name, c.url, "github.com"));
    d.append(m, t, el("div", "kg-meta", c.description));
    return d;
  }

  function build(root, data) {
    var d3 = window.d3;
    if (!d3) throw Error("Missing D3");
    root.replaceChildren();

    var sw = el("div", "kg-switch");
    var buttons = data.views.map(function (v, i) {
      var b = el("button", i === 0 ? "on" : null, v.label);
      b.type = "button";
      sw.append(b);
      return b;
    });
    root.append(sw);

    var mobile = root.clientWidth < MOBILE_WIDTH;
    var help = el("p", "kg-hint");
    root.append(help);
    function updateHelp() {
      help.textContent = mobile
      ? "Select a topic or method to see its papers."
      : "Circle size: number of papers. Line thickness: shared papers. Hover or focus to explore. Click or press Enter to pin or release a selection.";
    }
    updateHelp();

    var stage = el("div");
    var panel = el("div", "kg-panel");
    root.append(stage, panel);
    root.append(el("div", "kg-lab", data.further_lab_experience));

    var papers = data.papers.slice().sort(function (a, b) { return a.position - b.position; });
    var bibliography = document.getElementById("neuro-papers");
    if (bibliography) {
      papers.slice().reverse().forEach(p => {
        var item = el("li", null, p.year + " · ");
        item.append(evidenceLink(p.title, p.url, "doi.org"));
        bibliography.append(item);
      });
    }
    var hint = "";
    var active = 0;

    function showPanel(id, ps, edge) {
      panel.replaceChildren();
      panel.append(el("h3", null, id + " · " + ps.length + (ps.length === 1 ? " paper" : " papers")));
      (data.code[id] || []).forEach(function (c) { panel.append(codeCard(c)); });
      var cards = el("div", "kg-cards");
      ps.forEach(function (i) { cards.append(paperCard(papers[i], edge)); });
      panel.append(cards);
    }

    function draw(view) {
      stage.replaceChildren();
      panel.textContent = hint;
      var colour = view.field === "topics" ? "var(--burgundy)" : "var(--methods)";
      buttons.forEach((b,i) => b.setAttribute("aria-pressed", String(i === active)));
      var cnt = Object.create(null), pairs = Object.create(null);
      papers.forEach(function (p, i) {
        var t = p[view.field];
        t.forEach(function (a) { (cnt[a] = cnt[a] || []).push(i); });
        for (var a = 0; a < t.length; a++)
          for (var b = a + 1; b < t.length; b++) {
            var k = [t[a], t[b]].sort().join("|");
            pairs[k] = (pairs[k] || 0) + 1;
          }
      });
      var nodes = Object.keys(cnt).map(function (id) { return { id: id, ps: cnt[id] }; });

      if (mobile) {
        var list = el("div", "kg-list");
        nodes.sort(function (a, b) { return b.ps.length - a.ps.length; }).forEach(function (n) {
          var b = el("button", null, n.id + " (" + n.ps.length + ")");
          b.type = "button";
          b.setAttribute("aria-pressed", "false");
          b.onclick = function () {
            list.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
            b.setAttribute("aria-pressed", "true");
            showPanel(n.id, n.ps, colour);
          };
          list.append(b);
        });
        stage.append(list);
        return;
      }

      var W = 760, H = 560;
      var links = Object.keys(pairs).map(function (k) {
        var s = k.split("|");
        return { source: s[0], target: s[1], w: pairs[k] };
      });
      var r = function (d) { return 6 + d.ps.length * 2.5; };

      var sim = d3.forceSimulation(nodes)
        .force("link", d3.forceLink(links).id(function (d) { return d.id; }).distance(125).strength(0.25))
        .force("charge", d3.forceManyBody().strength(-450))
        .force("center", d3.forceCenter(W / 2 - 60, H / 2))
        .force("col", d3.forceCollide(function (d) { return r(d) + 14; }))
        .stop();
      function box(d) {
        var h = Math.max(r(d), 9);
        return { x0: d.x - r(d) - 4, x1: d.x + r(d) + 8 + d.id.length * 6.3, y0: d.y - h - 3, y1: d.y + h + 3 };
      }
      function separateLabels() {
        for (var a = 0; a < nodes.length; a++)
          for (var b = a + 1; b < nodes.length; b++) {
            var A = box(nodes[a]), B = box(nodes[b]);
            var ox = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0);
            var oy = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
            if (ox > 0 && oy > 0) {
              var push = oy / 2 + 0.5, up = nodes[a].y <= nodes[b].y ? -1 : 1;
              nodes[a].y += up * push;
              nodes[b].y -= up * push;
            }
          }
      }
      for (var i = 0; i < 300; i++) {
        sim.tick();
        if (i > 150) separateLabels();
        nodes.forEach(function (d) {
          d.x = Math.max(25, Math.min(W - 7 * d.id.length - r(d) - 10, d.x));
          d.y = Math.max(25, Math.min(H - 25, d.y));
        });
      }

      var svg = d3.select(stage).append("svg").attr("viewBox", "0 0 " + W + " " + H)
        .attr("class", view.field)
        .attr("role", "group").attr("aria-label", view.label + " graph");
      var lk = svg.append("g").selectAll("line").data(links).join("line")
        .attr("stroke", "rgba(0,0,0,.18)").attr("stroke-width", function (d) { return d.w * 1.2; })
        .attr("x1", function (d) { return d.source.x; }).attr("y1", function (d) { return d.source.y; })
        .attr("x2", function (d) { return d.target.x; }).attr("y2", function (d) { return d.target.y; });
      var nd = svg.append("g").selectAll("g").data(nodes).join("g").style("cursor", "pointer")
        .attr("transform", function (d) { return "translate(" + d.x + "," + d.y + ")"; });
      nd.attr("tabindex", 0).attr("role", "button").attr("aria-pressed", "false")
        .attr("aria-label", d => d.id + ", " + d.ps.length + " papers");
      if (view.field === "methods") {
        // Separate the green code ring from the similarly dark grey fill.
        nd.filter(d => data.code[d.id]).append("circle")
          .attr("r", d => r(d) + 2).attr("fill", "var(--paper)")
          .attr("stroke", CODE_COLOUR).attr("stroke-width", 2);
      }
      nd.append("circle").attr("r", r).attr("fill", colour)
        .attr("stroke", d => view.field === "topics" && data.code[d.id] ? CODE_COLOUR : "none").attr("stroke-width", 2);
      nd.append("text").text(function (d) { return d.id; })
        .attr("x", function (d) { return r(d) + 4; }).attr("y", 4);

      var pinned = null;
      function show(d) {
        var nb = new Set([d.id]);
        links.forEach(function (l) {
          if (l.source.id === d.id) nb.add(l.target.id);
          if (l.target.id === d.id) nb.add(l.source.id);
        });
        nd.style("opacity", function (n) { return nb.has(n.id) ? 1 : 0.15; });
        lk.style("opacity", function (l) { return l.source.id === d.id || l.target.id === d.id ? 1 : 0.05; });
        showPanel(d.id, d.ps, colour);
      }
      function reset() {
        nd.style("opacity", 1);
        lk.style("opacity", 1);
        panel.textContent = hint;
      }
      nd.on("focus", function (e, d) { if (!pinned) show(d); })
        .on("blur", function () { if (!pinned) reset(); })
        .on("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            d3.select(this).dispatch("click");
          }
        })
        .on("mouseenter", function (e, d) { if (!pinned) show(d); })
        .on("mouseleave", function () { if (!pinned) reset(); })
        .on("click", function (e, d) {
          if (pinned === d.id) { pinned = null; reset(); }
          else { pinned = d.id; show(d); }
          nd.attr("aria-pressed", n => String(n.id === pinned));
        });
    }

    buttons.forEach(function (b, i) {
      b.onclick = function () {
        buttons.forEach(function (x) { x.classList.remove("on"); });
        b.classList.add("on");
        active = i;
        draw(data.views[i]);
      };
    });
    draw(data.views[0]);
    if (window.ResizeObserver) {
      new ResizeObserver(() => {
        if (!root.clientWidth || mobile === (root.clientWidth < MOBILE_WIDTH)) return;
        mobile = !mobile;
        updateHelp();
        draw(data.views[active]);
      }).observe(root);
    }
  }

  function init() {
    document.querySelectorAll(".kg[data-src]").forEach(function (root) {
      fetch(root.getAttribute("data-src"), {mode:"same-origin"})
        .then(function (r) { return r.json(); })
        .then(function (data) { build(root, data); })
        .catch(function () { root.textContent = "The graph could not be loaded."; });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
