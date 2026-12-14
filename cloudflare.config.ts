import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	accountId: "2c1d204150674376e228a51b37f391e2",
	worker: {
		name: "personal-site",
		compatibilityDate: "2026-06-19",
		compatibilityFlags: [
			"global_fetch_strictly_public",
		],
		entrypoint: "@astrojs/cloudflare/entrypoints/server",
		logpush: true,
		observability: {
			enabled: true,
			traces: {
				enabled: true,
			},
		},
		assets: {
			notFoundHandling: "404-page",
			runWorkerFirst: [
				"/wall",
				"/wall/",
			],
		},
		env: {
			pensieve_db: bindings.d1({
				name: "pensieve-db",
				id: "128713ad-e81f-4bae-9c74-af58734f4e17",
			}),
			ASSETS: bindings.assets(),
		},
	},
});
