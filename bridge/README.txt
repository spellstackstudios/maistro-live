MAISTRO LOCAL SETUP

The easy way is Maistro.exe: it does all of this for you. Download it from
https://github.com/spellstackstudios/maistro-live/releases/latest

By hand:
1. Install Node.js 20.3 or newer (https://nodejs.org).
2. Run the setup file you downloaded:  node maistro-setup.mjs
   It writes this folder.
3. Start the bridge:  node maistro-bridge/maistro-bridge.mjs
4. Save the Maistro page as maistro.html next to the bridge and open http://127.0.0.1:8787
5. Open Connect in Maistro and pick your project. Maistro adds its plugin and opens the project.

Options for the setup file:
  --unreal C:/path/to/UnrealProject   add the Maistro plugin to a project
  --unity  C:/path/to/UnityProject    add the Maistro editor script to a project
  --remote-control                    with --unreal: also turn on Unreal's Remote Control API (port 30010)

MCP servers: in Settings > Local setup choose Unreal or Unity MCP, paste the command that starts your
MCP server (or its URL), and save. The bridge connects and gives its tools to the agent.

Safety: the bridge only listens on this computer and every call needs the token. Maistro asks you before
it deletes things or runs code in your project. Use version control anyway.
