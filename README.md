# zed-markdown-table-align

A [markdownlint](https://github.com/DavidAnson/markdownlint) custom rule that
finds Markdown tables whose pipes don't line up, and **fixes them**.

markdownlint's own `MD060` rule reports unaligned tables for the `aligned`
style but has no fix. This rule does, so editors that use
[markdownlint-lsp](https://github.com/vitallium/markdownlint-lsp) (like Zed)
show it as a code action:

- **Quick fix** (`cmd-.`) on a table row: "Fix: table-align: Table columns
  should be aligned"
- **Fix all** (`source.fixAll`), which can run on save

Before:

```md
|name | item|
|-----|-----|
|MGSV|2 |
```

After:

```md
| name | item |
| ---- | ---- |
| MGSV | 2    |
```

## Features

- Keeps alignment markers (`:---`, `---:`, `:---:`) and pads cells to match
- Works in blockquotes and list items
- Doesn't split cells on escaped pipes (`\|`), including inside code spans
- Counts wide characters (CJK, most emoji) as two columns
- Leaves tables inside code blocks alone
- Keeps extra cells in a row without widening the table, and fills in missing
  cells

## Setup in Zed

1. Install the **Markdownlint** extension in Zed.

2. Clone this repo:

   ```sh
   git clone https://github.com/nnivxix/zed-markdown-table-align.git ~/zed-markdown-table-align
   ```

3. Add this to `~/.config/zed/settings.json`:

   ```jsonc
   {
     "languages": {
       "Markdown": {
         "language_servers": ["markdownlint"],
         "format_on_save": "on",
         "formatter": [{ "code_action": "source.fixAll" }]
       }
     },
     "lsp": {
       "markdownlint": {
         "initialization_options": {
           // Needed to load custom rules.
           "allowJavaScriptConfig": true,
           "customRules": ["~/zed-markdown-table-align/table-align.mjs"],
           "config": {
             // Replaced by table-align, which has a fix.
             "MD060": false
           }
         }
       }
     }
   }
   ```

   The `formatter` entry makes saving (or `editor: format`) apply every
   fixable markdownlint issue, including table alignment. Leave it out if you
   only want the quick fix.

4. Run `editor: restart language server`, or reopen the file.

Restart the language server after you change the rule file, because the server
caches loaded rules.

## Setup with markdownlint-cli2

Add the rule to `.markdownlint-cli2.jsonc`:

```jsonc
{
  "customRules": ["./path/to/table-align.mjs"],
  "config": {
    "MD060": false
  }
}
```

Then run `npx markdownlint-cli2 --fix "**/*.md"` to align every table.

The [VS Code markdownlint extension](https://github.com/DavidAnson/vscode-markdownlint)
reads the same file. It only loads custom rules in trusted workspaces.

## Limits

- Always uses the `aligned` style. Tables in the `compact` or `tight` style
  are reported and rewritten as aligned.
- Character width is approximate. Unusual characters can be off by a column.
- `allowJavaScriptConfig: true` also lets a project's own markdownlint
  JavaScript config and custom rules run code. Be careful when you open
  repos you don't trust.

## Development

```sh
npm install
npm test          # rule tests (node --test)
npm run lint:md   # lint this README with the rule
```

## License

[MIT](LICENSE)
