import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const buildTimestamp = process.env.VITE_APP_BUILD_TIMESTAMP || new Date().toISOString();

export default defineConfig({
  base: '/',
  plugins: [react()],
  server: {
    proxy: {
      '/r2-proxy': {
        target: 'https://agronix-storage-api.agronix.workers.dev',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/r2-proxy/, ''),
      },
    },
  },
  define: {
    'import.meta.env.VITE_APP_BUILD_TIMESTAMP': JSON.stringify(buildTimestamp),
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version + '-' + buildTimestamp),
  },
  esbuild: {
    legalComments: 'none',
    drop: ['debugger'],
    pure: ['console.log', 'console.debug', 'console.info'],
  },
  optimizeDeps: {
    include: [
      '@supabase/supabase-js',
      '@supabase/postgrest-js',
      '@supabase/auth-js',
      '@supabase/realtime-js',
      '@supabase/storage-js',
      '@supabase/functions-js',
    ],
  },
  build: {
    modulePreload: {
      polyfill: false,
      resolveDependencies: (_filename, deps) =>
        deps.filter((dep) => {
          // Never preload heavy secondary libraries on initial load to keep main thread fast
          if (/(vendor-pdf|vendor-doc|vendor-docx|vendor-mammoth|vendor-html2canvas|vendor-chart|vendor-exceljs|vendor-purify|data-agrochemicals|data-crop-pests|data-statutory|data-sampling|office|html2canvas|purify|exceljs)/.test(dep)) {
            return false;
          }
          if (/page-(?!dashboard)/.test(dep)) {
            return false;
          }
          return true;
        }),
    },
    assetsInlineLimit: 2048,
    cssCodeSplit: true,
    minify: 'esbuild',
    sourcemap: false,
    target: 'es2022',
    reportCompressedSize: false,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // Add hash to chunk filenames for cache busting
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
        manualChunks(id) {
          if (id.includes('commonjsHelpers') || id.includes('preload-helper')) {
            return 'vendor-commonjs';
          }
          // Split PDF libraries: generation (jsPDF) vs viewing (pdfjs/pdf-lib)
          if (id.includes('pdfjs-dist') || id.includes('pdf-lib')) {
            return 'vendor-pdfview';
          }
          if (id.includes('jspdf') || id.includes('fontkit') || id.includes('canvg')) {
            return 'vendor-pdfgen';
          }
          // Group ExcelJS library in its own lazy chunk
          if (id.includes('exceljs')) {
            return 'vendor-exceljs';
          }
          // Group React & routing libraries
          if (/node_modules[\/\\](react|react-dom|react-router|react-router-dom|react-helmet-async|scheduler)[\/\\]/.test(id)) {
            return 'vendor-react';
          }
          // Group Lucide icons together to eliminate 80+ micro-chunks
          if (id.includes('lucide-react')) {
            return 'vendor-icons';
          }
          // Split crop-pest encyclopedia dataset from chemical database dataset
          if (id.includes('cropPestData')) {
            return 'data-crop-pests';
          }
          // Group heavy static datasets into dedicated on-demand data chunks
          if (id.includes('features/agrochemicals/data') || id.includes('features\\agrochemicals\\data')) {
            return 'data-agrochemicals';
          }
          if (id.includes('features/officers-toolkit/data') || id.includes('features\\officers-toolkit\\data')) {
            return 'data-statutory-acts';
          }
          // Split static sampling reference catalogs (keep olmsPrivateVarietiesData as its own dynamic import chunk)
          if (
            (id.includes('features/sampling-hub/data') || id.includes('features\\sampling-hub\\data')) &&
            !id.includes('olmsPrivateVarietiesData')
          ) {
            return 'data-sampling';
          }
          // Group chart libraries
          if (id.includes('recharts')) {
            return 'vendor-charts';
          }
          // Group Supabase libraries
          if (id.includes('@supabase')) {
            return 'vendor-supabase';
          }
          // Split document processing libraries by purpose (export vs preview vs rasterize)
          // Match exact package directory for `docx` so mammoth's internal `lib/docx/*` stays in `vendor-mammoth`.
          if (/node_modules[\/\\]mammoth[\/\\]/.test(id)) {
            return 'vendor-mammoth';
          }
          if (/node_modules[\/\\]docx[\/\\]/.test(id)) {
            return 'vendor-docx';
          }
          if (/node_modules[\/\\]html2canvas[\/\\]/.test(id)) {
            return 'vendor-html2canvas';
          }
          if (/node_modules[\/\\]dompurify[\/\\]/.test(id)) {
            return 'vendor-purify';
          }
          return undefined;
        },
      },
    },
  },
});
