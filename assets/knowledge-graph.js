/*
 * Knowledge graph of publications, topics and methods.
 * Usage: <div class="kg" data-src="data/knowledge_graph.json"></div>
 * Load local D3 and graph-layout.js first.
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
    if (p.journal) {
      const metadata = [p.role, p.year, p.journal].filter(Boolean).join(" · ");
      m.append(el("span", null, metadata));
      if (p.access === "preprint" || p.access === "open") {
        m.append(el("span", p.access === "preprint" ? "kg-tag kg-pp" : "kg-tag",
          p.access === "preprint" ? "Preprint" : "Open access"));
      }
    }
    var t = el("div", "kg-title");
    t.append(evidenceLink(p.title, p.url, "doi.org"));
    if (p.journal) d.append(m);
    d.append(t);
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

  // Fit text around fixed anchors. Reserve bold widths even when unselected.
  function placeLabels(nodes) {
    const context = document.createElement("canvas").getContext("2d");
    if (!context) return false;
    context.font = "bold 14px Arial, sans-serif";
    const width = line => Math.ceil(context.measureText(line).width);
    const obstacles = nodes.map(n => ({
      x:n.x, y:n.y, w:2*n.r+8, h:2*n.r+8
    }));
    function overlaps(a, b) {
      return Math.abs(a.x-b.x)*2 < a.w+b.w && Math.abs(a.y-b.y)*2 < a.h+b.h;
    }
    const choices = nodes.map(n => {
      const lines = [];
      for (const word of n.id.split(" ")) {
        const last = lines.length - 1;
        if (last >= 0 && width(lines[last]+" "+word) <= 148) lines[last] += " "+word;
        else lines.push(word);
      }
      const w = Math.max(...lines.map(width))+10, h = lines.length*17+6;
      const dx = n.r+6+w/2, dy = n.r+6+h/2;
      const options = [];
      for (const side of [-1, 1]) {
        for (const shift of [0, -.25, .25, -.5, .5]) {
          const x = Math.max(w/2+2, Math.min(758-w/2, n.x+shift*w));
          options.push({x, y:n.y+side*dy});
          options.push({x:n.x+side*dx, y:n.y+shift*h});
        }
      }
      const boxes = options.map(p => ({...p, w, h, lines})).filter(b =>
        b.x-w/2 >= 0 && b.x+w/2 <= 760 && b.y-h/2 >= -24 && b.y+h/2 <= 459 &&
        !obstacles.some(o => overlaps(b,o)));
      // Prefer centred labels on the outside of the network.
      const score = b => Math.hypot(b.x-n.x,b.y-n.y) - .18*Math.hypot(b.x-380,b.y-217);
      return {n, boxes:boxes.sort((a,b) => score(a)-score(b))};
    });

    // Place the most constrained label first and prune blocked alternatives.
    let budget = 500;
    function fit(remaining) {
      if (!remaining.length) return true;
      remaining.sort((a,b) => a.boxes.length-b.boxes.length);
      const [{n, boxes}, ...rest] = remaining;
      for (const box of boxes) {
        if (--budget < 0) return false;
        n.label = box;
        if (fit(rest.map(other => ({
          n:other.n, boxes:other.boxes.filter(b => !overlaps(b,box))
        })))) return true;
      }
      return false;
    }
    return fit(choices);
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
    if (buttons.length > 1) root.append(sw);

    var mobile = root.clientWidth < MOBILE_WIDTH;
    var help = el("p", "kg-hint");
    root.append(help);
    function updateHelp(listMode) {
      help.textContent = listMode
      ? (buttons.length > 1 ? "Select a topic or method to see its papers." : "Select a topic to see its papers.")
      : "Circle size: number of papers. Line thickness: shared papers. Hover or focus to explore. Click or press Enter to pin or release a selection.";
    }

    var stage = el("div");
    var panel = el("div", "kg-panel");
    root.append(stage, panel);
    if (data.further_lab_experience) root.append(el("div", "kg-lab", data.further_lab_experience));

    // Use the rendered catalogue as the authoritative source of article titles.
    const catalogue = new Map();
    for (const link of root.parentElement.querySelectorAll(".publication a")) {
      catalogue.set(link.getAttribute("href"), {
        title: link.textContent,
        year: link.getAttribute("data-year"),
        journal: link.getAttribute("data-journal"),
        role: link.getAttribute("data-role"),
        access: link.getAttribute("data-access")
      });
    }
    const papers = data.papers.map(p => {
      const url = "https://doi.org/" + p.doi;
      return {...p, url, title:p.doi, ...catalogue.get(url)};
    });
    var hint = "";
    var active = 0;

    function showPanel(id, ps, edge) {
      panel.replaceChildren();
      panel.append(el("h3", null, id + " · " + ps.length + (ps.length === 1 ? " paper" : " papers")));
      (data.code?.[id] || []).forEach(function (c) { panel.append(codeCard(c)); });
      var cards = el("div", "kg-cards");
      ps.forEach(function (i) { cards.append(paperCard(papers[i], edge)); });
      panel.append(cards);
    }

    function draw(view) {
      stage.replaceChildren();
      panel.textContent = hint;
      var colour = view.field === "topics" ? "var(--tone, var(--green))" : "var(--methods)";
      buttons.forEach((b,i) => b.setAttribute("aria-pressed", String(i === active)));
      const layout = data.layout(view.field);
      // A single uniform expansion preserves the overview's angles and distances.
      const nodes = layout.nodes.map(n => ({
        id:n.id, ps:n.ps, x:65+2.3*n.x, y:62+2.3*n.y, r:1.6*n.radius
      }));
      const listMode = mobile || !nodes.length || !placeLabels(nodes);
      updateHelp(listMode);
      if (listMode) {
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

      const top = Math.min(...nodes.map(n => Math.min(n.y-n.r-5,n.label.y-n.label.h/2)))-3;
      const bottom = Math.max(...nodes.map(n => Math.max(n.y+n.r+5,n.label.y+n.label.h/2)))+3;
      const svg = d3.select(stage).append("svg").attr("viewBox", "0 "+top+" 760 "+(bottom-top))
        .attr("class", view.field)
        .attr("role", "group").attr("aria-label", view.label + " graph");
      const index = new Map(nodes.map(n => [n.id,n]));
      const links = layout.links.map(l => ({
        source:index.get(l.source.id), target:index.get(l.target.id), w:l.w
      }));
      const lk = window.ResearchGraph.edges(svg, links);
      const r = n => n.r;
      var nd = svg.append("g").selectAll("g").data(nodes).join("g").style("cursor", "pointer")
        .attr("transform", function (d) { return "translate(" + d.x + "," + d.y + ")"; });
      nd.attr("tabindex", 0).attr("role", "button").attr("aria-pressed", "false")
        .attr("aria-label", d => d.id + ", " + d.ps.length + " papers");
      if (view.field === "methods") {
        // Separate the green code ring from the similarly dark grey fill.
        nd.filter(d => data.code?.[d.id]).append("circle")
          .attr("r", d => r(d) + 2).attr("fill", "var(--paper)")
          .attr("stroke", CODE_COLOUR).attr("stroke-width", 2);
      }
      nd.append("circle").attr("r", r).attr("fill", colour)
        .attr("stroke", d => view.field === "topics" && data.code?.[d.id] ? CODE_COLOUR : "none").attr("stroke-width", 2);
      nd.append("text").attr("text-anchor","middle").each(function (n) {
        const text = d3.select(this), label = n.label;
        label.lines.forEach((line,i) => {
          text.append("tspan").attr("x",label.x-n.x)
            .attr("y",label.y-n.y+5+(i-(label.lines.length-1)/2)*17).text(line);
        });
      });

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
        draw(data.views[active]);
      }).observe(root);
    }
  }

  function init() {
    document.querySelectorAll(".kg[data-src]").forEach(function (root) {
      window.ResearchGraph.load(root.getAttribute("data-src"), root.getAttribute("data-domain"))
        .then(function (data) { build(root, data); })
        .catch(function () { root.textContent = "The graph could not be loaded."; });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
