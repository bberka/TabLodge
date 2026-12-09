# Local MCP server

TabLodge includes a local Model Context Protocol (MCP) server in `apps/mcp` (`tablodge-mcp`). It lets AI assistants such as Claude Desktop search and organize your saved links over the existing [sync protocol](self-hosting.md).

## Scope

The MCP server runs on your own machine and talks only to your sync server. It works strictly on links and their metadata: bookmarks, columns, sessions, folders, saved tabs, tags, notes, and the synced trash bin.

- It never fetches, stores, or returns web page content, previews, icons, or pictures ([ADR 38](adr/0038-links-only-scope.md)).
- It never connects to your private library or private windows. Any sync address pointing at `/private` is rejected.
- It starts in read-only mode by default. Write tools are hidden unless you opt in with `TABLODGE_MCP_ALLOW_WRITES=1` or `--allow-writes`.
- Deleting a bookmark moves it to the synced Trash bin so Undo and Trash restore keep working across devices.
- For an encrypted library, you supply the password locally in `TABLODGE_ENCRYPTION_KEY`. The key stays on your machine and is never sent to the sync server or any other host.

## Build

From the repository root, install dependencies and build the MCP server:

```sh
pnpm install
vp run mcp:build
```

This creates a single runnable file at `apps/mcp/dist/cli.js`.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `TABLODGE_SYNC_URL` | Yes | Base address of your sync server (for example `https://sync.example.com` or `http://localhost:8787`). Paths containing `/private` are refused. |
| `TABLODGE_SYNC_TOKEN` | Yes | Your sync server bearer token (at least 32 characters). Missing or invalid tokens return an error and no data. |
| `TABLODGE_ENCRYPTION_KEY` | Only for encrypted libraries | Local password used to unwrap the library's encryption key and decrypt records on your machine. Never transmitted. |
| `TABLODGE_MCP_ALLOW_WRITES` | No | Set to `1` or `true` (or pass `--allow-writes`) to enable write tools. Off by default. |

## Set up in Claude Desktop

Add a `tablodge` entry to your Claude Desktop MCP config file:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

Replace `/absolute/path/to/TabLodge`, your sync server address, and your token:

```json
{
	"mcpServers": {
		"tablodge": {
			"command": "node",
			"args": ["/absolute/path/to/TabLodge/apps/mcp/dist/cli.js"],
			"env": {
				"TABLODGE_SYNC_URL": "https://sync.example.com",
				"TABLODGE_SYNC_TOKEN": "replace-with-your-sync-token"
			}
		}
	}
}
```

To allow write tools, add `"TABLODGE_MCP_ALLOW_WRITES": "1"` to `env` (or add `"--allow-writes"` to `args`). If your library is encrypted, add `"TABLODGE_ENCRYPTION_KEY": "your-password"` to `env`. Restart Claude Desktop after saving the file.

## Tools

### Read tools (always available)

| Tool | Description |
| --- | --- |
| `search_links` | Search bookmarks, sessions, and saved tabs with keywords and TabLodge operators (`site:`, `tag:`, `col:`, `folder:`, `in:bookmarks`, `in:sessions`, `in:tabs`, `kind:`, `from:`, `after:`, `before:`, `"phrase"`, `-exclude`). |
| `list_columns` | List bookmark columns with bookmark counts. |
| `list_bookmarks` | List bookmarks with optional `columnId`, `tag`, `sort` (`manual`, `newest`, `oldest`, `title`, `site`), `limit`, and `offset` filters. |
| `get_bookmark` | Get link and metadata details for one bookmark by `id`. |
| `list_sessions` | List saved tab sessions with optional `folderId`, `includeArchived`, `limit`, and `offset` filters. |
| `get_session` | Get one saved session and the link metadata of its saved tabs by `id`. |
| `list_tags` | List bookmark tags (automatic link kinds and custom tags) with counts. |
| `list_folders` | List session folders with session counts. |

### Write tools (only when `TABLODGE_MCP_ALLOW_WRITES=1` or `--allow-writes`)

| Tool | Description |
| --- | --- |
| `add_bookmark` | Add a bookmark link (`http://` or `https://`) with optional `title`, `columnId`, `tags`, and `notes`, then sync. |
| `update_bookmark` | Update a bookmark's `title`, `notes`, custom `tags`, or `columnId`, then sync. |
| `delete_bookmark` | Move a bookmark to the synced Trash bin (never permanently deletes) and return its `trashId`. |
| `restore_from_trash` | Restore a deleted bookmark from the synced Trash bin by `trashId`, or omit `trashId` to undo the most recent bookmark delete. |
| `list_trash` | List deleted items currently in the synced Trash bin. |
