# MCP Function deployment bundle

Build with the repository workflow `.github/workflows/mfmcp-bundle.yml`. The workflow installs the function's declared dependencies, bundles them into `index.mjs` for Node.js 24, verifies the read-only MCP tool surface, and uploads `mfmcp-function.zip` as a short-lived Actions artifact.

Deploy the generated ZIP through the Neon Functions deployment API. Keep the existing Neon Auth OAuth configuration and the function's `MCP_RESOURCE` audience unchanged unless separately reviewed.

The generated ZIP contains a single bundled `index.mjs` entry. The Neon runtime receives the dependency code in that bundle, so it does not depend on a separate `node_modules` directory.
