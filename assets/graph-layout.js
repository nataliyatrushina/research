// One shared layout per source and view. Neither renderer mutates its coordinates.
window.ResearchGraph = (() => {
  const sources = new Map();

  function network(papers, field) {
    const byId = new Map(), pairs = new Map();
    papers.forEach((paper, index) => {
      const ids = [...new Set(paper[field] || [])].sort();
      ids.forEach((id, i) => {
        if (!byId.has(id)) byId.set(id, {id, ps: []});
        byId.get(id).ps.push(index);
        for (const other of ids.slice(0, i)) {
          const key = JSON.stringify([other, id]);
          if (!pairs.has(key)) pairs.set(key, {source: byId.get(other), target: byId.get(id), w: 0});
          pairs.get(key).w++;
        }
      });
    });
    const nodes = [...byId.values()], links = [...pairs.values()];
    if (nodes.length) {
      // Keep the original overview forces and paper order. No live simulation.
      d3.forceSimulation(nodes).stop().randomSource(d3.randomLcg(1))
        .force("link", d3.forceLink(links).distance(52))
        .force("charge", d3.forceManyBody().strength(-145))
        .force("x", d3.forceX(0).strength(.06))
        .force("y", d3.forceY(0).strength(.32))
        .force("space", d3.forceCollide(14)).tick(200);
      const x = d3.scaleLinear(d3.extent(nodes, n => n.x), [0, 274]);
      const y = d3.scaleLinear(d3.extent(nodes, n => n.y), [0, 135]);
      for (const n of nodes) {
        n.x = x(n.x);
        n.y = y(n.y);
        n.radius = 3.5 + Math.sqrt(n.ps.length) * 2.6;
      }
    }
    return {nodes, links};
  }

  function prepare(data) {
    const papers = data.papers.slice().sort((a,b) => (a.position ?? 0) - (b.position ?? 0));
    const concepts = new Map(Object.entries(data.concepts || {}));
    for (const paper of papers) {
      for (const [topic, id] of Object.entries(paper.concepts || {})) {
        if (!paper.topics.includes(topic)) continue;
        // Suppress ambiguous assignments rather than drawing a questionable link.
        concepts.set(topic, concepts.has(topic) && concepts.get(topic) !== id ? null : id);
      }
    }
    const layouts = new Map();
    return {...data, papers, concepts, layout(field) {
      if (!layouts.has(field)) layouts.set(field, network(papers, field));
      return layouts.get(field);
    }};
  }

  const domains = new Map();
  function load(src, domain) {
    if (!sources.has(src)) {
      sources.set(src, fetch(src, {mode:"same-origin"}).then(response => {
        if (!response.ok) throw Error("Missing graph data");
        return response.json();
      }));
    }
    const key = JSON.stringify([src, domain]);
    if (!domains.has(key)) {
      domains.set(key, sources.get(src).then(data => {
        if (!Array.isArray(data)) return prepare(data);
        const papers = data.filter(p => p.domain === domain);
        const views = [{field:"topics", label:"Topics"}];
        if (papers.some(p => p.methods?.length)) {
          views.push({field:"methods", label:"Methods (my contribution)"});
        }
        return prepare({papers, views});
      }));
    }
    return domains.get(key);
  }

  function curve({source:a, target:b}) {
    const cx = (a.x+b.x)/2 + (b.y-a.y)*.12;
    // Keep distant cross-domain curves inside the short overview.
    const bend = (b.x-a.x)*.12;
    const cy = (a.y+b.y)/2 - (a.domain ? Math.min(32, bend) : bend);
    return "M"+a.x+","+a.y+" Q"+cx+","+cy+" "+b.x+","+b.y;
  }

  function edges(group, links) {
    return group.append("g").selectAll("path").data(links).join("path")
      .attr("d", curve).attr("stroke-width", d => .8 + d.w*.32);
  }

  // Only explicit, curated concept IDs connect domains. Never match display text.
  function bridges(groups) {
    const concepts = new Map(), links = [];
    for (const {id, offset, graph} of groups) {
      for (const node of graph.layout("topics").nodes) {
        const concept = graph.concepts.get(node.id);
        if (typeof concept !== "string" || !concept.trim()) continue;
        const target = {domain:id, x:node.x+offset, y:node.y+20};
        if (!concepts.has(concept)) concepts.set(concept, []);
        const points = concepts.get(concept);
        for (const source of points) {
          if (source.domain !== id) links.push({source, target, w:1});
        }
        points.push(target);
      }
    }
    return links;
  }

  return {load, prepare, edges, bridges};
})();
