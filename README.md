# Codex Customizer (Unofficial)

Customize OpenAI's official Codex extension for VS Code. Keep conversations organized and make everyday editing more comfortable.

**Unofficial:** this extension modifies internal files of `openai.chatgpt`. Codex updates can require compatibility fixes. It is not affiliated with or supported by OpenAI.

## Find and keep your conversations

![Folder filtering, inline folder labels, and pinned conversations](resources/readme/conversations.png)

- **all / cwd:** show every loaded conversation or only chats from the current workspace folders. `all` shows the folder name next to each chat. `cwd` is selected initially.
- **Pins:** hover a row to pin it. Pinned chats stay at the top of the selected scope; the open-chat header also offers pin/unpin. Use **… → Unpin all chats** to the left of **all / cwd** in the home header or conversation history to clear saved pins after confirmation, including chats outside the current filter or search. Chats are retained.
- **Startup chat (optional):** automatically open the most recently active chat from the current workspace when Codex starts. This is off by default.

Filtering works on history loaded by Codex; it does not fetch additional older chats. On builds with header controls, both the home preview and searchable history follow the selected scope.

On the builds marked as history-popup-only under [Compatibility and support](#compatibility-and-support), pins stay in place and are saved in the WebView profile.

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
| `directoryFilter.enabled` | `true` | Folder scope |
| `pins.enabled` | `true` | Persistent pins |
| `startupChat.enabled` | `false` | Open the most recently active cwd chat at startup |
| `startupChat.highlightEnabled` | `true` | Mark the startup candidate with a bold title and a blue vertical bar when startup chat is enabled |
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
- On 26.1201.41126 and Windows 26.1204.51411 / 26.1212.32238 / 26.1215.22330 / 26.1218.51550, enabling startup chat also marks its next candidate with a **bold title and a blue vertical bar** in the list. The marker follows history updates and includes a hover description.
- Set `codexUiCustomizer.startupChat.highlightEnabled` to `false` to hide only the highlight while keeping automatic startup navigation. Run **Apply** and reload to reflect this change.
- The choice is the same whether **all** or **cwd** is selected, and ignores pin order. Folder filtering can be disabled separately.
- If no matching chat is loaded, leave the new-chat screen as it is. This feature uses the history available in Codex and does not search for older chats.
- Keep a chat that Codex has already restored. Explicitly opened panels, drafts, and your clicks or typing take priority over automatic opening.
- Choose once during startup. New activity in the list does not switch away from the chat you are reading. If startup data is unavailable for 30 seconds, skip automatic opening.

See [Compatibility and support](#compatibility-and-support) for supported versions. To turn startup chat off, set the option to `false`, run **Apply**, and reload. **Remove** also disables the installed startup behavior.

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

| Codex version | Folder filtering and pins | Startup chat |
| --- | --- | --- |
| 26.1111.21308 | Header and history | — |
| 26.1120.50957, 26.1123.91003, 26.1123.92249, 26.1123.101703 | Header and history | Supported |
| 26.1201.41126 | Home list and history popup (experimental) | Supported |
| Windows 26.1204.51411 | Home list and history popup (experimental) | Supported |
| Windows 26.1212.32238 | Home list and history popup (experimental) | Supported |
| Windows 26.1215.22330 | Home list and history popup (experimental) | Supported |
| Windows 26.1218.51550 | Home list and history popup (experimental) | Supported |
| Windows 26.1007.21434, 26.1021.22027, 26.1106.51428, 26.1117.31558, 26.1117.41037 | History popup only (experimental) | Supported |

- **Compatibility** — Each feature is checked independently; supported features still apply when another is unsupported. Check for updates, then run **Apply** and reload. **Show Target and Status** explains each result.
- **Adapter generations** — Each Codex version range has its own consecutive adapter number, starting with generation 1. Unregistered newer versions use the latest generation. Only the selected adapter's structure is checked, with no fallback to another generation on a mismatch. Status includes a numbered ID such as `adapter=generation-5`. In generation 5, normalized structures and import edges resolve renamed module IDs, reviewed public exports and moved chunks. See the [adapter architecture and ranges](https://github.com/mm-lab-dev/codex-ui-customizer/blob/main/reports/adapter-generations.ja.md).
- **Remote-SSH** — Settings and pins are stored on the SSH host. Operation was reported on 26.1123.91003 after an extension host restart. If a reinstall still shows the previous behavior, run **Developer: Restart Extension Host**, then **Apply**.
- **Report an issue** — Include both extension versions, the host type, and status output. Omit conversation content and credentials. [GitHub Issues](https://github.com/mm-lab-dev/codex-ui-customizer/issues)

Customizer adds no telemetry or external services and does not read authentication tokens or conversation messages.
