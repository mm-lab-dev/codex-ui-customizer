# Codex Customizer (Unofficial)

Customize OpenAI's official Codex extension for VS Code. Keep conversations organized and make everyday editing more comfortable.

**Unofficial:** this extension modifies internal files of `openai.chatgpt`. Codex updates can require compatibility fixes. It is not affiliated with or supported by OpenAI.

## Find and keep your conversations

![Folder filtering, inline folder labels, and pinned conversations](resources/readme/conversations.png)

- **all / cwd:** show every loaded conversation or only chats from the current workspace folders. `cwd` is selected initially.
- **Pins:** hover a row to pin it. Pinned chats stay at the top of the selected scope; the open-chat header also offers pin/unpin. Use **… → Unpin all chats** to the left of **all / cwd** in the home header or conversation history to clear saved pins after confirmation, including chats outside the current filter or search. Chats are retained.
- **Saved state:** pins persist through Codex's IDE storage. In all, folder labels and full-path tooltips help identify each chat.
- **Startup chat (optional):** automatically open the most recently active chat from the current workspace when Codex starts. This is off by default.

Filtering works on history loaded by Codex; it does not fetch additional older chats. Both the home preview and searchable history follow the selected scope.

## Improve everyday editing

![Message styling, plain-text paste, and optional VS Code file opening](resources/readme/editing.png)

- **Message styling:** change your message background, border, and corners.
- **Plain-text paste:** press **Ctrl+Shift+V** to paste text without rich formatting or attachments. Normal Ctrl+V stays available.
- **File links (optional):** open file links with VS Code's default editor and reveal the file in Explorer. Links to a specific line or column keep Codex's text navigation.

*Images are illustrative previews with sample data. Conversation controls use this extension's actual components; available file viewers depend on VS Code.*

## Get started

1. Install this extension alongside Codex. For Remote-SSH, install both on the **same extension host**.
2. Run **Codex Customizer: Apply** from the Command Palette.
3. Wait for completion, save your work, and use **Reload Window**.

Apply/Remove show progress, including time spent waiting for another operation. Automatic checks use the status bar; completion notifications offer Reload Window when needed.

Message styling, folder filtering/pins, plain-text paste, and automatic application are enabled by default. Use **VS Code User Settings** for feature switches; do not place machine-scoped switches in `.vscode/settings.json`.

| Setting (`codexUiCustomizer.` prefix) | Default | Purpose |
|---|---|---|
| `directoryFilter.enabled` | `true` | Folder scope and persistent pins |
| `startupChat.enabled` | `false` | Open the most recently active cwd chat at startup |
| `plainTextPaste.enabled` | `true` | Ctrl+Shift+V plain-text paste |
| `fileLinks.enabled` | `false` | VS Code file opening |
| `fileLinks.excludedExtensions` | `[]` | Keep selected extensions in Codex's text handler |
| `autoApply` | `true` | Reapply at startup and on changes, unless suspended by Remove |
| `userMessage.background` | `#173e76` | Message background |
| `userMessage.borderColor` | `#3d4654` | Border color |
| `userMessage.borderWidth` | `1px` | Border width |
| `userMessage.borderRadius` | `10px` | Corner radius |

For example, enable file opening while keeping Markdown/text links in the original handler:

```json
{
  "codexUiCustomizer.fileLinks.enabled": true,
  "codexUiCustomizer.fileLinks.excludedExtensions": ["md", "txt"]
}
```

After changing feature switches or message styles, run **Apply**, wait for completion, and reload when prompted. Changes to excluded file extensions take effect on subsequent clicks without reloading.

## Open a recent chat at startup

This feature is **disabled by default**. To enable it, add this to VS Code User Settings:

```json
{
  "codexUiCustomizer.startupChat.enabled": true
}
```

Run **Codex Customizer: Apply**, wait for completion, then reload the window.

- Open the chat with the most recent activity in the current workspace folders, including their subfolders. Chats from other folders are excluded.
- The choice is the same whether **all** or **cwd** is selected, and ignores pin order. Folder filtering can be disabled separately.
- If no matching chat is loaded, leave the new-chat screen as it is. This feature uses the history available in Codex and does not search for older chats.
- Keep a chat that Codex has already restored. Explicitly opened panels, drafts, and your clicks or typing take priority over automatic opening.
- Choose once during startup. New activity in the list does not switch away from the chat you are reading. If startup data is unavailable for 30 seconds, skip automatic opening.

Startup chat opening supports **Codex 26.1120.50957** and **26.1123.91003**. To turn it off, set the option to `false`, run **Apply**, and reload. **Remove** also disables the installed startup behavior.

## Restore and troubleshoot

- **Remove:** restore managed customizations and pause automatic application until Apply. Settings and saved pins are retained.
- **Show Target and Status:** inspect the detected Codex installation, compatibility, and each feature's state.

**Run Remove and reload before uninstalling.** Managed originals are checked before restoration; unexpected edits are not overwritten. Reinstalling/updating Codex also replaces patched assets.

### Troubleshooting: Apply/Remove stays busy

After a crash or forced shutdown with **0.5.0/0.6.0**, an old lock can remain and cause `Another customization operation is still holding ... operation.lock`. **Updating alone does not remove old locks.**

1. Install **0.6.1 or newer** and reload VS Code. Run **Codex Customizer: Show Target and Status**; check `Operation lock` and `File-link operation lock` for `legacy`. Status remains available while an operation is waiting.
2. Save your work and close all other VS Code windows using the same installation/extension host. Confirm the storage belongs exclusively to this machine. **Do not recover locks on shared or synced storage**, which is unsupported.
3. Run **Codex Customizer: Recover Legacy Locks** and confirm the dialog. Recovery proceeds only if the recorded owner process has exited; settings and backups are retained. No manual file deletion is needed.
4. Run **Apply** or **Remove** again, then reload when prompted.

If recovery reports that the owner is still running, exit all VS Code windows, reopen one, and retry. If ownership is unreadable or recovery is refused, keep the lock and report the status/error output.

If Apply or Remove reports that another operation is still holding a lock, wait for it to finish and retry. If the message persists after closing the other VS Code windows and retrying, report the output of **Codex Customizer: Show Target and Status** along with the error message.

## Compatibility and support

Folder filtering and pins support **Codex 26.1111.21308**, **26.1120.50957** and **26.1123.91003**. Startup chat opening supports **26.1120.50957** and **26.1123.91003**. Other builds may be unsupported; compatibility is checked against Codex's internal structure.

If a feature reports that its structure is unsupported, check for updates to both Codex Customizer and Codex on the affected extension host, run **Apply**, and reload after completion. If both are already up to date, report the compatibility issue with the installed versions. **Show Target and Status** shows the installed version and the reason a feature could not be applied. Missing files, backup problems, and conflicting edits have separate messages.

For Remote-SSH, settings and saved pins belong to the SSH host. A user confirmed operation with Codex 26.1123.91003 after restarting the extension host; broader Remote-SSH testing is still limited. If reinstalling the same Customizer version leaves old behavior active, run **Developer: Restart Extension Host** in the connected window, then **Apply** again. This extension adds no telemetry or external services and does not read authentication tokens or conversation messages.

Report issues with versions, host type, and status output at [GitHub Issues](https://github.com/mm-lab-dev/codex-ui-customizer/issues). Exclude conversation contents and credentials.
