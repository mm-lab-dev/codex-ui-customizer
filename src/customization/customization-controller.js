"use strict";

const { CustomizationStore } = require("./customization-store");
const { assertOperationLock, inspectOperationLock, recoverLegacyOperationLock } = require("./operation-lock");

const SUSPENDED_KEY = "customizations.suspended";

function installCustomizations(vscode, context, { fileLinks, plainTextPaste, directoryFilter, applyCss, removeCss, inspectCss, log, getOutput, delay = 1200, stateStoreOptions = {} }) {
  const memory = new Map();
  const state = context.globalState ?? { get: key => memory.get(key), update: async (key, value) => memory.set(key, value) };
  let timer, disposed = false, tail = Promise.resolve(), reloadPending = false, pendingOperations = 0;
  const progressTimers = new Set();
  let sharedSuspended = state.get(SUSPENDED_KEY) === true;
  const store = new CustomizationStore({ getExtension: () => vscode.extensions.getExtension("openai.chatgpt"), ...stateStoreOptions });
  const config = () => vscode.workspace.getConfiguration("codexUiCustomizer");
  const selected = () => config().get("fileLinks.enabled", false) === true;
  const pasteSelected = () => config().get("plainTextPaste.enabled", true) === true;
  const directorySelected = () => config().get("directoryFilter.enabled", true) === true;
  const pinsSelected = () => config().get("pins.enabled", true) === true;
  const startupSelected = () => config().get("startupChat.enabled", false) === true;
  const startupHighlightSelected = () => config().get("startupChat.highlightEnabled", true) === true;
  plainTextPaste ??= { inspect: async () => ({ state: "unapplied" }), reconcile: async () => ({ state: "unapplied" }) };
  directoryFilter ??= { inspect: async () => ({ state: "unapplied" }), reconcile: async () => ({ state: "unapplied" }) };
  const automatic = () => config().get("autoApply", true) === true;
  const suspended = () => sharedSuspended;
  const japanese = vscode.env.language?.startsWith("ja");
  const ui = japanese ? {
    reload: "ウィンドウを再読み込み", output: "出力を表示",
    apply: "設定に従ってカスタマイズを適用しました。",
    remove: "カスタマイズを解除しました。設定値は保持し、Applyまで自動適用を停止します。",
    failure: "一部の処理に失敗しました。出力で各機能の状態を確認してください。",
    save: "作業を保存してから、ボタンでウィンドウを再読み込みしてください。",
    applying: "カスタマイズを適用しています…", removing: "カスタマイズを解除しています…", checking: "カスタマイズを確認しています…",
    waitingLocal: "先の処理が終わるのを待っています…", waitingLock: "別ウィンドウの処理を待っています…", seconds: "秒",
    recover: "終了済みの旧ロックを復旧", recoverConfirm: "この保存先が現在のマシン専用で、ほかのVS Codeウィンドウをすべて閉じた場合のみ続行してください。共有・同期された保存先では実行しないでください。所有プロセスの終了を確認できた旧ロックだけを復旧します。",
    recovered: "旧ロックを復旧しました。必要に応じてApplyまたはRemoveを再実行してください。", noLegacy: "復旧対象の旧ロックはありません。",
  } : {
    reload: "Reload Window", output: "Show Output",
    apply: "Customizations applied according to Settings.",
    remove: "Customizations removed. Settings are preserved; automatic application is suspended until Apply.",
    failure: "Some operations failed. See Output for each feature's state.",
    save: "Save your work, then use the button to reload this window.",
    applying: "Applying customizations…", removing: "Removing customizations…", checking: "Checking customizations…",
    waitingLocal: "Waiting for the previous operation…", waitingLock: "Waiting for another window’s operation…", seconds: "s",
    recover: "Recover exited legacy locks", recoverConfirm: "Continue only if this storage belongs exclusively to this machine and all other VS Code windows are closed. Do not continue for shared or synced storage. Only legacy locks whose owner has exited will be recovered.",
    recovered: "Legacy locks recovered. Run Apply or Remove again if needed.", noLegacy: "No legacy locks need recovery.",
  };

  function withProgress(action, explicit, operation) {
    const running = action === "apply" ? ui.applying : action === "remove" ? ui.removing : ui.checking;
    return vscode.window.withProgress({
      location: explicit ? vscode.ProgressLocation.Notification : vscode.ProgressLocation.Window,
      title: "Codex Customizer", cancellable: false,
    }, async progress => {
      let phase = "running", since = Date.now();
      const report = () => {
        if (disposed) return;
        const waiting = phase !== "running";
        const message = phase === "local" ? ui.waitingLocal : phase === "lock" ? ui.waitingLock : running;
        progress.report({ message: message + (waiting ? ` (${Math.floor((Date.now() - since) / 1000)}${ui.seconds})` : "") });
      };
      const onPhase = next => {
        if (phase === next) return;
        phase = next; since = Date.now(); report();
      };
      report();
      const refresh = setInterval(() => { if (phase !== "running") report(); }, 1000);
      refresh.unref?.(); progressTimers.add(refresh);
      try { return await operation(onPhase); }
      finally { clearInterval(refresh); progressTimers.delete(refresh); }
    });
  }
  function queue(operation, onPhase = () => {}) {
    if (pendingOperations) onPhase("local");
    pendingOperations++;
    const next = tail.then(() => {
      if (disposed) return;
      onPhase("running");
      return store.withLock(async control => {
        if (disposed) return;
        const saved = await control.read();
        // Migrate the previous per-extension-host suspension once. Thereafter
        // disk state is authoritative, including when another window resumes.
        sharedSuspended = saved ?? (state.get(SUSPENDED_KEY) === true);
        if (saved === null) await control.write(sharedSuspended);
        return operation(control);
      }, { onWait: () => onPhase("lock"), onAcquired: () => onPhase("running") });
    }).finally(() => { pendingOperations--; });
    tail = next.catch(() => {});
    return next;
  }
  async function safe(feature, operation) {
    try { await assertOperationLock(); return await operation(); } catch (error) {
      log(`${feature} failed: ${error?.stack ?? error}`);
      return { state: "failed", changed: error?.changed === true, reason: String(error) };
    }
  }
  function headerFeatures(result) {
    const disabled = { state: "unapplied", changed: false, reason: "Disabled in Settings." };
    if (result.state === "failed") return { directoryFilter: result, pins: result, startupChat: result };
    return result.features ?? {
      directoryFilter: directorySelected() ? result : disabled,
      pins: pinsSelected() ? result : disabled,
      startupChat: startupSelected() ? result : disabled,
    };
  }
  async function notify(result, explicit) {
    if (disposed) return;
    const problem = result.css.state === "failed" || ["failed", "unsupported"].includes(result.fileLinks.state) ||
      result.plainTextPaste.state === "failed" || [result.directoryFilter, result.pins, result.startupChat].some(feature => ["failed", "unsupported"].includes(feature.state));
    if (!explicit && !result.changed && !problem) return;
    const fingerprint = JSON.stringify([result.action, result.css.state, result.css.state === "failed" ? result.css.reason : null,
      result.fileLinks.state, result.fileLinks.hash, result.fileLinks.reason, result.plainTextPaste.state, result.plainTextPaste.reason,
      result.directoryFilter.state, result.directoryFilter.reason, result.pins.state, result.pins.reason,
      result.startupChat.state, result.startupChat.reason]);
    if (!explicit && fingerprint === state.get("customizations.lastNotice")) return;
    await state.update("customizations.lastNotice", fingerprint);
    if (disposed) return;
    const detail = problem ? ui.failure : result.action === "remove" ? ui.remove : ui.apply;
    const actions = [];
    if (result.reloadPending) actions.push(ui.reload);
    if (problem) actions.push(ui.output);
    const message = `Codex Customizer: ${detail}${result.reloadPending ? ` ${ui.save}` : ""}`;
    const response = problem ? vscode.window.showWarningMessage(message, ...actions) :
      vscode.window.showInformationMessage(message, ...actions);
    // Never keep the operation queue waiting for a user's notification response.
    void Promise.resolve(response).then(choice => {
      if (disposed) return;
      if (choice === ui.reload) return vscode.commands.executeCommand("workbench.action.reloadWindow");
      if (choice === ui.output) getOutput().show(true);
    }).catch(error => log(`Customization notification action failed: ${error.stack ?? error}`));
  }
  function printMode(observedSuspended = suspended()) {
    const channel = getOutput();
    channel.appendLine(`Extension host: ${vscode.env.remoteName ?? "local"}`);
    channel.appendLine(`Automatic application: ${automatic()}; suspended by Remove: ${observedSuspended}`);
    channel.appendLine(`Settings fileLinks.enabled: ${selected()} (Apply/Remove do not change settings)`);
    channel.appendLine(`Excluded extensions: ${JSON.stringify(config().get("fileLinks.excludedExtensions", []))}`);
    channel.appendLine(`Settings plainTextPaste.enabled: ${pasteSelected()}`);
    channel.appendLine(`Settings directoryFilter.enabled: ${directorySelected()}`);
    channel.appendLine(`Settings pins.enabled: ${pinsSelected()}`);
    channel.appendLine(`Settings startupChat.enabled: ${startupSelected()}`);
    channel.appendLine(`Settings startupChat.highlightEnabled: ${startupHighlightSelected()}`);
  }
  async function inspect() {
    const saved = await store.readState();
    const observedSuspended = saved ?? suspended();
    printMode(observedSuspended);
    const operationLock = await store.inspectLock();
    getOutput().appendLine(`Operation lock: ${operationLock.state}; ${operationLock.file}${operationLock.owner ? `; owner=${JSON.stringify(operationLock.owner)}` : ""}${operationLock.reason ? `; ${operationLock.reason}` : ""}`);
    const css = await safe("CSS target detection", inspectCss);
    const links = await safe("File-link inspection", () => fileLinks.inspect(selected()));
    const fileLinkOperationLock = links.backup ? await inspectOperationLock(links.backup) : undefined;
    if (fileLinkOperationLock) getOutput().appendLine(`File-link operation lock: ${fileLinkOperationLock.state}; ${fileLinkOperationLock.file}${fileLinkOperationLock.owner ? `; owner=${JSON.stringify(fileLinkOperationLock.owner)}` : ""}${fileLinkOperationLock.reason ? `; ${fileLinkOperationLock.reason}` : ""}`);
    const paste = await safe("Plain-text paste inspection", () => plainTextPaste.inspect(pasteSelected()));
    const header = await safe("IDE header inspection", () => directoryFilter.inspect(directorySelected(), startupSelected(), pinsSelected(), startupHighlightSelected()));
    const { directoryFilter: directory, pins, startupChat: startup } = headerFeatures(header);
    getOutput().appendLine(`Directory filter: ${directory.state}; ${directory.reason ?? ""}`);
    getOutput().appendLine(`Pins: ${pins.state}; ${pins.reason ?? ""}`);
    getOutput().appendLine(`Startup chat: ${startup.state}; ${startup.reason ?? ""}`);
    getOutput().appendLine(`Plain-text paste: ${paste.state}; ${paste.reason ?? ""}`);
    if (css.state === "failed") getOutput().appendLine(`CSS: failed; ${css.reason}`);
    const pending = reloadPending || links.state === "reload-pending";
    getOutput().appendLine(`Reload pending in this extension host: ${pending}`);
    return { action: "inspect", suspended: observedSuspended, reloadPending: pending, operationLock, fileLinkOperationLock,
      css, fileLinks: links, plainTextPaste: paste, directoryFilter: directory, pins, startupChat: startup };
  }
  async function reconcile(action, explicit) {
    printMode();
    // All features are attempted, even when an earlier one fails.
    const css = await safe("CSS", action === "remove" ? removeCss : applyCss);
    const links = await safe("File links", () => fileLinks.reconcile(action !== "remove" && selected()));
    const paste = await safe("Plain-text paste", () => plainTextPaste.reconcile(action !== "remove" && pasteSelected()));
    const header = await safe("IDE header", () => directoryFilter.reconcile(action !== "remove" && directorySelected(), action !== "remove" && startupSelected(), action !== "remove" && pinsSelected(), startupHighlightSelected()));
    const { directoryFilter: directory, pins, startupChat: startup } = headerFeatures(header);
    getOutput().appendLine(`Directory filter: ${directory.state}; ${directory.reason ?? ""}`);
    getOutput().appendLine(`Pins: ${pins.state}; ${pins.reason ?? ""}`);
    getOutput().appendLine(`Startup chat: ${startup.state}; ${startup.reason ?? ""}`);
    getOutput().appendLine(`Plain-text paste: ${paste.state}; ${paste.reason ?? ""}`);
    const changed = css.changed === true || links.changed === true || paste.changed === true || header.changed === true;
    reloadPending ||= changed || links.state === "reload-pending";
    const result = { action, suspended: suspended(), css, fileLinks: links, plainTextPaste: paste, directoryFilter: directory,
      pins, startupChat: startup, changed, reloadPending };
    log(`Combined ${action}: CSS=${css.state}, file links=${links.state}, plain-text paste=${paste.state}, directory filter=${directory.state}, pins=${pins.state}, startup chat=${startup.state}, changed=${changed}, suspended=${result.suspended}`);
    await notify(result, explicit);
    return result;
  }
  function apply() {
    clearTimeout(timer);
    return withProgress("apply", true, onPhase => queue(async control => {
      await control.write(false);
      sharedSuspended = false;
      await state.update(SUSPENDED_KEY, false);
      return reconcile("apply", true);
    }, onPhase));
  }
  function remove() {
    clearTimeout(timer);
    return withProgress("remove", true, onPhase => queue(async control => {
      // Persist before restoring, including when a restore fails. Later events
      // can inspect but cannot reapply either feature until explicit Apply.
      await control.write(true);
      sharedSuspended = true;
      await state.update(SUSPENDED_KEY, true);
      return reconcile("remove", true);
    }, onPhase));
  }
  function autoCheck() {
    return withProgress(automatic() && !suspended() ? "apply" : "inspect", false,
      onPhase => queue(() => automatic() && !suspended() ? reconcile("apply", false) : inspect(), onPhase));
  }
  async function recoverLocks() {
    const directories = [await store.directory()];
    try { if (fileLinks.manager) directories.push((await fileLinks.manager.target()).directory); }
    catch (error) { log(`File-link lock discovery failed: ${error.message}`); }
    const candidates = [];
    for (const directory of directories) if ((await inspectOperationLock(directory)).state === "legacy") candidates.push(directory);
    if (!candidates.length) { void vscode.window.showInformationMessage(`Codex Customizer: ${ui.noLegacy}`); return; }
    const choice = await vscode.window.showWarningMessage(`Codex Customizer: ${ui.recoverConfirm}\n${candidates.join("\n")}`, { modal: true }, ui.recover);
    if (choice !== ui.recover || disposed) return;
    const recovered = await withProgress("inspect", true, async onPhase => {
      let count = 0;
      for (const directory of candidates) if (await recoverLegacyOperationLock(directory, { confirmedLocal: true,
        onWait: () => onPhase("lock"), onAcquired: () => onPhase("running") })) {
        count++; log(`Legacy lock recovered: ${directory}`);
      }
      return count;
    });
    log(`Legacy lock recovery: ${recovered} lock(s) recovered after local-storage confirmation.`);
    void vscode.window.showInformationMessage(`Codex Customizer: ${ui.recovered}`);
    return recovered;
  }
  function schedule() {
    if (disposed) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      void autoCheck().catch(error => {
        log(`Automatic customization check failed: ${error.stack ?? error}`);
        if (!disposed) void vscode.window.showErrorMessage(`Codex Customizer: ${String(error)}`);
      });
    }, delay);
    timer.unref?.();
  }
  const register = (name, operation) => vscode.commands.registerCommand(name, async () => {
    try { return await operation(); } catch (error) {
      log(`Customization command ${name} failed: ${error.stack ?? error}`);
      void vscode.window.showErrorMessage(`Codex Customizer: ${String(error)}`);
    }
  });
  function dispose() {
    disposed = true; clearTimeout(timer);
    for (const refresh of progressTimers) clearInterval(refresh);
    progressTimers.clear();
  }
  context.subscriptions.push(
    register("codexUiCustomizer.apply", apply),
    register("codexUiCustomizer.remove", remove),
    register("codexUiCustomizer.recoverLegacyLocks", recoverLocks),
    register("codexUiCustomizer.showTarget", async () => {
      getOutput().clear();
      const result = await inspect();
      getOutput().show(true);
      return result;
    }),
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration("codexUiCustomizer")) schedule();
    }),
    vscode.extensions.onDidChange(schedule),
    { dispose }
  );
  schedule();
  return { apply, remove, autoCheck, inspect, schedule, dispose };
}

module.exports = { installCustomizations, SUSPENDED_KEY };
