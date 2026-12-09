import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The UI is built once into dist/client and served by the Bench server,
// which injects the per-launch token into index.html. `npm run dev:client`
// proxies /api to a Bench started on the default port.
export default defineConfig( {
	root: 'src/client',
	plugins: [ react(), tailwindcss() ],
	build: { outDir: '../../dist/client', emptyOutDir: true },
	server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:4173' } },
} );
