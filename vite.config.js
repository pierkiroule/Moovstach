import {defineConfig} from 'vite';
import {resolve} from 'node:path';

export default defineConfig({
  base:'./',
  worker:{format:'es'},
  build:{rollupOptions:{input:{studio:resolve('index.html'),lab:resolve('core-lab.html')}}}
});
