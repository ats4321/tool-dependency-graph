# Tool Dependency Graph

A dependency graph for **Google Workspace** and **GitHub** API tools that maps which tools must run first to provide required parameters for other tools.

## What is this?

When executing API tools autonomously, some actions require inputs that can only be obtained by first running other tools. For example:

- To reply to a Gmail thread, you need a `thread_id` → first run **List Threads**
- To add assignees to an issue, you need an `issue_number` → first run **List Issues**
- To delete a calendar event, you need an `event_id` → first run **List Events**

This project analyzes 1,309 tools across both toolkits and builds a directed graph of those dependencies.

## Stats

| | Count |
|---|---|
| Tools analyzed | 1,309 |
| Nodes in graph | 754 |
| Dependency edges | 1,852 |
| Google Workspace tools | 442 |
| GitHub tools | 867 |

## Visualization

Open `graph_viz.html` in your browser for an interactive visualization.

**Features:**
- Color-coded nodes by service group (Gmail, Drive, Sheets, GitHub Issues, PRs, etc.)
- Click any node to see what tools it enables and what it depends on
- Search bar to find specific tools
- Filter to Google or GitHub only
- Node size scales with number of connections

## Services Covered

**Google Workspace**
- Calendar (events, ACLs, calendar list)
- Gmail (threads, messages, labels, drafts)
- Drive (files, folders, permissions, comments)
- Sheets (spreadsheets, sheets, values)
- Docs (documents, named ranges)
- Tasks
- Photos (albums, media items)
- Maps (geocoding, places, directions)
- Analytics

**GitHub**
- Issues, Labels & Milestones
- Pull Requests & Reviews
- Git (commits, branches, tags, refs)
- Actions (workflows, runs, jobs)
- Releases & Assets
- Organizations & Teams
- Users
- Gists
- Projects
- Secrets & Variables

## Output

- **`dependency_graph.json`** — machine-readable graph with nodes and edges
- **`graph_viz.html`** — interactive browser visualization

### Graph format

```json
{
  "nodes": [
    {
      "id": "GITHUB_LIST_REPOSITORY_ISSUES",
      "label": "List repository issues",
      "service": "GitHub/Issues",
      "toolkit": "github",
      "description": "..."
    }
  ],
  "edges": [
    {
      "from": "GITHUB_LIST_REPOSITORY_ISSUES",
      "to": "GITHUB_ADD_ASSIGNEES_TO_AN_ISSUE",
      "param": "issue_number",
      "reason": "provider supplies required parameter"
    }
  ]
}
```

## How it works

1. **Fetch** — pulls all tool schemas (name, description, input parameters) via the Composio SDK
2. **Analyze** — for each tool's required inputs, maps parameter names to the tools that produce those values using domain knowledge rules
3. **Build** — constructs a directed graph where an edge `A → B` means "run A first to get the value B needs"
4. **Visualize** — renders the graph as an interactive HTML page using [vis.js](https://visjs.org/)

## Setup

```bash
npm install
```

Fetch tools (requires a Composio API key):
```bash
COMPOSIO_API_KEY=your_key node src/fetch-sdk.mjs
```

Build the dependency graph:
```bash
node src/build-graph.mjs
```

Generate the visualization:
```bash
node src/gen-viz.mjs
```
