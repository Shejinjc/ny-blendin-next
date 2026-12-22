import path from 'node:path';
import { fileURLToPath } from 'node:url';

export default {
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: { root: path.dirname(fileURLToPath(import.meta.url)) }
};

