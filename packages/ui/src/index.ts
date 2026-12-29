// Aggregate registration entry.
//
// Importing this module registers every component on the supported list.
// Add one line per supported component, in this form:
//
//   export * from './components/<name>/index.js';
//
// The list lives in supported-components.json. Keep this file to those lines,
// comments and `export {};`. `pnpm lint` fails on anything else, and when the
// file and the list disagree.

export * from './components/search-list/index.js';
export * from './components/approval-card/index.js';
export * from './components/streaming-text/index.js';
export * from './components/thinking-state/index.js';
export * from './components/loading-state/index.js';
export * from './components/approval-expired/index.js';
export * from './components/tool-chips/index.js';
export * from './components/sidebar-nav/index.js';
export * from './components/chat-composer/index.js';
export * from './components/prompt-bar/index.js';
export * from './components/filter-table/index.js';
export * from './components/code-block/index.js';
export * from './components/context-cards/index.js';
export * from './components/recommendation-card/index.js';
export * from './components/diff-table/index.js';
export * from './components/task-rows/index.js';
export * from './components/credential-setup/index.js';
export * from './components/fine-tune-card/index.js';
export * from './components/agent-screen/index.js';
export * from './components/selection-actions/index.js';
export * from './components/automation-sentence/index.js';
export * from './components/agent-ask/index.js';
export * from './components/task-rows-plan/index.js';
export * from './components/flowchart/index.js';
export * from './components/records-table/index.js';
export * from './components/insight-cards/index.js';
export * from './components/agent-avatar/index.js';
