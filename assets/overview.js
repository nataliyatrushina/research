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

  // Search can link directly to a subsection inside a hidden domain.
  function revealSection() {
    const target = document.getElementById(location.hash.slice(1));
    if (!target) return;
    const section = target.closest(".research > section");
    if (!section?.hidden) return;
    const button = Array.from(controls).find(b => b.getAttribute("aria-controls") === section.id);
    button?.click();
    target.scrollIntoView();
  }
  window.addEventListener("hashchange", revealSection);
  revealSection();

  const model = window.ResearchGraph;
  async function render() {
    const groups = await Promise.all(Array.from(controls, async (button, i) => {
      const id = button.getAttribute("aria-controls");
      const root = document.getElementById(id).querySelector(".kg[data-src]");
      const graph = await model.load(root?.getAttribute("data-src") || "data/overview.json",
        root ? root.getAttribute("data-domain") : id);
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
