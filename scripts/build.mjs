import { mkdir, copyFile, cp, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const files = ['index.html', 'styles.css', 'app.js', 'features.js', 'pwa.js', 'mobile.js', 'sw.js', 'manifest.webmanifest'];
for (const file of files) await copyFile(path.join(root, file), path.join(output, file));
await cp(path.join(root, 'icons'), path.join(output, 'icons'), { recursive: true });
await writeFile(path.join(output, '.nojekyll'), '');
console.log('Built dist/ with app files and icons. Documentation and local data are excluded.');
