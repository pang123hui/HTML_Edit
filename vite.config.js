import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

function stripDevFileRedirect() {
  return {
    name: 'strip-dev-file-redirect',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(/\s*<script data-dev-file-redirect>[\s\S]*?<\/script>/i, '');
    }
  };
}

export default defineConfig({
  plugins: [stripDevFileRedirect(), viteSingleFile()],
  test: {
    environment: 'jsdom'
  }
});
