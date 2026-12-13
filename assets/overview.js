(() => {
  const controls = document.querySelectorAll(".domains button");
  controls.forEach(button => {
    button.addEventListener("click", () => {
      controls.forEach(item => {
        item.setAttribute("aria-pressed", String(item === button));
        document.getElementById(item.getAttribute("aria-controls")).hidden = item !== button;
      });
    });
  });

  // Layout coordinates are editorial. Only shared papers create edges.
  function drawGroup(svg, papers, domain, centre) {
    const nodes = new Map(), edges = new Map();
    for (const paper of papers) {
      const topics = [...new Set(paper.topics)].sort();
      topics.forEach((topic, i) => {
        if (!nodes.has(topic)) nodes.set(topic, {topic, count: 0});
        nodes.get(topic).count++;
        for (const other of topics.slice(0, i)) {
          const key = JSON.stringify([other, topic]);
          if (!edges.has(key)) edges.set(key, {source:nodes.get(other), target:nodes.get(topic), count:0});
          edges.get(key).count++;
        }
      });
    }
    const points = [...nodes.values()], links = [...edges.values()];
    const layout = d3.forceSimulation(points)
      .force("link", d3.forceLink(links).distance(52))
      .force("charge", d3.forceManyBody().strength(-145))
      .force("x", d3.forceX(0).strength(.06))
      .force("y", d3.forceY(0).strength(.32))
      .force("space", d3.forceCollide(14)).stop();
    layout.tick(200);
    const x = d3.scaleLinear(d3.extent(points, d => d.x), [centre-137, centre+137]);
    const y = d3.scaleLinear(d3.extent(points, d => d.y), [20, 155]);
    const g = svg.append("g").attr("class", domain);
    g.selectAll("path").data(links).join("path")
      .attr("d", ({source:a,target:b}) => {
        const ax=x(a.x), ay=y(a.y), bx=x(b.x), by=y(b.y);
        return "M"+ax+","+ay+" Q"+((ax+bx)/2+(by-ay)*.12)+","+((ay+by)/2-(bx-ax)*.12)+" "+bx+","+by;
      }).attr("stroke-width", d => .8 + d.count*.32);
    g.selectAll("circle").data(points).join("circle")
      .attr("cx", d => x(d.x)).attr("cy", d => y(d.y))
      .attr("r", d => 3.5 + Math.sqrt(d.count)*2.6);
  }

  Promise.all(["knowledge_graph","overview"].map(async name => {
    const response = await fetch("data/" + name + ".json");
    if (!response.ok) throw Error("Missing overview data");
    return response.json();
  })).then(([graph, selected]) => {
    const svg = d3.create("svg").attr("viewBox", "0 0 960 175");
    controls.forEach((button,i) => {
      const id = button.getAttribute("aria-controls");
      const papers = id === "neuro" ? graph.papers : selected.filter(p => p.domain === id);
      if (papers.length) drawGroup(svg, papers, id, (i+.5)*960/controls.length);
    });
    document.getElementById("overview").append(svg.node());
    document.getElementById("scope").hidden = false;
  }).catch(() => {
    document.getElementById("overview").textContent = "The topic overview could not be loaded.";
  });
})();
