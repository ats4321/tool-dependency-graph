/**
 * Builds a high-quality tool dependency graph for Google Super + GitHub tools.
 *
 * Approach:
 *  1. Domain-knowledge rules: explicit mappings of "which tool provides which ID"
 *  2. Name-based matching: normalize param names → find provider tools
 *  3. Description-pattern matching: extract "requires X from Y" hints in descriptions
 *
 * Output: dependency_graph.json + graph_viz.html
 */

import { readFileSync, writeFileSync } from "fs";

const gsTools = JSON.parse(readFileSync("googlesuper_tools.json", "utf-8"));
const ghTools = JSON.parse(readFileSync("github_tools.json", "utf-8"));
const allTools = [...gsTools, ...ghTools];
const toolBySlug = Object.fromEntries(allTools.map((t) => [t.slug, t]));

// ─── helpers ──────────────────────────────────────────────────────────────────

function norm(k) {
  return k.toLowerCase().replace(/[-_\s]/g, "");
}

function getRequired(tool) {
  return (tool.inputParameters?.required ?? []);
}

function getAllInputs(tool) {
  return Object.keys(tool.inputParameters?.properties ?? {});
}

// ─── explicit domain-knowledge provider map ───────────────────────────────────
// Maps normalised parameter key → list of tool slugs that produce/provide that value.
// A tool provides a value when it's a LIST/GET/SEARCH that returns the ID in its results.

const PROVIDERS = {
  // ── Google Calendar ─────────────────────────────────────────────────────────
  calendarid: [
    "GOOGLESUPER_ACL_LIST",
    "GOOGLESUPER_CALENDAR_LIST_GET",
    "GOOGLESUPER_GET_CALENDAR",
    "GOOGLESUPER_GET_CALENDAR_PROFILE",
    "GOOGLESUPER_EVENTS_LIST_ALL_CALENDARS",
  ],
  "calendar_id": [ // same after norm
    "GOOGLESUPER_ACL_LIST",
    "GOOGLESUPER_CALENDAR_LIST_GET",
    "GOOGLESUPER_GET_CALENDAR",
  ],
  ruleid: ["GOOGLESUPER_ACL_LIST"],
  rule_id: ["GOOGLESUPER_ACL_LIST"],
  eventid: ["GOOGLESUPER_EVENTS_LIST", "GOOGLESUPER_FIND_EVENT", "GOOGLESUPER_EVENTS_GET"],
  event_id: ["GOOGLESUPER_EVENTS_LIST", "GOOGLESUPER_FIND_EVENT"],

  // ── Google Drive ─────────────────────────────────────────────────────────────
  fileid: [
    "GOOGLESUPER_LIST_FILES",
    "GOOGLESUPER_DRIVE_SEARCH",
    "GOOGLESUPER_COPY_FILE",
    "GOOGLESUPER_CREATE_FILE_FROM_TEXT",
    "GOOGLESUPER_CREATE_FOLDER",
  ],
  file_id: [
    "GOOGLESUPER_LIST_FILES",
    "GOOGLESUPER_DRIVE_SEARCH",
    "GOOGLESUPER_COPY_FILE",
    "GOOGLESUPER_CREATE_FILE_FROM_TEXT",
  ],
  folderid: ["GOOGLESUPER_CREATE_FOLDER", "GOOGLESUPER_LIST_FILES"],
  folder_id: ["GOOGLESUPER_CREATE_FOLDER", "GOOGLESUPER_LIST_FILES"],
  driveid: ["GOOGLESUPER_CREATE_DRIVE", "GOOGLESUPER_LIST_DRIVES"],
  drive_id: ["GOOGLESUPER_CREATE_DRIVE", "GOOGLESUPER_LIST_DRIVES"],
  permissionid: ["GOOGLESUPER_LIST_PERMISSIONS", "GOOGLESUPER_CREATE_PERMISSION"],
  permission_id: ["GOOGLESUPER_LIST_PERMISSIONS", "GOOGLESUPER_CREATE_PERMISSION"],
  commentid: ["GOOGLESUPER_LIST_COMMENTS", "GOOGLESUPER_CREATE_COMMENT"],
  comment_id: ["GOOGLESUPER_LIST_COMMENTS", "GOOGLESUPER_CREATE_COMMENT"],
  replyid: ["GOOGLESUPER_LIST_REPLIES", "GOOGLESUPER_CREATE_REPLY"],
  reply_id: ["GOOGLESUPER_LIST_REPLIES", "GOOGLESUPER_CREATE_REPLY"],

  // ── Google Sheets ────────────────────────────────────────────────────────────
  spreadsheetid: [
    "GOOGLESUPER_CREATE_SPREADSHEET",
    "GOOGLESUPER_LIST_FILES",
    "GOOGLESUPER_DRIVE_SEARCH",
    "GOOGLESUPER_BATCH_GET",
  ],
  spreadsheet_id: [
    "GOOGLESUPER_CREATE_SPREADSHEET",
    "GOOGLESUPER_LIST_FILES",
    "GOOGLESUPER_DRIVE_SEARCH",
  ],
  sheetid: ["GOOGLESUPER_CREATE_SPREADSHEET", "GOOGLESUPER_ADD_SHEET", "GOOGLESUPER_BATCH_GET"],
  sheet_id: ["GOOGLESUPER_CREATE_SPREADSHEET", "GOOGLESUPER_ADD_SHEET"],
  sheetname: ["GOOGLESUPER_LIST_SHEETS", "GOOGLESUPER_ADD_SHEET"],
  sheet_name: ["GOOGLESUPER_LIST_SHEETS", "GOOGLESUPER_ADD_SHEET"],

  // ── Google Docs ──────────────────────────────────────────────────────────────
  documentid: [
    "GOOGLESUPER_CREATE_DOCUMENT",
    "GOOGLESUPER_CREATE_DOCUMENT2",
    "GOOGLESUPER_LIST_FILES",
    "GOOGLESUPER_DRIVE_SEARCH",
  ],
  document_id: [
    "GOOGLESUPER_CREATE_DOCUMENT",
    "GOOGLESUPER_CREATE_DOCUMENT2",
    "GOOGLESUPER_LIST_FILES",
    "GOOGLESUPER_DRIVE_SEARCH",
  ],
  namedrangeid: ["GOOGLESUPER_CREATE_NAMED_RANGE"],
  named_range_id: ["GOOGLESUPER_CREATE_NAMED_RANGE"],

  // ── Gmail ────────────────────────────────────────────────────────────────────
  messageid: [
    "GOOGLESUPER_FETCH_EMAILS",
    "GOOGLESUPER_FETCH_EMAIL_IDS",
    "GOOGLESUPER_CREATE_EMAIL_DRAFT",
  ],
  message_id: [
    "GOOGLESUPER_FETCH_EMAILS",
    "GOOGLESUPER_FETCH_EMAIL_IDS",
    "GOOGLESUPER_CREATE_EMAIL_DRAFT",
  ],
  messageids: [
    "GOOGLESUPER_FETCH_EMAILS",
    "GOOGLESUPER_FETCH_EMAIL_IDS",
  ],
  // NOTE: thread_id is scoped per toolkit — Gmail threads vs GitHub notification threads
  // We handle this in the edge-building phase with toolkit scoping.
  // Gmail-scoped thread_id providers:
  gmailthreadid: [
    "GOOGLESUPER_FETCH_EMAILS",
    "GOOGLESUPER_FETCH_EMAIL_IDS",
    "GOOGLESUPER_LIST_THREADS",
  ],
  labelid: ["GOOGLESUPER_LIST_LABELS", "GOOGLESUPER_CREATE_LABEL"],
  label_id: ["GOOGLESUPER_LIST_LABELS", "GOOGLESUPER_CREATE_LABEL"],
  labelname: ["GOOGLESUPER_LIST_LABELS", "GOOGLESUPER_CREATE_LABEL"],
  label_name: ["GOOGLESUPER_LIST_LABELS", "GOOGLESUPER_CREATE_LABEL"],

  // ── Google Photos ────────────────────────────────────────────────────────────
  albumid: ["GOOGLESUPER_LIST_ALBUMS", "GOOGLESUPER_CREATE_ALBUM"],
  mediaitemmid: ["GOOGLESUPER_LIST_MEDIA_ITEMS", "GOOGLESUPER_BATCH_GET_MEDIA_ITEMS"],
  mediaitemids: ["GOOGLESUPER_LIST_MEDIA_ITEMS"],
  enrichmentitemid: ["GOOGLESUPER_ADD_ENRICHMENT"],

  // ── Google Tasks ─────────────────────────────────────────────────────────────
  tasklistid: ["GOOGLESUPER_LIST_TASKLISTS", "GOOGLESUPER_CREATE_TASKLIST"],
  tasklist_id: ["GOOGLESUPER_LIST_TASKLISTS", "GOOGLESUPER_CREATE_TASKLIST"],
  tasklist: ["GOOGLESUPER_LIST_TASKLISTS", "GOOGLESUPER_CREATE_TASKLIST"],
  taskid: ["GOOGLESUPER_LIST_TASKS", "GOOGLESUPER_CREATE_TASK"],
  task_id: ["GOOGLESUPER_LIST_TASKS", "GOOGLESUPER_CREATE_TASK"],

  // ── Google Contacts/People ───────────────────────────────────────────────────
  resourcename: ["GOOGLESUPER_LIST_CONTACTS", "GOOGLESUPER_GET_CONTACTS", "GOOGLESUPER_PEOPLE_SEARCH"],
  resource_name: ["GOOGLESUPER_LIST_CONTACTS", "GOOGLESUPER_GET_CONTACTS"],
  personid: ["GOOGLESUPER_LIST_CONTACTS", "GOOGLESUPER_GET_CONTACTS"],

  // ── Google Analytics ────────────────────────────────────────────────────────
  property: ["GOOGLESUPER_LIST_PROPERTIES", "GOOGLESUPER_CREATE_PROPERTY"],
  parent: ["GOOGLESUPER_LIST_ACCOUNTS", "GOOGLESUPER_LIST_PROPERTIES"],
  name: [], // too generic — skip

  // ── GitHub — core resource IDs ───────────────────────────────────────────────
  // owner + repo are typically user-provided but can come from search
  issuenumber: [
    "GITHUB_LIST_REPOSITORY_ISSUES",
    "GITHUB_LIST_ISSUES_ASSIGNED_TO_THE_AUTHENTICATED_USER",
    "GITHUB_LIST_ORG_ISSUES_FOR_THE_AUTHENTICATED_USER",
    "GITHUB_CREATE_AN_ISSUE",
    "GITHUB_SEARCH_ISSUES_AND_PULL_REQUESTS",
  ],
  issue_number: [
    "GITHUB_LIST_REPOSITORY_ISSUES",
    "GITHUB_LIST_ISSUES_ASSIGNED_TO_THE_AUTHENTICATED_USER",
    "GITHUB_LIST_ORG_ISSUES_FOR_THE_AUTHENTICATED_USER",
    "GITHUB_CREATE_AN_ISSUE",
    "GITHUB_SEARCH_ISSUES_AND_PULL_REQUESTS",
  ],
  pullnumber: [
    "GITHUB_LIST_PULL_REQUESTS",
    "GITHUB_LIST_PULLS_ASSOCIATED_WITH_COMMIT",
    "GITHUB_CREATE_A_PULL_REQUEST",
    "GITHUB_SEARCH_ISSUES_AND_PULL_REQUESTS",
  ],
  pull_number: [
    "GITHUB_LIST_PULL_REQUESTS",
    "GITHUB_LIST_PULLS_ASSOCIATED_WITH_COMMIT",
    "GITHUB_CREATE_A_PULL_REQUEST",
    "GITHUB_SEARCH_ISSUES_AND_PULL_REQUESTS",
  ],
  releaseid: ["GITHUB_LIST_RELEASES", "GITHUB_CREATE_A_RELEASE"],
  release_id: ["GITHUB_LIST_RELEASES", "GITHUB_CREATE_A_RELEASE"],
  releaseuploadurl: ["GITHUB_CREATE_A_RELEASE"],
  assetid: ["GITHUB_LIST_RELEASE_ASSETS"],
  asset_id: ["GITHUB_LIST_RELEASE_ASSETS"],
  runid: [
    "GITHUB_LIST_WORKFLOW_RUNS_FOR_A_REPOSITORY",
    "GITHUB_LIST_WORKFLOW_RUNS_FOR_A_WORKFLOW",
    "GITHUB_RE_RUN_A_WORKFLOW",
  ],
  run_id: [
    "GITHUB_LIST_WORKFLOW_RUNS_FOR_A_REPOSITORY",
    "GITHUB_LIST_WORKFLOW_RUNS_FOR_A_WORKFLOW",
  ],
  jobid: ["GITHUB_LIST_JOBS_FOR_A_WORKFLOW_RUN"],
  job_id: ["GITHUB_LIST_JOBS_FOR_A_WORKFLOW_RUN"],
  workflowid: ["GITHUB_LIST_REPOSITORY_WORKFLOWS"],
  workflow_id: ["GITHUB_LIST_REPOSITORY_WORKFLOWS"],
  commentid: [
    "GITHUB_LIST_REVIEW_COMMENTS_ON_A_PULL_REQUEST",
    "GITHUB_LIST_ISSUE_COMMENTS",
    "GITHUB_LIST_COMMIT_COMMENTS",
    ...["GITHUB_LIST_COMMENTS", "GITHUB_CREATE_ISSUE_COMMENT"],
  ],
  comment_id: [
    "GITHUB_LIST_REVIEW_COMMENTS_ON_A_PULL_REQUEST",
    "GITHUB_LIST_ISSUE_COMMENTS",
  ],
  reviewid: ["GITHUB_LIST_REVIEWS_FOR_A_PULL_REQUEST", "GITHUB_CREATE_A_REVIEW"],
  review_id: ["GITHUB_LIST_REVIEWS_FOR_A_PULL_REQUEST"],
  invitationid: ["GITHUB_LIST_REPOSITORY_INVITATIONS"],
  invitation_id: ["GITHUB_LIST_REPOSITORY_INVITATIONS"],
  migrationid: ["GITHUB_LIST_USER_MIGRATIONS", "GITHUB_START_USER_MIGRATION"],
  gistid: ["GITHUB_LIST_GISTS_FOR_THE_AUTHENTICATED_USER", "GITHUB_CREATE_A_GIST"],
  gist_id: ["GITHUB_LIST_GISTS_FOR_THE_AUTHENTICATED_USER", "GITHUB_CREATE_A_GIST"],
  teamslug: ["GITHUB_LIST_TEAMS", "GITHUB_CREATE_A_TEAM"],
  team_slug: ["GITHUB_LIST_TEAMS", "GITHUB_CREATE_A_TEAM"],
  runnerid: ["GITHUB_LIST_SELF_HOSTED_RUNNERS_FOR_REPO", "GITHUB_LIST_SELF_HOSTED_RUNNERS_FOR_AN_ORG"],
  runner_id: ["GITHUB_LIST_SELF_HOSTED_RUNNERS_FOR_REPO", "GITHUB_LIST_SELF_HOSTED_RUNNERS_FOR_AN_ORG"],
  runnergroupid: ["GITHUB_LIST_RUNNER_GROUPS_FOR_AN_ORGANIZATION"],
  runner_group_id: ["GITHUB_LIST_RUNNER_GROUPS_FOR_AN_ORGANIZATION"],
  installationid: ["GITHUB_LIST_APP_INSTALLATIONS"],
  installation_id: ["GITHUB_LIST_APP_INSTALLATIONS"],
  repositoryid: ["GITHUB_GET_A_REPOSITORY", "GITHUB_LIST_REPOSITORIES_FOR_A_USER", "GITHUB_SEARCH_REPOSITORIES"],
  repository_id: ["GITHUB_GET_A_REPOSITORY", "GITHUB_LIST_REPOSITORIES_FOR_A_USER"],
  projectid: ["GITHUB_LIST_ORGANIZATION_PROJECTS", "GITHUB_LIST_USER_PROJECTS", "GITHUB_CREATE_AN_ORGANIZATION_PROJECT"],
  project_id: ["GITHUB_LIST_ORGANIZATION_PROJECTS", "GITHUB_LIST_USER_PROJECTS"],
  deploymentid: ["GITHUB_LIST_DEPLOYMENTS"],
  deployment_id: ["GITHUB_LIST_DEPLOYMENTS"],
  checkrunid: ["GITHUB_LIST_CHECK_RUNS_FOR_A_GIT_REFERENCE"],
  check_run_id: ["GITHUB_LIST_CHECK_RUNS_FOR_A_GIT_REFERENCE"],
  checksuiteid: ["GITHUB_LIST_CHECK_SUITES_FOR_A_GIT_REFERENCE"],
  check_suite_id: ["GITHUB_LIST_CHECK_SUITES_FOR_A_GIT_REFERENCE"],
  sha: [
    "GITHUB_LIST_COMMITS",
    "GITHUB_GET_A_COMMIT",
    "GITHUB_CREATE_A_COMMIT",
    "GITHUB_GET_A_REFERENCE",
  ],
  commitssha: ["GITHUB_LIST_COMMITS", "GITHUB_GET_A_COMMIT"],
  headsha: ["GITHUB_LIST_COMMITS", "GITHUB_CREATE_A_COMMIT"],
  head_sha: ["GITHUB_LIST_COMMITS", "GITHUB_CREATE_A_COMMIT"],
  branch: [
    "GITHUB_LIST_BRANCHES",
    "GITHUB_CREATE_A_BRANCH",
    "GITHUB_GET_A_BRANCH",
  ],
  ref: [
    "GITHUB_LIST_BRANCHES",
    "GITHUB_LIST_TAGS",
    "GITHUB_GET_A_REFERENCE",
    "GITHUB_LIST_GIT_REFS",
  ],
  basehead: ["GITHUB_LIST_COMMITS", "GITHUB_LIST_BRANCHES"],
  secretname: ["GITHUB_LIST_REPO_SECRETS", "GITHUB_LIST_ORGANIZATION_SECRETS"],
  secret_name: ["GITHUB_LIST_REPO_SECRETS", "GITHUB_LIST_ORGANIZATION_SECRETS"],
  username: [
    "GITHUB_GET_A_USER",
    "GITHUB_LIST_FOLLOWERS_OF_THE_AUTHENTICATED_USER",
    "GITHUB_LIST_USERS",
    "GITHUB_SEARCH_USERS",
  ],
  assignee: ["GITHUB_LIST_ASSIGNEES", "GITHUB_GET_A_USER"],
  org: ["GITHUB_LIST_ORGANIZATIONS_FOR_THE_AUTHENTICATED_USER", "GITHUB_SEARCH_USERS"],
  roleid: ["GITHUB_LIST_ORG_ROLES"],
  role_id: ["GITHUB_LIST_ORG_ROLES"],
  labelname: ["GITHUB_LIST_LABELS_FOR_A_REPOSITORY", "GITHUB_CREATE_A_LABEL"],
  labels: ["GITHUB_LIST_LABELS_FOR_A_REPOSITORY"],
  milestonenum: ["GITHUB_LIST_MILESTONES"],
  milestone_number: ["GITHUB_LIST_MILESTONES"],
  pagesdeploymentid: ["GITHUB_LIST_GITHUB_PAGES_BUILDS"],
  pages_deployment_id: ["GITHUB_LIST_GITHUB_PAGES_BUILDS"],
};

// normalise all PROVIDERS keys
const normProviders = {};
for (const [k, v] of Object.entries(PROVIDERS)) {
  normProviders[norm(k)] = v;
}

// ─── additional description-based heuristics ──────────────────────────────────
// Some tools describe that they need a value obtained from another specific tool
function descriptionDeps(tool) {
  const desc = (tool.description ?? "").toLowerCase();
  const deps = [];
  if (desc.includes("calendarlist.list") || desc.includes("calendar_list")) {
    deps.push("GOOGLESUPER_ACL_LIST");
  }
  return deps;
}

function toolkit(slug) {
  return slug.startsWith("GITHUB_") ? "github" : "googlesuper";
}

// GitHub notification thread_id providers (separate from Gmail thread_id)
const GITHUB_THREAD_PROVIDERS = [
  "GITHUB_LIST_NOTIFICATIONS_FOR_THE_AUTHENTICATED_USER",
  "GITHUB_LIST_REPO_NOTIFICATIONS_FOR_AUTH_USER",
];

// ─── build edges ──────────────────────────────────────────────────────────────

const edges = []; // { from, to, param, confidence }

for (const consumer of allTools) {
  const consumerTk = toolkit(consumer.slug);
  const required = getRequired(consumer);

  for (const paramName of required) {
    const key = norm(paramName);

    // Special case: thread_id is ambiguous across toolkits
    if (key === "threadid" || key === "thread_id" || paramName === "thread_id") {
      const providers = consumerTk === "github"
        ? GITHUB_THREAD_PROVIDERS
        : ["GOOGLESUPER_FETCH_EMAILS", "GOOGLESUPER_FETCH_EMAIL_IDS", "GOOGLESUPER_LIST_THREADS"];
      for (const provSlug of providers) {
        if (!toolBySlug[provSlug]) continue;
        edges.push({ from: provSlug, to: consumer.slug, param: paramName, confidence: "high", reason: `thread_id:scoped` });
      }
      continue;
    }

    const providers = normProviders[key] ?? [];
    for (const provSlug of providers) {
      if (provSlug === consumer.slug) continue;
      if (!toolBySlug[provSlug]) continue;
      // Prevent spurious cross-toolkit edges: only allow if both are same toolkit
      // OR the param is genuinely cross-service (none in our current map)
      if (toolkit(provSlug) !== consumerTk) continue;
      edges.push({
        from: provSlug,
        to: consumer.slug,
        param: paramName,
        confidence: "high",
        reason: `provider:${provSlug} → param:${paramName}`,
      });
    }
  }
}

// Deduplicate
const seen = new Set();
const uniqueEdges = edges.filter((e) => {
  const k = `${e.from}→${e.to}:${e.param}`;
  if (seen.has(k)) return false;
  seen.add(k);
  return true;
});

// Focus on high-confidence edges for the graph (cleaner visualization)
const highConfEdges = uniqueEdges.filter((e) => e.confidence === "high");

console.log(`Total edges: ${uniqueEdges.length} (high-conf: ${highConfEdges.length})`);

// ─── build graph ──────────────────────────────────────────────────────────────

const nodesInGraph = new Set();
for (const e of highConfEdges) {
  nodesInGraph.add(e.from);
  nodesInGraph.add(e.to);
}

// Assign service category to each node
function serviceOf(slug) {
  if (slug.startsWith("GITHUB_")) {
    if (slug.includes("ISSUE")) return "GitHub/Issues";
    if (slug.includes("PULL_REQUEST") || slug.includes("_PR_") || slug.includes("_A_PULL")) return "GitHub/PRs";
    if (slug.includes("RELEASE")) return "GitHub/Releases";
    if (slug.includes("WORKFLOW") || slug.includes("_RUN") || slug.includes("_JOB")) return "GitHub/Actions";
    if (slug.includes("COMMIT") || slug.includes("BRANCH") || slug.includes("_TAG") || slug.includes("BLOB") || slug.includes("_REF")) return "GitHub/Git";
    if (slug.includes("GIST")) return "GitHub/Gists";
    if (slug.includes("TEAM") || slug.includes("ORG") || slug.includes("MEMBER")) return "GitHub/Orgs";
    if (slug.includes("USER") || slug.includes("FOLLOW") || slug.includes("BLOCK")) return "GitHub/Users";
    if (slug.includes("PROJECT")) return "GitHub/Projects";
    if (slug.includes("SECRET") || slug.includes("VARIABLE")) return "GitHub/Secrets";
    if (slug.includes("SEARCH")) return "GitHub/Search";
    return "GitHub/Other";
  }
  // Google Super
  if (slug.includes("ACL") || slug.includes("CALENDAR") || slug.includes("EVENT") || slug.includes("FREEBUSY")) return "Google/Calendar";
  if (slug.includes("GMAIL") || slug.includes("EMAIL") || slug.includes("THREAD") || slug.includes("MESSAGE") || slug.includes("LABEL") || slug.includes("FORWARD") || slug.includes("REPLY") || slug.includes("FETCH_EMAIL") || slug.includes("DRAFT") || slug.includes("SEND")) return "Google/Gmail";
  if (slug.includes("DRIVE") || slug.includes("FILE") || slug.includes("FOLDER") || slug.includes("PERMISSION") || slug.includes("COMMENT") || slug.includes("SHORTCUT") || slug.includes("RESUMABLE")) return "Google/Drive";
  if (slug.includes("SHEET") || slug.includes("SPREADSHEET") || slug.includes("VALUES") || slug.includes("AGGREGATE") || slug.includes("APPEND_DIMENSION")) return "Google/Sheets";
  if (slug.includes("DOCS") || slug.includes("DOCUMENT") || slug.includes("NAMED_RANGE") || slug.includes("FOOTER") || slug.includes("HEADER") || slug.includes("FOOTNOTE")) return "Google/Docs";
  if (slug.includes("TASK")) return "Google/Tasks";
  if (slug.includes("CONTACT") || slug.includes("PEOPLE")) return "Google/Contacts";
  if (slug.includes("SLIDES") || slug.includes("PRESENTATIONS")) return "Google/Slides";
  if (slug.includes("GEOCODE") || slug.includes("MAPS") || slug.includes("NEARBY") || slug.includes("PLACE") || slug.includes("TILES") || slug.includes("DISTANCE") || slug.includes("DIRECTIONS") || slug.includes("AUTOCOMPLETE")) return "Google/Maps";
  if (slug.includes("ALBUM") || slug.includes("MEDIA_ITEM") || slug.includes("PHOTO")) return "Google/Photos";
  if (slug.includes("ANALYTICS") || slug.includes("PROPERTY") || slug.includes("AUDIENCE") || slug.includes("DIMENSION") || slug.includes("METRIC") || slug.includes("REPORT")) return "Google/Analytics";
  return "Google/Other";
}

const nodes = [...nodesInGraph].map((slug) => {
  const t = toolBySlug[slug];
  return {
    id: slug,
    label: t?.name ?? slug,
    service: serviceOf(slug),
    description: t?.description?.slice(0, 150) ?? "",
    toolkit: slug.startsWith("GITHUB_") ? "github" : "googlesuper",
    requiredInputs: getRequired(t ?? {}).join(", "),
  };
});

const graph = {
  nodes,
  edges: highConfEdges.map((e) => ({
    from: e.from,
    to: e.to,
    param: e.param,
    reason: e.reason,
  })),
};

writeFileSync("dependency_graph.json", JSON.stringify(graph, null, 2));
console.log(`\nGraph: ${nodes.length} nodes, ${highConfEdges.length} edges`);
console.log("Services represented:");
const svcCount = {};
for (const n of nodes) svcCount[n.service] = (svcCount[n.service] || 0) + 1;
Object.entries(svcCount).sort((a,b)=>b[1]-a[1]).forEach(([k,v]) => console.log(`  ${k}: ${v}`));
