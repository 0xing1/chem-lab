import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { labData } from './src/data/compose.ts';

function labDataPlugin() {
  return {
    name: 'chem-lab-data',
    transformIndexHtml(html: string) {
      const serialized = JSON.stringify(labData).replaceAll('<', '\\u003c');
      return html.replace(
        '<script type="application/json" id="lab-data"></script>',
        `<script type="application/json" id="lab-data">${serialized}</script>`,
      );
    },
  };
}

export default defineConfig({
  plugins: [
    labDataPlugin(),
    viteSingleFile({
      outputFileName: '高中化学虚拟实验室.html',
      removeViteModuleLoader: true,
    }),
  ],
  build: {
    assetsInlineLimit: 10_000_000,
    cssCodeSplit: false,
    target: 'es2020',
  },
});
