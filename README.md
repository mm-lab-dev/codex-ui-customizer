# Codex Customizer (Unofficial)

Customize OpenAI's official Codex extension for VS Code. Keep conversations organized and make everyday editing more comfortable.

**Unofficial:** this extension modifies internal files of `openai.chatgpt`. Codex updates can require compatibility fixes. It is not affiliated with or supported by OpenAI.

## Find and keep your conversations

![Folder filtering, inline folder labels, and pinned conversations](resources/readme/conversations.png)

- **all / cwd:** show every loaded conversation or only chats from the current workspace folders. `cwd` is selected initially.
- **Pins:** hover a row to pin it. Pinned chats stay at the top of the selected scope; the open-chat header also offers pin/unpin. Use **… → Unpin all chats** to the left of **all / cwd** in the home header or conversation history to clear saved pins after confirmation, including chats outside the current filter or search. Chats are retained.
- **Saved state:** pins persist through Codex's IDE storage. In all, folder labels and full-path tooltips help identify each chat.

Filtering works on history loaded by Codex; it does not fetch additional older chats. Both the home preview and searchable history follow the selected scope.

## Improve everyday editing

![Message styling, plain-text paste, and optional VS Code file opening](resources/readme/editing.png)

- **Message styling:** change your message background, border, and corners.
- **Plain-text paste:** press **Ctrl+Shift+V** to paste text without rich formatting or attachments. Normal Ctrl+V stays available.
- **File links (optional):** open coordinate-free links with VS Code's default editor and reveal the file in Explorer. Links with line/column positions keep Codex's text navigation.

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

After changing installation-related settings, run **Apply** and reload when prompted. Excluded file extensions update on subsequent clicks once the handler is installed.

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

Conversation controls support the reviewed Codex **26.1111.21308** and **26.1120.50957** IDE layouts. Other builds may be unsupported. Remote-SSH uses that host's files and pin state; interactive Remote-SSH validation is still limited. No telemetry, external services, authentication-token access, or conversation-message inspection is added.

Report issues with versions, host type, and status output at [GitHub Issues](https://github.com/mm-lab-dev/codex-ui-customizer/issues). Exclude conversation contents and credentials.

## Build

Use Node.js 22 or newer: `npm ci`, `npm test`, then `npm run package`. See [publishing notes](PUBLISHING.md) and [validation details](VALIDATION.md).
