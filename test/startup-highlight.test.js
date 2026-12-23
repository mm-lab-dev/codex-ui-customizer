"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createHistoryUI } = require("../src/features/history/runtime/history-ui");
const { createStartupChat } = require("../src/features/history/runtime/startup-chat");

function ui(startup = true) {
  const contexts = [];
  const React = {
    createContext(value) { const context = { value, Provider: {} }; contexts.push(context); return context; },
    useContext: context => context.value,
  };
  const latest = createStartupChat({ querySelector: () => ({ content: "/local/restored" }) }, {}).latest;
  let rows = [];
  const jsx = (type, props) => ({ type, props });
  const history = createHistoryUI(React, jsx,
    () => ({ useFolderSuffix: (_, previous) => previous }), () => ({}), "", {
      location: () => ({ pathname: "/", search: "" }), match: () => null, isHome: () => true,
      conversations: () => ({ data: rows }),
      latest: (data, projects) => { assert.equal(startup, true); return latest(data.map(conversation => ({ kind: "local", conversation })), projects); },
    }, { documentElement: { lang: "ja" } }, {}, { startup, pins: false });
  function header(data, projects) {
    rows = data;
    const provider = history.Header({ native: () => {}, props: {}, workspace: projects });
    contexts[0].value = provider.props.value;
    const content = provider.props.children;
    contexts[1].value = content.type(content.props).props.value;
  }
  const row = data => history.Row({ row: data, children: { type: () => {}, props: { titleSuffix: "native suffix" } } });
  return { header, row };
}

test("startup marker tracks workspace activity, preserves title data and keeps host identities separate", () => {
  const history = ui();
  const older = { hostId: "local", conversationId: "older", cwd: "C:/repo", recencyAt: 1 };
  const latest = { hostId: "local", conversationId: "latest", cwd: "C:/repo/sub", recencyAt: 2 };
  const remote = { ...latest, hostId: "remote", recencyAt: 100 };
  const outside = { ...latest, conversationId: "outside", cwd: "C:/other", recencyAt: 200 };
  const projects = { work: { rootPaths: ["C:/repo"] } };
  const rows = [remote, outside, older, latest];
  history.header(rows, {});
  assert.equal(history.row(latest).props["data-cuc-startup-row"], undefined);
  history.header(rows, projects);
  for (const candidate of rows) assert.equal(history.row(candidate).props["data-cuc-startup-row"], candidate === latest ? "true" : undefined);
  const marked = history.row(latest);
  const marker = marked.props.children[0].props;
  assert.equal(marker.children, undefined);
  assert.equal(marker.style.backgroundColor, "#3794ff");
  assert.equal(marker["aria-label"], marker.title);
  assert.match(marked.props.children[0].props.title, /次回起動/);
  assert.equal(marked.props.children[1].props.children.props.titleSuffix, "native suffix");
  history.header([{ ...older, recencyAt: 10 }, latest], projects);
  assert.equal(history.row(older).props["data-cuc-startup-row"], "true");
  assert.equal(history.row(latest).props["data-cuc-startup-row"], undefined);
  history.header(rows, { other: { rootPaths: ["C:/missing"] } });
  assert.equal(history.row(latest).props["data-cuc-startup-row"], undefined);
});

test("disabled startup neither computes a candidate nor adds an icon", () => {
  const history = ui(false);
  const row = { hostId: "local", conversationId: "latest", cwd: "C:/repo", recencyAt: 2 };
  history.header([row], { work: { rootPaths: ["C:/repo"] } });
  const rendered = history.row(row);
  assert.equal(rendered.props["data-cuc-startup-row"], undefined);
  assert.equal(rendered.props.children[0], null);
});
