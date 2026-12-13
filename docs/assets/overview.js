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

  const model = window.ResearchGraph;
  async function render() {
    const response = await fetch("data/overview.json", {mode:"same-origin"});
    if (!response.ok) throw Error("Missing overview data");
    const selected = await response.json();
    const groups = await Promise.all(Array.from(controls, async (button, i) => {
      const id = button.getAttribute("aria-controls");
      const root = document.getElementById(id).querySelector(".kg[data-src]");
      const graph = root ? await model.load(root.getAttribute("data-src"))
        : model.prepare({papers:selected.filter(p => p.domain === id)});
      return {id, graph, offset: i*320+23};
    }));

    const svg = d3.create("svg").attr("viewBox", "0 0 " + groups.length*320 + " 175");
    const bridges = model.bridges(groups);
    if (bridges.length) {
      model.edges(svg.append("g").attr("class", "bridges"), bridges);
      document.getElementById("scope").append(" Dashed lines mark documented concepts shared across domains.");
    }
    for (const {id, graph, offset} of groups) {
      const {nodes, links} = graph.layout("topics");
      const group = svg.append("g").attr("class", id)
        .attr("transform", "translate("+offset+",20)");
      model.edges(group, links);
      group.selectAll("circle").data(nodes).join("circle")
        .attr("cx", n => n.x).attr("cy", n => n.y).attr("r", n => n.radius);
    }
    document.getElementById("overview").append(svg.node());
    document.getElementById("scope").hidden = false;
  }
  render().catch(() => {
    document.getElementById("overview").textContent = "The topic overview could not be loaded.";
  });
})();
