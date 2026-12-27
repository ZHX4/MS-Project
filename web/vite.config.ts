import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// One file that opens with a double click and needs no internet.
export default defineConfig({ assetsInclude: ['**/*.bin'], plugins: [viteSingleFile()], build: { outDir: '../site', emptyOutDir: true, target: 'es2022', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 4000 }, worker: { format: 'iife' } })
