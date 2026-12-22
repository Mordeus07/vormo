# Security

Vormo compiles files that may come from an AI agent or from someone you do not know. A source file cannot run code, use the network or write files. It can read only `.vo3` and `.png` files inside its own folder, or inside the folder given with `--root`. The MCP server reads and writes no files at all.

Please report a way around these limits, or a small file that hangs or crashes the compiler, through [a private report](https://github.com/Mordeus07/vormo/security/advisories/new). Do not open a public issue for it. Include the source file and the version that `vormo spec` prints.

Fixes go into the latest version.
