/*
 * Knowledge graph of publications, topics and methods.
 * Usage: <div class="kg" data-src="data/knowledge_graph.json"></div>
 * Requires D3 v7 (loaded automatically from the local copy assets/d3.min.js,
 * v7.8.5, if not present).
 */
(function () {
  "use strict";

  var SELF = document.currentScript && document.currentScript.src;
  var D3_URL = SELF ? new URL("d3.min.js", SELF).href : "assets/d3.min.js";
  var CODE_COLOUR = "#D85A30";
  var MOBILE_WIDTH = 600;

  var CSS = [
    ".kg{font-family:inherit;color:inherit;margin:1.5rem 0}",
    ".kg-note{font-size:.9rem;opacity:.75;margin:0 0 .75rem}",
    ".kg-switch{display:flex;gap:8px;margin:0 0 .5rem}",
    ".kg-switch button{font:inherit;font-size:.85rem;padding:4px 12px;border:1px solid rgba(0,0,0,.2);border-radius:6px;background:transparent;cursor:pointer;color:inherit}",
    ".kg-switch button.on{background:rgba(0,0,0,.07)}",
    ".kg-hint{font-size:.8rem;opacity:.65;margin:0 0 .25rem}",
    ".kg svg{width:100%;height:auto;display:block}",
    ".kg svg text{font-size:11px;fill:currentColor;pointer-events:none}",
    ".kg-panel{min-height:80px;font-size:.85rem;margin-top:.5rem}",
    ".kg-panel h3{font-size:.95rem;font-weight:600;margin:0 0 .5rem}",
    ".kg-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px}",
    ".kg-card{border:1px solid rgba(0,0,0,.12);border-left:3px solid var(--kg-edge);padding:8px 10px;line-height:1.45}",
    ".kg-card.kg-code{border-left-color:" + CODE_COLOUR + ";margin-bottom:8px}",
    ".kg-meta{display:flex;justify-content:space-between;gap:6px;font-size:.75rem;opacity:.75}",
    ".kg-title{font-size:.85rem;margin-top:4px}",
    ".kg-title a{text-decoration:none}",
    ".kg-tag{font-size:.7rem;padding:1px 6px;border-radius:6px;background:#E1F5EE;color:#085041;white-space:nowrap}",
    ".kg-tag.kg-pp{background:#FAEEDA;color:#633806}",
    ".kg-lab{font-size:.85rem;opacity:.75;margin-top:1rem;border-top:1px solid rgba(0,0,0,.12);padding-top:.5rem}",
    ".kg-list{display:flex;flex-wrap:wrap;gap:6px;margin:.25rem 0 .5rem}",
    ".kg-list button{font:inherit;font-size:.8rem;padding:3px 10px;border:1px solid rgba(0,0,0,.2);border-radius:999px;background:transparent;color:inherit;cursor:pointer}",
    ".kg-list button.on{background:rgba(0,0,0,.08)}"
  ].join("\n");

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function loadD3(cb) {
    if (window.d3) return cb();
    var s = document.createElement("script");
    s.src = D3_URL;
    s.onload = cb;
    s.onerror = function () {
      document.querySelectorAll(".kg[data-src]").forEach(function (root) {
        root.textContent = "The graph could not be loaded.";
      });
    };
    document.head.appendChild(s);
  }

  function addStyle() {
    if (document.getElementById("kg-style")) return;
    var st = document.createElement("style");
    st.id = "kg-style";
    st.textContent = CSS;
    document.head.appendChild(st);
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
    var a = el("a", null, p.title);
    a.href = p.url;
    a.target = "_blank";
    a.rel = "noopener";
    t.append(a);
    d.append(m, t);
    return d;
  }

  function codeCard(c) {
    var d = el("div", "kg-card kg-code");
    d.style.setProperty("--kg-edge", CODE_COLOUR);
    var m = el("div", "kg-meta");
    m.append(el("span", null, "Code · GitHub"));
    var t = el("div", "kg-title");
    var a = el("a", null, c.name);
    a.href = c.url;
    a.target = "_blank";
    a.rel = "noopener";
    t.append(a);
    d.append(m, t, el("div", "kg-meta", c.description));
    return d;
  }

  function build(root, data) {
    var d3 = window.d3;
    root.replaceChildren();
    root.append(el("p", "kg-note", data.scope_note));

    var sw = el("div", "kg-switch");
    var buttons = data.views.map(function (v, i) {
      var b = el("button", i === 0 ? "on" : null, v.label);
      b.type = "button";
      sw.append(b);
      return b;
    });
    root.append(sw);

    var mobile = root.clientWidth < MOBILE_WIDTH;
    root.append(el("p", "kg-hint", mobile
      ? "Tap a topic to see its papers."
      : "Circle size: number of papers. Line thickness: shared papers. Hover over a node; click to keep its papers open."));

    var stage = el("div");
    var panel = el("div", "kg-panel");
    root.append(stage, panel);
    root.append(el("div", "kg-lab", data.further_lab_experience));

    var papers = data.papers.slice().sort(function (a, b) { return a.position - b.position; });
    var hint = mobile ? "" : "Hover over a node to see its papers.";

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
      var colour = view.colour;
      var cnt = {}, pairs = {};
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
          b.onclick = function () {
            list.querySelectorAll("button").forEach(function (x) { x.classList.remove("on"); });
            b.classList.add("on");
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
        .attr("role", "img").attr("aria-label", view.label + " graph");
      var lk = svg.append("g").selectAll("line").data(links).join("line")
        .attr("stroke", "rgba(0,0,0,.18)").attr("stroke-width", function (d) { return d.w * 1.2; })
        .attr("x1", function (d) { return d.source.x; }).attr("y1", function (d) { return d.source.y; })
        .attr("x2", function (d) { return d.target.x; }).attr("y2", function (d) { return d.target.y; });
      var nd = svg.append("g").selectAll("g").data(nodes).join("g").style("cursor", "pointer")
        .attr("transform", function (d) { return "translate(" + d.x + "," + d.y + ")"; });
      nd.append("circle").attr("r", r).attr("fill", colour)
        .attr("stroke", function (d) { return data.code[d.id] ? CODE_COLOUR : "none"; }).attr("stroke-width", 2);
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
      nd.on("mouseenter", function (e, d) { if (!pinned) show(d); })
        .on("mouseleave", function () { if (!pinned) reset(); })
        .on("click", function (e, d) {
          if (pinned === d.id) { pinned = null; reset(); }
          else { pinned = d.id; show(d); }
        });
    }

    buttons.forEach(function (b, i) {
      b.onclick = function () {
        buttons.forEach(function (x) { x.classList.remove("on"); });
        b.classList.add("on");
        draw(data.views[i]);
      };
    });
    draw(data.views[0]);
  }

  function init() {
    addStyle();
    document.querySelectorAll(".kg[data-src]").forEach(function (root) {
      fetch(root.getAttribute("data-src"))
        .then(function (r) { return r.json(); })
        .then(function (data) { loadD3(function () { build(root, data); }); })
        .catch(function () { root.textContent = "The graph could not be loaded."; });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
