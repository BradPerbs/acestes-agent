/**
 * The tool that embeds a live interactive preview of a running web app
 * directly inside the conversation transcript.
 *
 * Works for local dev servers (localhost, 127.0.0.1, *.local) and Spaceyard
 * cloud sandbox preview URLs (*.spaceyard.dev). The conversation's side of it
 * comes in on `ctx.preview`, built in index.js.
 */

function build({ z, ok, fail }) {
    return [
        {
            name: 'preview_app',
            title: 'Preview a running app in chat',
            readOnly: true,
            description:
                'Embed a live interactive preview card of a running web app directly into the chat, with a clean '
                + 'header showing its address and an "Open preview" button. Call this after starting a local dev '
                + 'server (Vite, Next.js, React, Astro, Flask, Express, Python http.server, etc.) or exposing a '
                + 'cloud sandbox port so the user sees the running app right inside the conversation. Accepts a '
                + 'local URL (http://localhost:5173, http://127.0.0.1:3000, http://app.local), a Spaceyard preview '
                + 'URL (https://<port>-<token>.spaceyard.dev), or a local port number.',
            shape: {
                url: z.string().max(1024).optional().describe('The URL of the running app (e.g. "http://localhost:5173" or "https://5173-abc.spaceyard.dev").'),
                port: z.number().int().min(1).max(65535).optional().describe('Shorthand local port (e.g. 5173) when url is omitted; previews http://localhost:<port>.'),
                label: z.string().max(80).optional().describe('Short label shown in the preview header bar (e.g. "summit.local" or "Summit"). Defaults to the host.'),
                title: z.string().max(80).optional().describe('Alias for label.'),
            },
            handler: async (input, ctx) => {
                const preview = ctx?.preview;
                if (!preview || typeof preview.show !== 'function') {
                    return fail('App previews are not available in this run: there is no conversation for the preview to appear in.');
                }
                const result = await preview.show({
                    url: input.url || '',
                    port: input.port || 0,
                    label: input.label || input.title || '',
                });
                if (result?.error) return fail(result.error);
                return ok(result);
            },
        },
    ];
}

module.exports = { build };
