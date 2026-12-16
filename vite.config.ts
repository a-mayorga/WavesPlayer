import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import tailwindcss from '@tailwindcss/vite';

import { buildDeezerUrl } from './api/deezer/search';

// https://vite.dev/config/
export default defineConfig({
	plugins: [react(), tailwindcss()],
	resolve: {
		alias: {
			'@': path.resolve(__dirname, './src')
		}
	},
	server: {
		host: true,
		port: 5173,
		proxy: {
			'/api/deezer': {
				target: 'https://api.deezer.com',
				changeOrigin: true,
				// Mirror the production serverless proxy: map the
				// allowlisted parameters to the Deezer path so local
				// dev behaves like the deployed /api/deezer/search.
				rewrite: requestPath => {
					const url = new URL(requestPath, 'http://localhost');
					const deezerUrl = buildDeezerUrl(
						Object.fromEntries(url.searchParams)
					);
					return deezerUrl
						? deezerUrl.replace('https://api.deezer.com', '')
						: requestPath.replace(/^\/api\/deezer/, '');
				}
			}
		}
	}
});
