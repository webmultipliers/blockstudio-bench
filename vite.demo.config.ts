import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// `npm run build:demo`: the UI with the server played in the page (src/client/demo.ts),
// relative paths, the example designs copied beside it. Publishable as a static site.
export default defineConfig( {
	root: 'src/client',
	base: './',
	mode: 'demo',
	publicDir: '../../demo',
	plugins: [ react(), tailwindcss() ],
	build: { outDir: '../../dist-demo', emptyOutDir: true, assetsInlineLimit: 0 },
} );
