import { readFileSync, writeFileSync } from "fs";

const graph = JSON.parse(readFileSync("dependency_graph.json", "utf-8"));

// Color palette per service
const SERVICE_COLORS = {
  "Google/Calendar": { bg: "#4285F4", border: "#1967D2", text: "#fff" },
  "Google/Gmail":    { bg: "#EA4335", border: "#C62828", text: "#fff" },
  "Google/Drive":    { bg: "#34A853", border: "#1E8E3E", text: "#fff" },
  "Google/Sheets":   { bg: "#0F9D58", border: "#137333", text: "#fff" },
  "Google/Docs":     { bg: "#4285F4", border: "#1A73E8", text: "#fff" },
  "Google/Tasks":    { bg: "#FBBC05", border: "#F29900", text: "#333" },
  "Google/Photos":   { bg: "#9C27B0", border: "#7B1FA2", text: "#fff" },
  "Google/Contacts": { bg: "#009688", border: "#00796B", text: "#fff" },
  "Google/Slides":   { bg: "#FF7043", border: "#E64A19", text: "#fff" },
  "Google/Maps":     { bg: "#00ACC1", border: "#00838F", text: "#fff" },
  "Google/Analytics":{ bg: "#FF6D00", border: "#E65100", text: "#fff" },
  "Google/Other":    { bg: "#90A4AE", border: "#607D8B", text: "#fff" },
  "GitHub/Issues":   { bg: "#2DA44E", border: "#1A7F37", text: "#fff" },
  "GitHub/PRs":      { bg: "#0969DA", border: "#0550AE", text: "#fff" },
  "GitHub/Releases": { bg: "#6F42C1", border: "#512A97", text: "#fff" },
  "GitHub/Actions":  { bg: "#2088FF", border: "#0968DA", text: "#fff" },
  "GitHub/Git":      { bg: "#F05133", border: "#C0392B", text: "#fff" },
  "GitHub/Gists":    { bg: "#24292F", border: "#000", text: "#fff" },
  "GitHub/Orgs":     { bg: "#8B949E", border: "#6E7681", text: "#fff" },
  "GitHub/Users":    { bg: "#58A6FF", border: "#388BFD", text: "#fff" },
  "GitHub/Projects": { bg: "#7C3AED", border: "#6D28D9", text: "#fff" },
  "GitHub/Secrets":  { bg: "#E11D48", border: "#BE123C", text: "#fff" },
  "GitHub/Search":   { bg: "#D97706", border: "#B45309", text: "#fff" },
  "GitHub/Other":    { bg: "#484F58", border: "#32383F", text: "#fff" },
};

function color(service) {
  return SERVICE_COLORS[service] ?? { bg: "#aaa", border: "#888", text: "#fff" };
}

// Compute in-degree and out-degree for sizing
const inDeg = {}, outDeg = {};
for (const e of graph.edges) {
  outDeg[e.from] = (outDeg[e.from] || 0) + 1;
  inDeg[e.to] = (inDeg[e.to] || 0) + 1;
}

// Only nodes with at least 1 edge
const nodes = graph.nodes.map((n) => {
  const c = color(n.service);
  const deg = (outDeg[n.id] || 0) + (inDeg[n.id] || 0);
  return {
    id: n.id,
    label: n.label.length > 28 ? n.label.slice(0, 26) + "…" : n.label,
    title: `<b>${n.label}</b><br><i>${n.service}</i><br>${n.description}<br><small>Provides→ ${outDeg[n.id]||0} tools | Needs← ${inDeg[n.id]||0} providers</small>`,
    color: { background: c.bg, border: c.border, highlight: { background: c.bg, border: "#FFD700" } },
    font: { color: c.text, size: 12 },
    value: Math.max(10, Math.min(60, 10 + deg * 2)),
    group: n.service,
    service: n.service,
    toolkit: n.toolkit,
  };
});

const edges = graph.edges.map((e, i) => ({
  id: i,
  from: e.from,
  to: e.to,
  title: `param: <b>${e.param}</b>`,
  arrows: { to: { enabled: true, scaleFactor: 0.5 } },
  color: { color: "#aaa", highlight: "#FFD700", opacity: 0.6 },
  width: 1,
}));

// Summary stats
const services = [...new Set(graph.nodes.map(n => n.service))].sort();
const topProviders = Object.entries(outDeg)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 15)
  .map(([slug, count]) => {
    const n = graph.nodes.find(x => x.id === slug);
    return { slug, name: n?.label ?? slug, count, service: n?.service ?? "" };
  });
const topConsumers = Object.entries(inDeg)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 15)
  .map(([slug, count]) => {
    const n = graph.nodes.find(x => x.id === slug);
    return { slug, name: n?.label ?? slug, count, service: n?.service ?? "" };
  });

const legend = services.map((svc) => {
  const c = color(svc);
  const nodeCount = graph.nodes.filter(n => n.service === svc).length;
  return `<div class="legend-item"><span class="dot" style="background:${c.bg};border:2px solid ${c.border}"></span>${svc} (${nodeCount})</div>`;
}).join("");

const topProvidersHtml = topProviders.map(p =>
  `<tr><td><code style="font-size:11px">${p.slug}</code></td><td>${p.name}</td><td><b>${p.count}</b></td></tr>`
).join("");

const topConsumersHtml = topConsumers.map(p =>
  `<tr><td><code style="font-size:11px">${p.slug}</code></td><td>${p.name}</td><td><b>${p.count}</b></td></tr>`
).join("");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Composio Tool Dependency Graph</title>
<script src="https://cdnjs.cloudflare.com/ajax/libs/vis-network/9.1.6/standalone/umd/vis-network.min.js"></script>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #0d1117; color: #c9d1d9; }
  h1 { padding: 16px 20px; font-size: 20px; background: #161b22; border-bottom: 1px solid #30363d; }
  h1 span { color: #58a6ff; }
  .stats { display: flex; gap: 12px; padding: 10px 20px; background: #161b22; border-bottom: 1px solid #30363d; flex-wrap: wrap; }
  .stat { background: #21262d; border: 1px solid #30363d; border-radius: 6px; padding: 8px 16px; text-align: center; }
  .stat-num { font-size: 22px; font-weight: 700; color: #58a6ff; }
  .stat-label { font-size: 11px; color: #8b949e; margin-top: 2px; }
  .layout { display: flex; height: calc(100vh - 110px); }
  #sidebar { width: 280px; min-width: 240px; background: #161b22; border-right: 1px solid #30363d; overflow-y: auto; padding: 12px; }
  #sidebar h3 { font-size: 13px; color: #8b949e; text-transform: uppercase; letter-spacing: 0.05em; margin: 12px 0 6px; }
  #sidebar h3:first-child { margin-top: 0; }
  .legend { display: flex; flex-direction: column; gap: 4px; }
  .legend-item { display: flex; align-items: center; gap: 7px; font-size: 12px; cursor: pointer; padding: 3px 4px; border-radius: 4px; }
  .legend-item:hover { background: #21262d; }
  .dot { width: 12px; height: 12px; border-radius: 50%; flex-shrink: 0; }
  #graph-container { flex: 1; position: relative; }
  #graph { width: 100%; height: 100%; }
  .controls { position: absolute; top: 10px; right: 10px; display: flex; flex-direction: column; gap: 6px; z-index: 10; }
  .btn { background: #21262d; border: 1px solid #30363d; color: #c9d1d9; padding: 6px 12px; border-radius: 6px; cursor: pointer; font-size: 12px; }
  .btn:hover { background: #30363d; }
  #search-box { width: 100%; padding: 6px 8px; background: #21262d; border: 1px solid #30363d; color: #c9d1d9; border-radius: 6px; font-size: 12px; margin-bottom: 8px; }
  #info-panel { position: absolute; bottom: 10px; left: 10px; width: 320px; background: #161b22; border: 1px solid #30363d; border-radius: 8px; padding: 12px; font-size: 12px; display: none; z-index: 20; max-height: 300px; overflow-y: auto; }
  #info-panel h4 { font-size: 14px; margin-bottom: 6px; color: #58a6ff; }
  #info-panel p { color: #8b949e; margin-bottom: 4px; }
  .filter-group { margin-bottom: 8px; }
  .filter-group label { display: flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; margin-bottom: 3px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th { text-align: left; padding: 4px 6px; color: #8b949e; border-bottom: 1px solid #30363d; }
  td { padding: 3px 6px; border-bottom: 1px solid #21262d; }
  td code { color: #58a6ff; }
</style>
</head>
<body>
<h1>Composio Tool <span>Dependency Graph</span> — Google Super &amp; GitHub</h1>
<div class="stats">
  <div class="stat"><div class="stat-num">${graph.nodes.length}</div><div class="stat-label">Nodes (tools)</div></div>
  <div class="stat"><div class="stat-num">${graph.edges.length}</div><div class="stat-label">Dependency edges</div></div>
  <div class="stat"><div class="stat-num">${services.length}</div><div class="stat-label">Service groups</div></div>
  <div class="stat"><div class="stat-num">${graph.nodes.filter(n=>n.toolkit==='googlesuper').length}</div><div class="stat-label">Google Super tools</div></div>
  <div class="stat"><div class="stat-num">${graph.nodes.filter(n=>n.toolkit==='github').length}</div><div class="stat-label">GitHub tools</div></div>
</div>
<div class="layout">
  <div id="sidebar">
    <input id="search-box" type="text" placeholder="Search tools…">
    <h3>Legend</h3>
    <div class="legend">${legend}</div>
    <h3 style="margin-top:16px">Top Providers (most dependents)</h3>
    <table><thead><tr><th>Slug</th><th>Name</th><th>#</th></tr></thead><tbody>${topProvidersHtml}</tbody></table>
    <h3 style="margin-top:12px">Top Consumers (most dependencies)</h3>
    <table><thead><tr><th>Slug</th><th>Name</th><th>#</th></tr></thead><tbody>${topConsumersHtml}</tbody></table>
  </div>
  <div id="graph-container">
    <div id="graph"></div>
    <div class="controls">
      <button class="btn" onclick="network.fit()">Fit All</button>
      <button class="btn" onclick="togglePhysics()">Toggle Physics</button>
      <button class="btn" id="filter-gs" onclick="filterToolkit('googlesuper')">Google Only</button>
      <button class="btn" id="filter-gh" onclick="filterToolkit('github')">GitHub Only</button>
      <button class="btn" onclick="filterToolkit(null)">Show All</button>
    </div>
    <div id="info-panel"></div>
  </div>
</div>

<script>
const allNodes = ${JSON.stringify(nodes)};
const allEdges = ${JSON.stringify(edges)};

const nodesDS = new vis.DataSet(allNodes);
const edgesDS = new vis.DataSet(allEdges);

const container = document.getElementById("graph");
const options = {
  nodes: {
    shape: "dot",
    scaling: { min: 10, max: 50, label: { enabled: true, min: 10, max: 18 } },
    borderWidth: 2,
  },
  edges: {
    smooth: { type: "continuous", roundness: 0.3 },
    arrows: { to: { enabled: true, scaleFactor: 0.5 } },
  },
  physics: {
    enabled: true,
    solver: "forceAtlas2Based",
    forceAtlas2Based: { gravitationalConstant: -50, centralGravity: 0.005, springLength: 120, springConstant: 0.08, damping: 0.4, avoidOverlap: 0.5 },
    maxVelocity: 50,
    stabilization: { enabled: true, iterations: 200 },
  },
  interaction: { hover: true, tooltipDelay: 150, navigationButtons: false, zoomView: true },
};

const network = new vis.Network(container, { nodes: nodesDS, edges: edgesDS }, options);

let physicsOn = true;
function togglePhysics() {
  physicsOn = !physicsOn;
  network.setOptions({ physics: { enabled: physicsOn } });
}

network.on("click", function(params) {
  const panel = document.getElementById("info-panel");
  if (params.nodes.length > 0) {
    const nodeId = params.nodes[0];
    const node = allNodes.find(n => n.id === nodeId);
    const outE = allEdges.filter(e => e.from === nodeId);
    const inE  = allEdges.filter(e => e.to === nodeId);
    const outNames = outE.map(e => {
      const n = allNodes.find(x => x.id === e.to);
      return \`<li><b>\${n?.label ?? e.to}</b> (param: \${e.title.replace(/<[^>]*>/g,'')})</li>\`;
    }).join("");
    const inNames = inE.map(e => {
      const n = allNodes.find(x => x.id === e.from);
      return \`<li><b>\${n?.label ?? e.from}</b></li>\`;
    }).join("");
    panel.style.display = "block";
    panel.innerHTML = \`<h4>\${node.label}</h4>
      <p><i>\${node.service}</i></p>
      <p style="margin-top:6px;color:#c9d1d9">\${node.title.replace(/<[^>]*>/g,' ').slice(0,200)}</p>
      <details open><summary style="cursor:pointer;margin-top:8px;color:#58a6ff">Enables (\${outE.length} tools)</summary><ul style="padding-left:14px;margin-top:4px">\${outNames}</ul></details>
      <details><summary style="cursor:pointer;margin-top:4px;color:#58a6ff">Requires (\${inE.length} providers)</summary><ul style="padding-left:14px;margin-top:4px">\${inNames}</ul></details>\`;
  } else {
    panel.style.display = "none";
  }
});

function filterToolkit(toolkit) {
  if (!toolkit) {
    nodesDS.clear(); nodesDS.add(allNodes);
    edgesDS.clear(); edgesDS.add(allEdges);
    return;
  }
  const filtered = allNodes.filter(n => n.toolkit === toolkit);
  const filteredIds = new Set(filtered.map(n => n.id));
  const filteredEdges = allEdges.filter(e => filteredIds.has(e.from) && filteredIds.has(e.to));
  nodesDS.clear(); nodesDS.add(filtered);
  edgesDS.clear(); edgesDS.add(filteredEdges);
  network.fit();
}

document.getElementById("search-box").addEventListener("input", function(e) {
  const q = e.target.value.toLowerCase();
  if (!q) {
    nodesDS.update(allNodes.map(n => ({ id: n.id, opacity: 1, color: n.color })));
    return;
  }
  nodesDS.update(allNodes.map(n => {
    const match = n.id.toLowerCase().includes(q) || n.label.toLowerCase().includes(q);
    return { id: n.id, opacity: match ? 1 : 0.1 };
  }));
});
</script>
</body>
</html>`;

writeFileSync("graph_viz.html", html);
console.log("Visualization saved: graph_viz.html");
console.log(`  ${graph.nodes.length} nodes, ${graph.edges.length} edges`);
