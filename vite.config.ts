import { defineConfig } from 'vite';

export default defineConfig({
  // remote-three / remote-core are linked from the sibling Wii-Phone checkout:
  // use this project's three and qrcode (one copy each), and let Vite serve that folder.
  resolve: { dedupe: ['three', 'qrcode'] },
  server: { fs: { allow: ['..'] } },
});
